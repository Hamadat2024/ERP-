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

describe('Stage 4 Business Operations — Full QA & Security Suite', () => {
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

  it('S4-SEC-01 (Portal Privilege Escalation Guard): Portal users cannot access internal ERP HR, Finance, Projects, Maintenance, or Claim Review APIs', async () => {
    const cust1 = await login('cust1@beta.local', 'tenant', 'beta-enterprise');
    const supp1 = await login('supp1@beta.local', 'tenant', 'beta-enterprise');

    const checks = [
      request(app.getHttpServer()).get('/v1/erp/employees').set('Authorization', `Bearer ${cust1}`),
      request(app.getHttpServer()).get(`/v1/erp/finance/statements?legalEntityId=${SEED_IDS.ENTITY_B1}`).set('Authorization', `Bearer ${cust1}`),
      request(app.getHttpServer()).post('/v1/erp/projects').set('Authorization', `Bearer ${cust1}`).send({ legalEntityId: SEED_IDS.ENTITY_B1, code: 'X', nameEn: 'X', nameAr: 'X', currency: 'AED', budgetAmount: '1' }),
      request(app.getHttpServer()).post('/v1/erp/maintenance/assets').set('Authorization', `Bearer ${supp1}`).send({ legalEntityId: SEED_IDS.ENTITY_B1, assetCode: 'X', nameEn: 'X' }),
      request(app.getHttpServer()).post(`/v1/erp/claims/${crypto.randomUUID()}/review`).set('Authorization', `Bearer ${cust1}`).send({ status: 'approved', internalDecisionNotes: 'Self-approve' }),
      // Cross-tenant x-tenant-id spoofing from portal user
      request(app.getHttpServer()).get('/v1/portal/orders').set('Authorization', `Bearer ${cust1}`).set('x-tenant-id', SEED_IDS.TENANT_A),
    ];

    const results = await Promise.all(checks);
    for (const r of results) {
      expect(r.status).toBe(403);
      expect(r.body.code).toBe('ACCESS_DENIED');
    }
  });

  it('S4-QA-01 (Input Validation): Inverted leave dates, invalid enums, bad UUIDs, and nonexistent asset IDs return clean 400/404 (never 500)', async () => {
    const ownerB = await login('owner@beta.local', 'tenant', 'beta-enterprise');

    // 1. Inverted leave dates (endDate < startDate) -> 400
    const badDates = await request(app.getHttpServer())
      .post('/v1/erp/hr/leave')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ employeeId: SEED_IDS.EMP_B1, leaveType: 'annual', startDate: '2026-12-25', endDate: '2026-12-20' });
    expect(badDates.status).toBe(400);

    // 2. Invalid leaveType -> 400
    const badType = await request(app.getHttpServer())
      .post('/v1/erp/hr/leave')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ employeeId: SEED_IDS.EMP_B1, leaveType: 'sabbatical', startDate: '2026-12-20', endDate: '2026-12-21' });
    expect(badType.status).toBe(400);

    // 3. Invalid customerPartyId on project -> 400
    const badProj = await request(app.getHttpServer())
      .post('/v1/erp/projects')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_B1, customerPartyId: 'not-a-uuid', code: 'P1', nameEn: 'P', nameAr: 'P', currency: 'AED', budgetAmount: '100' });
    expect(badProj.status).toBe(400);

    // 4. Nonexistent equipment asset -> 404 (not 500 FK error)
    const missingAsset = await request(app.getHttpServer())
      .post('/v1/erp/maintenance/work-orders')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ assetId: crypto.randomUUID(), woType: 'preventive', description: 'Check' });
    expect(missingAsset.status).toBe(404);

    // 5. Invalid support ticket queueType / severity -> 400
    const badTicket = await request(app.getHttpServer())
      .post('/v1/erp/support/tickets')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ queueType: 'invalid_queue', category: 'ops', severity: 'urgent', subject: 'Test' });
    expect(badTicket.status).toBe(400);
  });

  it('S4-QA-02 (State Immutability): Completed work orders and settled customer claims cannot be mutated', async () => {
    const ownerB = await login('owner@beta.local', 'tenant', 'beta-enterprise');
    const cust1 = await login('cust1@beta.local', 'tenant', 'beta-enterprise');

    // 1. Work order double-completion blocked with 409
    const asset = await request(app.getHttpServer())
      .post('/v1/erp/maintenance/assets')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_B1, assetCode: 'CHILLER-01', nameEn: 'HVAC Chiller' });
    const wo = await request(app.getHttpServer())
      .post('/v1/erp/maintenance/work-orders')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ assetId: asset.body.id, woType: 'preventive', description: 'Filter service' });
    const c1 = await request(app.getHttpServer())
      .post(`/v1/erp/maintenance/work-orders/${wo.body.id}/complete`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ partsCost: '200.00', laborCost: '150.00', downtimeMinutes: 30 });
    expect(c1.status).toBe(201);

    const c2 = await request(app.getHttpServer())
      .post(`/v1/erp/maintenance/work-orders/${wo.body.id}/complete`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ partsCost: '999.00', laborCost: '999.00', downtimeMinutes: 999 });
    expect(c2.status).toBe(409);
    expect(c2.body.code).toBe('REVISION_CONFLICT');

    // 2. Settled customer claim cannot be modified (409)
    const so = await request(app.getHttpServer())
      .post('/v1/erp/sales-orders')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_B1,
        partyId: SEED_IDS.CUST_B1,
        warehouseId: SEED_IDS.WH_B1,
        currency: 'AED',
        lines: [{ itemId: SEED_IDS.ITEM_B1, quantity: '1', unitPrice: '5000.00' }],
      });
    const claim = await request(app.getHttpServer())
      .post('/v1/portal/claims')
      .set('Authorization', `Bearer ${cust1}`)
      .send({ salesOrderId: so.body.id, reason: 'Missing cable' });

    const settled = await request(app.getHttpServer())
      .post(`/v1/erp/claims/${claim.body.id}/review`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ status: 'settled', internalDecisionNotes: 'Cable shipped', publicResolutionNote: 'Settled' });
    expect(settled.status).toBe(201);

    const mutateSettled = await request(app.getHttpServer())
      .post(`/v1/erp/claims/${claim.body.id}/review`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ status: 'rejected', internalDecisionNotes: 'Retroactive reject' });
    expect(mutateSettled.status).toBe(409);
    expect(mutateSettled.body.code).toBe('REVISION_CONFLICT');
  });

  it('S4-SEC-02 (Suspended Tenant Enforcement on Operations & Portals): Writes blocked while portal reads remain scoped', async () => {
    const subMgr = await login('submgr@erpplus.local', 'provider');
    const ownerB = await login('owner@beta.local', 'tenant', 'beta-enterprise');
    const cust1 = await login('cust1@beta.local', 'tenant', 'beta-enterprise');

    const susp = await request(app.getHttpServer())
      .post(`/v1/control/subscriptions/${SEED_IDS.CONTRACT_B}/changes`)
      .set('Authorization', `Bearer ${subMgr}`)
      .send({ expectedRevision: 1, newStatus: 'suspended', reason: 'Stage 4 suspension test' });
    expect(susp.status).toBe(201);

    // HR leave & portal claim writes blocked
    const blockedLeave = await request(app.getHttpServer())
      .post('/v1/erp/hr/leave')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ employeeId: SEED_IDS.EMP_B1, leaveType: 'annual', startDate: '2026-12-20', endDate: '2026-12-21' });
    expect(blockedLeave.status).toBe(403);
    expect(blockedLeave.body.code).toBe('TENANT_SUSPENDED');

    const blockedClaim = await request(app.getHttpServer())
      .post('/v1/portal/claims')
      .set('Authorization', `Bearer ${cust1}`)
      .send({ salesOrderId: crypto.randomUUID(), reason: 'Blocked' });
    expect(blockedClaim.status).toBe(403);
    expect(blockedClaim.body.code).toBe('TENANT_SUSPENDED');

    // Portal read-only orders & claims remain accessible under retention policy
    const readOrders = await request(app.getHttpServer())
      .get('/v1/portal/orders')
      .set('Authorization', `Bearer ${cust1}`);
    expect(readOrders.status).toBe(200);
    expect(readOrders.body.orders.length).toBeGreaterThanOrEqual(1);
  });
});
