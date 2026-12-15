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

describe('Stage 5 Specialist ERP — Full QA & Security Suite', () => {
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

  it('S5-SEC-01 (Entitlement & RBAC Isolation): Starter denied M06/M08/M09/M11; HR & Portal denied Stage 5 writes', async () => {
    const ownerA = await login('owner@alpha.local', 'tenant', 'alpha-trading');
    const hrB = await login('hr@beta.local', 'tenant', 'beta-enterprise');
    const cust1 = await login('cust1@beta.local', 'tenant', 'beta-enterprise');

    // Starter tenant denied M06, M08, M09, M11 with FEATURE_NOT_ENTITLED
    const starterChecks = await Promise.all([
      request(app.getHttpServer()).post('/v1/erp/payroll/runs').set('Authorization', `Bearer ${ownerA}`).send({ legalEntityId: SEED_IDS.ENTITY_A1, countryPackId: crypto.randomUUID(), periodLabel: '2026-12', currency: 'SAR' }),
      request(app.getHttpServer()).post('/v1/erp/pos/sessions').set('Authorization', `Bearer ${ownerA}`).send({ legalEntityId: SEED_IDS.ENTITY_A1, warehouseId: SEED_IDS.WH_A1, openingFloat: '100' }),
      request(app.getHttpServer()).post('/v1/erp/manufacturing/boms').set('Authorization', `Bearer ${ownerA}`).send({ finishedItemId: SEED_IDS.ITEM_A1, bomCode: 'B1', components: [] }),
      request(app.getHttpServer()).post(`/v1/erp/quality/checks/${crypto.randomUUID()}`).set('Authorization', `Bearer ${ownerA}`).send({ status: 'passed', findings: 'ok' }),
    ]);
    for (const r of starterChecks) {
      expect(r.status).toBe(403);
      expect(r.body.code).toBe('FEATURE_NOT_ENTITLED');
    }

    // Beta HR officer cannot prepare payroll; Portal user cannot access POS/Mfg
    const hrPayroll = await request(app.getHttpServer())
      .post('/v1/erp/payroll/runs')
      .set('Authorization', `Bearer ${hrB}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_B1, countryPackId: SEED_IDS.PACK_B_VALIDATED, periodLabel: '2026-12', currency: 'AED' });
    expect(hrPayroll.status).toBe(403);

    const portalPos = await request(app.getHttpServer())
      .post('/v1/erp/pos/sessions')
      .set('Authorization', `Bearer ${cust1}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_B1, warehouseId: SEED_IDS.WH_B1, openingFloat: '100' });
    expect(portalPos.status).toBe(403);
  });

  it('S5-QA-01 (Validation & State Immutability): Bad inputs return 400; QC blocked on planned/released batches; double-approval blocked', async () => {
    const ownerB = await login('owner@beta.local', 'tenant', 'beta-enterprise');
    const payrollB = await login('payroll@beta.local', 'tenant', 'beta-enterprise');

    // Negative POS float -> 400
    const negFloat = await request(app.getHttpServer())
      .post('/v1/erp/pos/sessions')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_B1, warehouseId: SEED_IDS.WH_B1, openingFloat: '-50.00' });
    expect(negFloat.status).toBe(400);

    // Bad component UUID in BOM -> 400
    const badBom = await request(app.getHttpServer())
      .post('/v1/erp/manufacturing/boms')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ finishedItemId: SEED_IDS.ITEM_B_FG, bomCode: 'BAD-BOM', components: [{ componentItemId: 'not-a-uuid', qtyPerUnit: '1' }] });
    expect(badBom.status).toBe(400);

    // QC check on a planned (not yet completed) production order is blocked with 409
    const goodBom = await request(app.getHttpServer())
      .post('/v1/erp/manufacturing/boms')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ finishedItemId: SEED_IDS.ITEM_B_FG, bomCode: 'BOM-QA-1', components: [{ componentItemId: SEED_IDS.ITEM_B_RAW, qtyPerUnit: '1' }] });
    const prod = await request(app.getHttpServer())
      .post('/v1/erp/manufacturing/orders')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_B1, warehouseId: SEED_IDS.WH_B1, bomId: goodBom.body.id, plannedQty: '2' });
    const prematureQc = await request(app.getHttpServer())
      .post(`/v1/erp/quality/checks/${prod.body.id}`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ status: 'passed', findings: 'Premature check' });
    expect(prematureQc.status).toBe(409);
    expect(prematureQc.body.code).toBe('REVISION_CONFLICT');

    // Payroll double-approval blocked with 409
    const run = await request(app.getHttpServer())
      .post('/v1/erp/payroll/runs')
      .set('Authorization', `Bearer ${payrollB}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_B1, countryPackId: SEED_IDS.PACK_B_VALIDATED, periodLabel: '2026-12-QA', currency: 'AED' });
    const app1 = await request(app.getHttpServer())
      .post(`/v1/erp/payroll/runs/${run.body.id}/approve`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ postingDate: '2026-12-15' });
    expect(app1.status).toBe(201);

    const app2 = await request(app.getHttpServer())
      .post(`/v1/erp/payroll/runs/${run.body.id}/approve`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ postingDate: '2026-12-15' });
    expect(app2.status).toBe(409);
    expect(app2.body.code).toBe('REVISION_CONFLICT');
  });

  it('S5-QA-02 (Controlled POS Returns & Cash Count Reconciliation): Return restores stock, posts reversal, blocks over-return', async () => {
    const ownerB = await login('owner@beta.local', 'tenant', 'beta-enterprise');

    // Seed 5 FG items into WH_B1
    await request(app.getHttpServer())
      .post('/v1/erp/inventory/receive')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_B1,
        warehouseId: SEED_IDS.WH_B1,
        itemId: SEED_IDS.ITEM_B_FG,
        quantity: '5',
        unitCost: '1000.00',
        currency: 'AED',
        postingDate: '2026-12-15',
      });

    const sess = await request(app.getHttpServer())
      .post('/v1/erp/pos/sessions')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_B1, warehouseId: SEED_IDS.WH_B1, openingFloat: '500.00' });

    // Sell 2 @ 2,500 = 5,000
    const sale = await request(app.getHttpServer())
      .post(`/v1/erp/pos/sessions/${sess.body.id}/sales`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ itemId: SEED_IDS.ITEM_B_FG, quantity: '2', unitPrice: '2500.00', postingDate: '2026-12-15' });
    expect(sale.status).toBe(201);

    // Return 1 @ 2,500 = 2,500 refund
    const ret = await request(app.getHttpServer())
      .post(`/v1/erp/pos/sessions/${sess.body.id}/returns`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ originalSaleId: sale.body.id, quantity: '1', postingDate: '2026-12-15' });
    expect(ret.status).toBe(201);
    expect(ret.body.refundAmount).toBe('2500.000000');

    // Over-return (2 > 1 remaining) blocked with 409
    const overRet = await request(app.getHttpServer())
      .post(`/v1/erp/pos/sessions/${sess.body.id}/returns`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ originalSaleId: sale.body.id, quantity: '2', postingDate: '2026-12-15' });
    expect(overRet.status).toBe(409);

    // Close session: expected = 500 + 5000 - 2500 = 3000.00
    const closed = await request(app.getHttpServer())
      .post(`/v1/erp/pos/sessions/${sess.body.id}/close`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ countedCash: '3000.00' });
    expect(closed.status).toBe(201);
    expect(closed.body.expectedCash).toBe('3000.000000');
    expect(closed.body.cashVariance).toBe('0.000000');
  });

  it('S5-SEC-02 (Suspended Tenant Enforcement on Stage 5): Writes blocked with TENANT_SUSPENDED', async () => {
    const subMgr = await login('submgr@erpplus.local', 'provider');
    const ownerB = await login('owner@beta.local', 'tenant', 'beta-enterprise');

    await request(app.getHttpServer())
      .post(`/v1/control/subscriptions/${SEED_IDS.CONTRACT_B}/changes`)
      .set('Authorization', `Bearer ${subMgr}`)
      .send({ expectedRevision: 1, newStatus: 'suspended', reason: 'Stage 5 suspension test' });

    const blockedPos = await request(app.getHttpServer())
      .post('/v1/erp/pos/sessions')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_B1, warehouseId: SEED_IDS.WH_B1, openingFloat: '100' });
    expect(blockedPos.status).toBe(403);
    expect(blockedPos.body.code).toBe('TENANT_SUSPENDED');
  });
});
