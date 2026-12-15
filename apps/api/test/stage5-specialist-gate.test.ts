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

describe('Stage 5 Specialist ERP Gate — M06 Payroll, M09 Manufacturing, M11 Quality Holds & M08 POS', () => {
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

  it('M06 Payroll (FLOW 004): Unvalidated country pack blocked; golden case calculation exact; separate approval posts GL', async () => {
    const payrollOfficer = await login('payroll@beta.local', 'beta-enterprise');
    const ownerB = await login('owner@beta.local', 'beta-enterprise');

    // 1. Unvalidated country pack is strictly blocked (409 APPROVAL_REQUIRED)
    const blockedPack = await request(app.getHttpServer())
      .post('/v1/erp/payroll/runs')
      .set('Authorization', `Bearer ${payrollOfficer}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_B1,
        countryPackId: SEED_IDS.PACK_B_UNVALIDATED,
        periodLabel: '2026-12',
        currency: 'AED',
      });
    expect(blockedPack.status).toBe(409);
    expect(blockedPack.body.code).toBe('APPROVAL_REQUIRED');

    // 2. Validated sandbox golden pack: 42,000 gross, 10% social (4,200), 5% tax (2,100) -> 35,700 net
    const run = await request(app.getHttpServer())
      .post('/v1/erp/payroll/runs')
      .set('Authorization', `Bearer ${payrollOfficer}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_B1,
        countryPackId: SEED_IDS.PACK_B_VALIDATED,
        periodLabel: '2026-12',
        currency: 'AED',
      });
    expect(run.status).toBe(201);
    expect(run.body.totalGross).toBe('42000.000000');
    expect(run.body.totalDeductions).toBe('6300.000000');
    expect(run.body.totalNet).toBe('35700.000000');

    // 3. Payroll officer cannot approve own run (403)
    const selfApp = await request(app.getHttpServer())
      .post(`/v1/erp/payroll/runs/${run.body.id}/approve`)
      .set('Authorization', `Bearer ${payrollOfficer}`)
      .send({ postingDate: '2026-12-15' });
    expect(selfApp.status).toBe(403);

    // 4. Separate approver approves and posts balanced payroll journal
    const posted = await request(app.getHttpServer())
      .post(`/v1/erp/payroll/runs/${run.body.id}/approve`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ postingDate: '2026-12-15' });
    expect(posted.status).toBe(201);
    expect(posted.body.status).toBe('posted');
    expect(posted.body.journalId).toBeTruthy();
  });

  it('M09 Manufacturing (FLOW 005) & M11 Quality Hold: BOM issue, WIP, scrap costing, quality hold blocks release until QC passed', async () => {
    const ownerB = await login('owner@beta.local', 'beta-enterprise');

    // 1. Receive 20 raw chassis @ AED 400.00
    const recv = await request(app.getHttpServer())
      .post('/v1/erp/inventory/receive')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_B1,
        warehouseId: SEED_IDS.WH_B1,
        itemId: SEED_IDS.ITEM_B_RAW,
        quantity: '20',
        unitCost: '400.00',
        currency: 'AED',
        postingDate: '2026-12-15',
      });
    expect(recv.status).toBe(201);

    // 2. Create approved BOM: 1 FG node = 2 raw chassis
    const bom = await request(app.getHttpServer())
      .post('/v1/erp/manufacturing/boms')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        finishedItemId: SEED_IDS.ITEM_B_FG,
        bomCode: 'BOM-NODE-01',
        components: [{ componentItemId: SEED_IDS.ITEM_B_RAW, qtyPerUnit: '2' }],
      });
    expect(bom.status).toBe(201);

    // 3. Create production order for 5 units -> Issue 10 raw chassis (WIP = 4,000)
    const prod = await request(app.getHttpServer())
      .post('/v1/erp/manufacturing/orders')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_B1,
        warehouseId: SEED_IDS.WH_B1,
        bomId: bom.body.id,
        plannedQty: '5',
      });
    expect(prod.status).toBe(201);

    const issued = await request(app.getHttpServer())
      .post(`/v1/erp/manufacturing/orders/${prod.body.id}/issue`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ postingDate: '2026-12-15' });
    expect(issued.status).toBe(201);
    expect(issued.body.wipCost).toBe('4000.000000');

    // 4. Complete production: 4 good output + 1 scrap -> unit cost = 4,000 / 4 = 1,000.00, placed on QC hold
    const comp = await request(app.getHttpServer())
      .post(`/v1/erp/manufacturing/orders/${prod.body.id}/complete`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ outputQty: '4', scrapQty: '1' });
    expect(comp.status).toBe(201);
    expect(comp.body.unitProductionCost).toBe('1000.000000');
    expect(comp.body.qualityStatus).toBe('hold');

    // 5. Quality hold blocks unauthorised stock release (409 APPROVAL_REQUIRED)
    const blockedRelease = await request(app.getHttpServer())
      .post(`/v1/erp/manufacturing/orders/${prod.body.id}/release`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ postingDate: '2026-12-15' });
    expect(blockedRelease.status).toBe(409);
    expect(blockedRelease.body.code).toBe('APPROVAL_REQUIRED');

    // 6. M11 Quality check passes -> Release to warehouse succeeds (4 FG units @ 1,000)
    const qcPass = await request(app.getHttpServer())
      .post(`/v1/erp/quality/checks/${prod.body.id}`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ status: 'passed', findings: 'All thermal and burn-in checks passed' });
    expect(qcPass.status).toBe(201);

    const released = await request(app.getHttpServer())
      .post(`/v1/erp/manufacturing/orders/${prod.body.id}/release`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ postingDate: '2026-12-15' });
    expect(released.status).toBe(201);
    expect(released.body.status).toBe('released');
    expect(released.body.stock.onHandQty).toBe('4.000000');
    expect(released.body.stock.avgUnitCost).toBe('1000.000000');
  });

  it('M08 Retail & POS: Cashier session, stock-integrated sale, cash count reconciliation & balanced GL', async () => {
    const ownerB = await login('owner@beta.local', 'beta-enterprise');

    const sess = await request(app.getHttpServer())
      .post('/v1/erp/pos/sessions')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_B1, warehouseId: SEED_IDS.WH_B1, openingFloat: '500.00' });
    expect(sess.status).toBe(201);

    const sale = await request(app.getHttpServer())
      .post(`/v1/erp/pos/sessions/${sess.body.id}/sales`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ itemId: SEED_IDS.ITEM_B_FG, quantity: '1', unitPrice: '2500.00', postingDate: '2026-12-15' });
    expect(sale.status).toBe(201);
    expect(sale.body.totalAmount).toBe('2500.000000');

    const closed = await request(app.getHttpServer())
      .post(`/v1/erp/pos/sessions/${sess.body.id}/close`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ countedCash: '3000.00' });
    expect(closed.status).toBe(201);
    expect(closed.body.expectedCash).toBe('3000.000000');
    expect(closed.body.cashVariance).toBe('0.000000');

    // Verify Beta Enterprise financial statements remain 100% balanced & reconciled
    const stmt = await request(app.getHttpServer())
      .get(`/v1/erp/finance/statements?legalEntityId=${SEED_IDS.ENTITY_B1}`)
      .set('Authorization', `Bearer ${ownerB}`);
    expect(stmt.status).toBe(200);
    expect(stmt.body.trialBalance.balanced).toBe(true);
    expect(stmt.body.balanceSheet.reconciled).toBe(true);
  });
});
