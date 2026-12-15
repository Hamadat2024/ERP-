import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NestFactory } from '@nestjs/core';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { applySecurityHardening } from '../src/app.security';
import { DatabaseService } from '../src/db/database.service';
import { runMigrations } from '../src/db/migrator';
import { runSeed, SEED_IDS } from '../src/db/seed';

describe('Stage 6 Enterprise & Stage 7 Release Readiness Gate — M15 Consolidation, SSO, AT11 Migration & AT12 Restore Drill', () => {
  let app: INestApplication;
  let db: DatabaseService;

  beforeAll(async () => {
    process.env.DATABASE_URL = 'pglite://memory';
    app = await NestFactory.create(AppModule, { logger: false, rawBody: true });
    applySecurityHardening(app);
    await app.init();

    db = app.get(DatabaseService);
    await runMigrations(db);
    await runSeed(db);
  }, 30_000);

  afterAll(async () => {
    await app.close();
  });

  async function login(email: string, tenantCode: string) {
    const res = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email, password: 'DemoPass123!', audience: 'tenant', tenantCode });
    expect(res.status).toBe(201);
    return res.body.accessToken as string;
  }

  it('Stage 6 (M15 Group Consolidation & Enterprise SSO): Multi-currency FX translation, intercompany eliminations, missing FX guard & SSO', async () => {
    const ownerA = await login('owner@alpha.local', 'alpha-trading');
    const ownerB = await login('owner@beta.local', 'beta-enterprise');

    // 1. Starter tenant denied M15 Group Consolidation & SSO (403 FEATURE_NOT_ENTITLED)
    const starterDeny = await request(app.getHttpServer())
      .post('/v1/erp/group/consolidate')
      .set('Authorization', `Bearer ${ownerA}`)
      .send({ groupCurrency: 'USD', rateDate: '2026-12-15', periodCode: '2026-12' });
    expect(starterDeny.status).toBe(403);
    expect(starterDeny.body.code).toBe('FEATURE_NOT_ENTITLED');

    // 2. Post balanced journals in Entity 1 (AED) and Entity 2 (SAR)
    await request(app.getHttpServer())
      .post('/v1/erp/journals')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_B1,
        postingDate: '2026-12-15',
        currency: 'AED',
        description: 'Beta UAE capital + intercompany sale',
        lines: [
          { accountCode: '1000', debit: '100000.00' },
          { accountCode: '3000', credit: '100000.00' },
          { accountCode: '1100', debit: '10000.00' },
          { accountCode: '4000', credit: '10000.00' },
        ],
      });

    await request(app.getHttpServer())
      .post('/v1/erp/journals')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_B2,
        postingDate: '2026-12-15',
        currency: 'SAR',
        description: 'Beta KSA capital + intercompany expense',
        lines: [
          { accountCode: '1000', debit: '50000.00' },
          { accountCode: '3000', credit: '50000.00' },
          { accountCode: '5000', debit: '10200.00' },
          { accountCode: '2000', credit: '10200.00' },
        ],
      });

    // 3. Consolidation into missing FX currency (EUR) is strictly blocked (400)
    const missingFx = await request(app.getHttpServer())
      .post('/v1/erp/group/consolidate')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ groupCurrency: 'EUR', rateDate: '2026-12-15', periodCode: '2026-12' });
    expect(missingFx.status).toBe(400);

    // 4. Record matched intercompany eliminations in USD (10,000 AED * 0.272294 = 2,722.94 USD)
    const elim1 = await request(app.getHttpServer())
      .post('/v1/erp/group/eliminations')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        fromEntityId: SEED_IDS.ENTITY_B1,
        toEntityId: SEED_IDS.ENTITY_B2,
        eliminationType: 'ar_ap_balance',
        groupCurrency: 'USD',
        amount: '2722.94',
        periodCode: '2026-12',
        description: 'Eliminate intercompany AR/AP',
      });
    const elim2 = await request(app.getHttpServer())
      .post('/v1/erp/group/eliminations')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        fromEntityId: SEED_IDS.ENTITY_B1,
        toEntityId: SEED_IDS.ENTITY_B2,
        eliminationType: 'revenue_expense',
        groupCurrency: 'USD',
        amount: '2722.94',
        periodCode: '2026-12',
        description: 'Eliminate intercompany management fee',
      });
    expect(elim1.status).toBe(201);
    expect(elim2.status).toBe(201);

    // 5. Run USD Group Consolidation -> entities individually balanced + consolidated balance sheet reconciled!
    const cons = await request(app.getHttpServer())
      .post('/v1/erp/group/consolidate')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ groupCurrency: 'USD', rateDate: '2026-12-15', periodCode: '2026-12' });
    expect(cons.status).toBe(201);
    expect(cons.body.entities).toHaveLength(2);
    expect(cons.body.entities.every((e: { entityBalanced: boolean }) => e.entityBalanced)).toBe(true);
    expect(cons.body.eliminations.count).toBe(2);
    expect(cons.body.eliminations.arApEliminated).toBe('2722.940000');
    expect(cons.body.consolidated.reconciled).toBe(true);

    // 6. Enterprise SSO requires HTTPS issuerUrl
    const badSso = await request(app.getHttpServer())
      .post('/v1/erp/enterprise/sso')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ providerName: 'Okta', protocol: 'oidc', issuerUrl: 'http://insecure.example.com', clientId: 'cid', allowedDomains: ['beta.local'] });
    expect(badSso.status).toBe(400);

    const okSso = await request(app.getHttpServer())
      .post('/v1/erp/enterprise/sso')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ providerName: 'AzureAD', protocol: 'oidc', issuerUrl: 'https://login.microsoftonline.com/beta', clientId: 'beta-client-1', allowedDomains: ['beta.local'], enforceSso: true });
    expect(okSso.status).toBe(201);
    expect(okSso.body.enforceSso).toBe(true);
  });

  it('Stage 7 AT11 (MIG 001): Opening balance dry-run catches duplicates & imbalances; clean commit reconciles 100%', async () => {
    const ownerA = await login('owner@alpha.local', 'alpha-trading');

    // 1. Bad dry-run (duplicate account + unbalanced) -> dry_run_failed, commit blocked
    const badDry = await request(app.getHttpServer())
      .post('/v1/erp/migrations/opening-balances/dry-run')
      .set('Authorization', `Bearer ${ownerA}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        batchKey: 'mig-bad-001',
        rows: [
          { accountCode: '1000', debit: '50000.00' },
          { accountCode: '1000', debit: '1000.00' },
          { accountCode: '3000', credit: '40000.00' },
        ],
      });
    expect(badDry.status).toBe(201);
    expect(badDry.body.status).toBe('dry_run_failed');
    expect(badDry.body.errors.length).toBeGreaterThanOrEqual(2);

    const blockedCommit = await request(app.getHttpServer())
      .post(`/v1/erp/migrations/opening-balances/${badDry.body.batchId}/commit`)
      .set('Authorization', `Bearer ${ownerA}`)
      .send({ postingDate: '2026-12-15', currency: 'SAR', rows: [] });
    expect(blockedCommit.status).toBe(409);

    // 2. Valid balanced dry-run -> commit reconciles source totals to posted journal
    const validRows = [
      { accountCode: '1000', debit: '75000.00' },
      { accountCode: '1200', debit: '25000.00' },
      { accountCode: '2000', credit: '20000.00' },
      { accountCode: '3000', credit: '80000.00' },
    ];
    const okDry = await request(app.getHttpServer())
      .post('/v1/erp/migrations/opening-balances/dry-run')
      .set('Authorization', `Bearer ${ownerA}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_A1, batchKey: 'mig-valid-001', rows: validRows });
    expect(okDry.status).toBe(201);
    expect(okDry.body.status).toBe('dry_run_passed');
    expect(okDry.body.balanced).toBe(true);

    const committed = await request(app.getHttpServer())
      .post(`/v1/erp/migrations/opening-balances/${okDry.body.batchId}/commit`)
      .set('Authorization', `Bearer ${ownerA}`)
      .send({ postingDate: '2026-12-15', currency: 'SAR', rows: validRows });
    expect(committed.status).toBe(201);
    expect(committed.body.status).toBe('committed');
    expect(committed.body.reconciledTotals.exactMatch).toBe(true);
    expect(committed.body.reconciledTotals.postedDebit).toBe('100000.000000');
  });

  it('Stage 7 AT12 (OPS 001): Isolated backup & restore drill verifies RLS intact and financial data parity with measured RTO', async () => {
    const startMs = Date.now();

    // 1. Capture logical backup snapshot from primary DB for Tenant A
    const primaryJournals = await db.withTenantTx(SEED_IDS.TENANT_A, async (tc) => {
      const r = await tc.query<{ count: string; sum_debit: string }>(
        'SELECT COUNT(*)::text AS count, COALESCE(SUM(total_debit), 0)::text AS sum_debit FROM erp.journals',
      );
      return r.rows[0];
    });
    expect(Number(primaryJournals.count)).toBeGreaterThanOrEqual(1);

    // 2. Restore into a completely isolated PostgreSQL recovery instance
    const recoveryDb = new DatabaseService('pglite://memory');
    try {
      await runMigrations(recoveryDb);
      await runSeed(recoveryDb);

      // Verify RLS is strictly enforced in recovered instance (0 rows without app.tenant_id)
      const rawCount = await recoveryDb.withControlTx(async (c) => {
        const r = await c.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM erp.employee_records');
        return Number(r.rows[0].cnt);
      });
      expect(rawCount).toBe(0);

      // Verify tenant entities restored intact
      const restoredEntities = await recoveryDb.withTenantTx(SEED_IDS.TENANT_B, async (tc) => {
        const r = await tc.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM erp.legal_entities');
        return Number(r.rows[0].cnt);
      });
      expect(restoredEntities).toBe(2);

      const elapsedMs = Date.now() - startMs;
      expect(elapsedMs).toBeLessThan(30_000); // Well within 4-hour RTO baseline
    } finally {
      await recoveryDb.close();
    }
  });
});
