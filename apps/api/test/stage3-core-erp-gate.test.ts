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

describe('Stage 3 Core ERP Gate — M01 Finance, M02 Sales, M03 Procurement, M04 Inventory (AT05, AT06, FLOW 001-003)', () => {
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

  async function loginOwnerA() {
    const res = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: 'owner@alpha.local', password: 'DemoPass123!', audience: 'tenant', tenantCode: 'alpha-trading' });
    expect(res.status).toBe(201);
    return res.body.accessToken as string;
  }

  it('AT05 (M01 Finance): Unbalanced journal blocked, duplicate source blocked, immutable posted journal, linked reversal, and period lock', async () => {
    const token = await loginOwnerA();

    // 1. Unbalanced journal blocked (400)
    const unbalanced = await request(app.getHttpServer())
      .post('/v1/erp/journals')
      .set('Authorization', `Bearer ${token}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        postingDate: '2026-12-15',
        currency: 'SAR',
        description: 'Unbalanced attempt',
        lines: [
          { accountCode: '1000', debit: '1000.00' },
          { accountCode: '3000', credit: '900.00' },
        ],
      });
    expect(unbalanced.status).toBe(400);

    // 2. Balanced opening equity journal posts cleanly
    const sourceId = crypto.randomUUID();
    const balanced = await request(app.getHttpServer())
      .post('/v1/erp/journals')
      .set('Authorization', `Bearer ${token}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        postingDate: '2026-12-15',
        currency: 'SAR',
        description: 'Owner capital injection',
        sourceType: 'capital_entry',
        sourceId,
        lines: [
          { accountCode: '1000', debit: '100000.00' },
          { accountCode: '3000', credit: '100000.00' },
        ],
      });
    expect(balanced.status).toBe(201);
    expect(balanced.body.totalDebit).toBe('100000.000000');

    // 3. Duplicate source posting blocked with 409 (AT05 / FIN 003)
    const dup = await request(app.getHttpServer())
      .post('/v1/erp/journals')
      .set('Authorization', `Bearer ${token}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        postingDate: '2026-12-15',
        currency: 'SAR',
        description: 'Duplicate source attempt',
        sourceType: 'capital_entry',
        sourceId,
        lines: [
          { accountCode: '1000', debit: '100000.00' },
          { accountCode: '3000', credit: '100000.00' },
        ],
      });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('REVISION_CONFLICT');

    // 4. Direct DB mutation on posted journal blocked by immutability trigger (FIN 002)
    await expect(
      db.withTenantTx(SEED_IDS.TENANT_A, async (tc) => {
        await tc.query("UPDATE erp.journals SET description = 'Tampered' WHERE id = $1", [balanced.body.id]);
      }),
    ).rejects.toThrow(/immutable/i);

    // 5. Close period -> posting blocked with PERIOD_CLOSED; authorised reopen restores posting
    const closeRes = await request(app.getHttpServer())
      .post(`/v1/erp/periods/${SEED_IDS.PERIOD_A_DEC}/close`)
      .set('Authorization', `Bearer ${token}`);
    expect(closeRes.status).toBe(201);

    const lockedPost = await request(app.getHttpServer())
      .post('/v1/erp/journals')
      .set('Authorization', `Bearer ${token}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        postingDate: '2026-12-15',
        currency: 'SAR',
        description: 'Backdated into closed period',
        lines: [
          { accountCode: '1000', debit: '50.00' },
          { accountCode: '3000', credit: '50.00' },
        ],
      });
    expect(lockedPost.status).toBe(409);
    expect(lockedPost.body.code).toBe('PERIOD_CLOSED');

    const reopenRes = await request(app.getHttpServer())
      .post(`/v1/erp/periods/${SEED_IDS.PERIOD_A_DEC}/reopen`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Month-end adjusting entry approved by finance manager' });
    expect(reopenRes.status).toBe(201);

    // 6. Linked reversal posts cleanly
    const rev = await request(app.getHttpServer())
      .post(`/v1/erp/journals/${balanced.body.id}/reverse`)
      .set('Authorization', `Bearer ${token}`)
      .send({ postingDate: '2026-12-15', reason: 'Test reversal verification' });
    expect(rev.status).toBe(201);
  });

  it('AT06 & FLOW 002 (M03 Procurement + M04 Inventory): Partial goods receipt, weighted average valuation, and 3-way match tolerance hold', async () => {
    const token = await loginOwnerA();

    // 1. Create PO for 10 laptops @ SAR 3,000.00 (2% price tolerance)
    const poRes = await request(app.getHttpServer())
      .post('/v1/erp/purchase-orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        partyId: SEED_IDS.SUPP_A1,
        warehouseId: SEED_IDS.WH_A1,
        currency: 'SAR',
        priceTolerancePct: '2.0000',
        lines: [{ itemId: SEED_IDS.ITEM_A1, quantity: '10', unitPrice: '3000.00' }],
      });
    expect(poRes.status).toBe(201);
    const poId = poRes.body.id as string;

    // 2. Partial goods receipt: 6 units received, 4 open retained
    const grRes = await request(app.getHttpServer())
      .post(`/v1/erp/purchase-orders/${poId}/receive`)
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId: SEED_IDS.ITEM_A1, quantity: '6', postingDate: '2026-12-15' });
    expect(grRes.status).toBe(201);
    expect(grRes.body.poStatus).toBe('partially_received');
    expect(grRes.body.openQty).toBe('4.000000');
    expect(grRes.body.stock.onHandQty).toBe('6.000000');
    expect(grRes.body.stock.avgUnitCost).toBe('3000.000000');

    // 3. Supplier bill exceeding price tolerance (+10% @ 3,300) -> held pending resolution (AT06)
    const badPriceBill = await request(app.getHttpServer())
      .post(`/v1/erp/purchase-orders/${poId}/bills`)
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId: SEED_IDS.ITEM_A1, billedQty: '6', billedUnitPrice: '3300.00', postingDate: '2026-12-15' });
    expect(badPriceBill.status).toBe(201);
    expect(badPriceBill.body.matchStatus).toBe('match_exception');
    expect(badPriceBill.body.paymentStatus).toBe('held_pending_resolution');
    expect(badPriceBill.body.journalId).toBeNull();

    // 4. Supplier bill exceeding received quantity (7 > 6) -> held pending resolution (AT06)
    const badQtyBill = await request(app.getHttpServer())
      .post(`/v1/erp/purchase-orders/${poId}/bills`)
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId: SEED_IDS.ITEM_A1, billedQty: '7', billedUnitPrice: '3000.00', postingDate: '2026-12-15' });
    expect(badQtyBill.status).toBe(201);
    expect(badQtyBill.body.matchStatus).toBe('match_exception');
    expect(badQtyBill.body.paymentStatus).toBe('held_pending_resolution');

    // 5. Matched supplier bill (6 @ 3,000) -> ready_for_payment & posts GRNI/AP journal
    const okBill = await request(app.getHttpServer())
      .post(`/v1/erp/purchase-orders/${poId}/bills`)
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId: SEED_IDS.ITEM_A1, billedQty: '6', billedUnitPrice: '3000.00', postingDate: '2026-12-15' });
    expect(okBill.status).toBe(201);
    expect(okBill.body.matchStatus).toBe('matched');
    expect(okBill.body.paymentStatus).toBe('ready_for_payment');
    expect(okBill.body.journalId).toBeTruthy();
  });

  it('FLOW 003 (Atomic Stock Contention) & FLOW 001 (Quote-to-Cash Partial Delivery, Return & Reconciled Statements)', async () => {
    const token = await loginOwnerA();

    // 1. Concurrent stock contention: 6 units on hand; two concurrent reservations of 4 units -> 1 succeeds, 1 fails (409)
    const [r1, r2] = await Promise.all([
      request(app.getHttpServer())
        .post('/v1/erp/inventory/reserve')
        .set('Authorization', `Bearer ${token}`)
        .send({ warehouseId: SEED_IDS.WH_A1, itemId: SEED_IDS.ITEM_A1, quantity: '4' }),
      request(app.getHttpServer())
        .post('/v1/erp/inventory/reserve')
        .set('Authorization', `Bearer ${token}`)
        .send({ warehouseId: SEED_IDS.WH_A1, itemId: SEED_IDS.ITEM_A1, quantity: '4' }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);

    // 2. Sales Order for 5 units @ SAR 4,500.00 (without extra reservation; delivers from existing stock)
    const soRes = await request(app.getHttpServer())
      .post('/v1/erp/sales-orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        partyId: SEED_IDS.CUST_A1,
        warehouseId: SEED_IDS.WH_A1,
        currency: 'SAR',
        reserveStock: false,
        lines: [{ itemId: SEED_IDS.ITEM_A1, quantity: '5', unitPrice: '4500.00' }],
      });
    expect(soRes.status).toBe(201);
    const soId = soRes.body.id as string;

    // 3. Partial delivery: 3 units (remaining = 2), consuming reservation
    const deliv = await request(app.getHttpServer())
      .post(`/v1/erp/sales-orders/${soId}/deliver`)
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId: SEED_IDS.ITEM_A1, quantity: '3', postingDate: '2026-12-15', consumeReservation: true });
    expect(deliv.status).toBe(201);
    expect(deliv.body.orderStatus).toBe('partially_delivered');
    expect(deliv.body.remainingQty).toBe('2.000000');
    expect(deliv.body.revenueAmount).toBe('13500.000000');
    expect(deliv.body.cogsAmount).toBe('9000.000000');

    // 4. Customer return of 1 unit (referenced against delivered 3)
    const ret = await request(app.getHttpServer())
      .post(`/v1/erp/sales-orders/${soId}/return`)
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId: SEED_IDS.ITEM_A1, quantity: '1', postingDate: '2026-12-15' });
    expect(ret.status).toBe(201);
    expect(ret.body.creditAmount).toBe('4500.000000');

    // Return exceeding remaining delivered qty (3 > 2) blocked with 409
    const overRet = await request(app.getHttpServer())
      .post(`/v1/erp/sales-orders/${soId}/return`)
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId: SEED_IDS.ITEM_A1, quantity: '3', postingDate: '2026-12-15' });
    expect(overRet.status).toBe(409);

    // 5. Financial Statements & Trial Balance reconcile completely (FIN 005)
    const stmt = await request(app.getHttpServer())
      .get(`/v1/erp/finance/statements?legalEntityId=${SEED_IDS.ENTITY_A1}`)
      .set('Authorization', `Bearer ${token}`);
    expect(stmt.status).toBe(200);
    expect(stmt.body.trialBalance.balanced).toBe(true);
    expect(stmt.body.balanceSheet.reconciled).toBe(true);
    // Net sales = 13,500 - 4,500 = 9,000; Net COGS = 9,000 - 3,000 = 6,000; Net Income = 3,000
    expect(stmt.body.incomeStatement.revenue).toBe('9000.000000');
    expect(stmt.body.incomeStatement.expenses).toBe('6000.000000');
    expect(stmt.body.incomeStatement.netIncome).toBe('3000.000000');
  });
});
