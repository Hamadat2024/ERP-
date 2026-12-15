import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { DatabaseService } from './database.service';

export async function runMigrations(db: DatabaseService): Promise<string[]> {
  const candidateDist = path.join(__dirname, 'migrations');
  const candidateSrc = path.resolve(__dirname, '../../src/db/migrations');
  const migrationsDir = fs.existsSync(candidateDist) ? candidateDist : candidateSrc;
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const applied: string[] = [];

  await db.runAsMigrator(async (client) => {
    for (const file of files) {
      const fullPath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(fullPath, 'utf8');
      const checksum = crypto.createHash('sha256').update(sql).digest('hex');

      let alreadyApplied = false;
      try {
        const res = await client.query<{ version: string; checksum: string }>(
          'SELECT version, checksum FROM control.schema_migrations WHERE version = $1',
          [file],
        );
        if (res.rows.length > 0) {
          alreadyApplied = true;
        }
      } catch {
        // control.schema_migrations does not exist yet on 0001
      }

      if (alreadyApplied) {
        continue;
      }

      if (client.exec) {
        await client.exec(sql);
      } else {
        await client.query(sql);
      }

      await client.query(
        'INSERT INTO control.schema_migrations (version, checksum) VALUES ($1, $2) ON CONFLICT (version) DO NOTHING',
        [file, checksum],
      );
      applied.push(file);
    }
  });

  return applied;
}
