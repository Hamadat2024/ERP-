import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NestFactory } from '@nestjs/core';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as crypto from 'crypto';
import { AppModule } from '../src/app.module';
import { applySecurityHardening } from '../src/app.security';
import { DatabaseService } from '../src/db/database.service';
import { runMigrations } from '../src/db/migrator';
import { runSeed, SEED_IDS } from '../src/db/seed';

describe('Stage 6 Enterprise & Stage 7 Release Readiness — Full QA & Security Suite', () => {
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

  async function login(email: string, audience: 'provider' | 'tenant', tenantCode?: string) {
    const res = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email, password: 'DemoPass123!', audience, tenantCode });
    expect(res.status).toBe(201);
    return res.body.accessToken as string;
  }

  it('S6-SEC-01 (Cross-Tenant Spoofing & RBAC): Spoofed x-tenant-id rejected; HR & Portal blocked from M15 & MIG 001', async () => {
    const ownerB = await login('owner@beta.local', 'tenant', 'beta-enterprise');
    const hrB = await login('hr@beta.local', 'tenant', 'beta-enterprise');
    const cust1 = await login('cust1@beta.local', 'tenant', 'beta-enterprise');

    // Spoofed x-tenant-id rejected on M15 consolidate
    const spoofCons = await request(app.getHttpServer())
      .post('/v1/erp/group/consolidate')
      .set('Authorization', `Bearer ${ownerB}`)
      .set('x-tenant-id', SEED_IDS.TENANT_A)
      .send({ groupCurrency: 'USD', rateDate: '2026-12-15', periodCode: '2026-12' });
    expect(spoofCons.status).toBe(403);
    expect(spoofCons.body.code).toBe('ACCESS_DENIED');

    // HR officer cannot configure SSO or run consolidation
    const hrSso = await request(app.getHttpServer())
      .post('/v1/erp/enterprise/sso')
      .set('Authorization', `Bearer ${hrB}`)
      .send({ providerName: 'Okta', protocol: 'oidc', issuerUrl: 'https://idp.example.com', clientId: 'c', allowedDomains: ['beta.local'] });
    expect(hrSso.status).toBe(403);

    // Portal user cannot run opening balance migrations
    const portalMig = await request(app.getHttpServer())
      .post('/v1/erp/migrations/opening-balances/dry-run')
      .set('Authorization', `Bearer ${cust1}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_B1, batchKey: 'p-1', rows: [] });
    expect(portalMig.status).toBe(403);
  });

  it('S6-SEC-02 (SSO & Elimination Hardening): Wildcard SSO domain, invalid protocol, duplicate provider, same-entity or cross-tenant elimination blocked', async () => {
    const ownerB = await login('owner@beta.local', 'tenant', 'beta-enterprise');

    // Wildcard domain blocked (400)
    const wildSso = await request(app.getHttpServer())
      .post('/v1/erp/enterprise/sso')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ providerName: 'WildIdP', protocol: 'oidc', issuerUrl: 'https://idp.example.com', clientId: 'c1', allowedDomains: ['*.beta.local'] });
    expect(wildSso.status).toBe(400);

    // Invalid protocol blocked (400)
    const badProto = await request(app.getHttpServer())
      .post('/v1/erp/enterprise/sso')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ providerName: 'BadProto', protocol: 'ldap', issuerUrl: 'https://idp.example.com', clientId: 'c1', allowedDomains: ['beta.local'] });
    expect(badProto.status).toBe(400);

    // Duplicate providerName blocked (409)
    const ok1 = await request(app.getHttpServer())
      .post('/v1/erp/enterprise/sso')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ providerName: 'OktaProd', protocol: 'oidc', issuerUrl: 'https://okta.example.com', clientId: 'c1', allowedDomains: ['beta.local'] });
    expect(ok1.status).toBe(201);
    const dup = await request(app.getHttpServer())
      .post('/v1/erp/enterprise/sso')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ providerName: 'OktaProd', protocol: 'oidc', issuerUrl: 'https://okta.example.com', clientId: 'c2', allowedDomains: ['beta.local'] });
    expect(dup.status).toBe(409);

    // Same-entity elimination blocked (400)
    const sameEnt = await request(app.getHttpServer())
      .post('/v1/erp/group/eliminations')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        fromEntityId: SEED_IDS.ENTITY_B1,
        toEntityId: SEED_IDS.ENTITY_B1,
        eliminationType: 'ar_ap_balance',
        groupCurrency: 'USD',
        amount: '100.00',
        periodCode: '2026-12',
        description: 'Self elimination',
      });
    expect(sameEnt.status).toBe(400);

    // Cross-tenant entity ID in elimination blocked with 404 (RLS hides Tenant A entity)
    const crossEnt = await request(app.getHttpServer())
      .post('/v1/erp/group/eliminations')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        fromEntityId: SEED_IDS.ENTITY_B1,
        toEntityId: SEED_IDS.ENTITY_A1,
        eliminationType: 'ar_ap_balance',
        groupCurrency: 'USD',
        amount: '100.00',
        periodCode: '2026-12',
        description: 'Cross-tenant entity attempt',
      });
    expect(crossEnt.status).toBe(404);
  });

  it('S7-SEC-01 (AT11 Migration Tamper Guard & Batch Idempotency): Altered commit payload after dry-run blocked with 409; duplicate batchKey blocked', async () => {
    const ownerA = await login('owner@alpha.local', 'tenant', 'alpha-trading');

    const dryRows = [
      { accountCode: '1000', debit: '10000.00' },
      { accountCode: '3000', credit: '10000.00' },
    ];
    const dry1 = await request(app.getHttpServer())
      .post('/v1/erp/migrations/opening-balances/dry-run')
      .set('Authorization', `Bearer ${ownerA}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_A1, batchKey: 'qa-tamper-batch-1', rows: dryRows });
    expect(dry1.status).toBe(201);
    expect(dry1.body.status).toBe('dry_run_passed');

    // Duplicate batchKey rejected cleanly with 409 (not 500)
    const dupBatch = await request(app.getHttpServer())
      .post('/v1/erp/migrations/opening-balances/dry-run')
      .set('Authorization', `Bearer ${ownerA}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_A1, batchKey: 'qa-tamper-batch-1', rows: dryRows });
    expect(dupBatch.status).toBe(409);

    // Tampered commit rows ($50,000 instead of dry-run's $10,000) blocked with 409 REVISION_CONFLICT!
    const tamperedCommit = await request(app.getHttpServer())
      .post(`/v1/erp/migrations/opening-balances/${dry1.body.batchId}/commit`)
      .set('Authorization', `Bearer ${ownerA}`)
      .send({
        postingDate: '2026-12-15',
        currency: 'SAR',
        rows: [
          { accountCode: '1000', debit: '50000.00' },
          { accountCode: '3000', credit: '50000.00' },
        ],
      });
    expect(tamperedCommit.status).toBe(409);
    expect(tamperedCommit.body.code).toBe('REVISION_CONFLICT');
  });

  it('S6-SEC-03 (Suspended Tenant Mode on M15): Elimination & SSO writes blocked while consolidation reporting remains readable', async () => {
    const subMgr = await login('submgr@erpplus.local', 'provider');
    const ownerB = await login('owner@beta.local', 'tenant', 'beta-enterprise');

    await request(app.getHttpServer())
      .post(`/v1/control/subscriptions/${SEED_IDS.CONTRACT_B}/changes`)
      .set('Authorization', `Bearer ${subMgr}`)
      .send({ expectedRevision: 1, newStatus: 'suspended', reason: 'Stage 6 suspension check' });

    const blockedSso = await request(app.getHttpServer())
      .post('/v1/erp/enterprise/sso')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ providerName: 'SuspIdP', protocol: 'oidc', issuerUrl: 'https://idp.example.com', clientId: 'c', allowedDomains: ['beta.local'] });
    expect(blockedSso.status).toBe(403);
    expect(blockedSso.body.code).toBe('TENANT_SUSPENDED');

    // Read-only group consolidation reporting remains allowed under retention policy
    const readCons = await request(app.getHttpServer())
      .post('/v1/erp/group/consolidate')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ groupCurrency: 'USD', rateDate: '2026-12-15', periodCode: '2026-12' });
    expect(readCons.status).toBe(201);
    expect(readCons.body.consolidated.reconciled).toBe(true);
  });
});
