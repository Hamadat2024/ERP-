import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PGlite } from '@electric-sql/pglite';
import { Pool, PoolClient } from 'pg';
import * as fs from 'fs';
import * as path from 'path';

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbClient {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  exec?(sql: string): Promise<void>;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private pgPool: Pool | null = null;
  private pglite: PGlite | null = null;
  private mode: 'pg' | 'pglite';
  private pgliteMutex: Promise<void> = Promise.resolve();

  private readonly databaseUrl: string;

  constructor() {
    this.databaseUrl = process.env.DATABASE_URL || 'pglite://.data/erp-plus';
    if (this.databaseUrl.startsWith('postgres://') || this.databaseUrl.startsWith('postgresql://')) {
      this.mode = 'pg';
      this.pgPool = new Pool({ connectionString: this.databaseUrl });
    } else {
      this.mode = 'pglite';
      const target = this.databaseUrl.replace(/^pglite:\/\//, '');
      if (!target || target === 'memory') {
        this.pglite = new PGlite();
      } else {
        const resolved = path.resolve(process.cwd(), target);
        fs.mkdirSync(path.dirname(resolved), { recursive: true });
        this.pglite = new PGlite(resolved);
      }
    }
  }

  getEngineMode(): 'pg' | 'pglite' {
    return this.mode;
  }

  private async withPgliteLock<T>(fn: (db: PGlite) => Promise<T>): Promise<T> {
    if (!this.pglite) throw new Error('PGlite not initialized');
    const db = this.pglite;
    let release!: () => void;
    const prev = this.pgliteMutex;
    this.pgliteMutex = new Promise<void>((res) => {
      release = res;
    });
    await prev;
    try {
      return await fn(db);
    } finally {
      release();
    }
  }

  private wrapPglite(db: PGlite): DbClient {
    return {
      query: async <T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>> => {
        const res = await db.query<T>(sql, params);
        return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
      },
      exec: async (sql: string): Promise<void> => {
        await db.exec(sql);
      },
    };
  }

  private wrapPgClient(client: PoolClient): DbClient {
    return {
      query: async <T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>> => {
        const res = await client.query(sql, params);
        return { rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length };
      },
      exec: async (sql: string): Promise<void> => {
        await client.query(sql);
      },
    };
  }

  async runAsMigrator<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
    if (this.mode === 'pg' && this.pgPool) {
      const client = await this.pgPool.connect();
      try {
        return await fn(this.wrapPgClient(client));
      } finally {
        client.release();
      }
    }
    return this.withPgliteLock(async (db) => {
      await db.waitReady;
      return fn(this.wrapPglite(db));
    });
  }

  /**
   * Executes a transaction under the non-owner `erp_runtime` role (NOBYPASSRLS).
   * Used for control-plane operations (no tenant RLS context set).
   */
  async withControlTx<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
    if (this.mode === 'pg' && this.pgPool) {
      const client = await this.pgPool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SET LOCAL ROLE erp_runtime');
        await client.query("SELECT set_config('app.tenant_id', '', true)");
        const result = await fn(this.wrapPgClient(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }
    return this.withPgliteLock(async (db) => {
      await db.waitReady;
      await db.query('BEGIN');
      try {
        await db.query('SET LOCAL ROLE erp_runtime');
        await db.query("SELECT set_config('app.tenant_id', '', true)");
        const result = await fn(this.wrapPglite(db));
        await db.query('COMMIT');
        return result;
      } catch (err) {
        await db.query('ROLLBACK');
        throw err;
      }
    });
  }

  /**
   * Executes a transaction under `erp_runtime` with PostgreSQL RLS tenant context pinned
   * via `SET LOCAL` (auto-reset on transaction end for safe connection pooling).
   */
  async withTenantTx<T>(tenantId: string, fn: (client: DbClient) => Promise<T>): Promise<T> {
    if (!UUID_REGEX.test(tenantId)) {
      throw new Error(`Invalid tenant UUID: ${tenantId}`);
    }
    if (this.mode === 'pg' && this.pgPool) {
      const client = await this.pgPool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SET LOCAL ROLE erp_runtime');
        await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
        const result = await fn(this.wrapPgClient(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }
    return this.withPgliteLock(async (db) => {
      await db.waitReady;
      await db.query('BEGIN');
      try {
        await db.query('SET LOCAL ROLE erp_runtime');
        await db.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
        const result = await fn(this.wrapPglite(db));
        await db.query('COMMIT');
        return result;
      } catch (err) {
        await db.query('ROLLBACK');
        throw err;
      }
    });
  }

  async close(): Promise<void> {
    if (this.pgPool) {
      await this.pgPool.end();
      this.pgPool = null;
    }
    if (this.pglite) {
      await this.pglite.close();
      this.pglite = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.close();
  }
}
