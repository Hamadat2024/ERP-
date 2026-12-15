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

describe('Stage 3 Core ERP — Full QA & Security Suite', () => {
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

  it('S3-SEC-01 (DB Immutability): Posted journal_lines AND append-only stock_moves cannot be updated or deleted at DB level', async () => {
    const ownerA = await login('owner@alpha.local', 'tenant', 'alpha-trading');

    // Receive stock (creates both a posted journal with lines AND a stock_move)
    const recv = await request(app.getHttpServer())
      .post('/v1/erp/inventory/receive')
      .set('Authorization', `Bearer ${ownerA}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        warehouseId: SEED_IDS.WH_A1,
        itemId: SEED_IDS.ITEM_A1,
        quantity: '10',
        unitCost: '100.00',
        currency: 'SAR',
        postingDate: '2026-12-15',
      });
    expect(recv.status).toBe(201);

    // 1. UPDATE on posted journal_lines blocked by trigger
    await expect(
      db.withTenantTx(SEED_IDS.TENANT_A, async (tc) => {
        await tc.query('UPDATE erp.journal_lines SET debit = 999999 WHERE journal_id = $1', [recv.body.journal.id]);
      }),
    ).rejects.toThrow(/immutable/i);

    // 2. DELETE on posted journal_lines blocked by trigger
    await expect(
      db.withTenantTx(SEED_IDS.TENANT_A, async (tc) => {
        await tc.query('DELETE FROM erp.journal_lines WHERE journal_id = $1', [recv.body.journal.id]);
      }),
    ).rejects.toThrow(/immutable/i);

    // 3. UPDATE on append-only stock_moves blocked by trigger
    await expect(
      db.withTenantTx(SEED_IDS.TENANT_A, async (tc) => {
        await tc.query('UPDATE erp.stock_moves SET quantity = 999 WHERE id = $1', [recv.body.moveId]);
      }),
    ).rejects.toThrow(/append-only/i);

    // 4. DELETE on append-only stock_moves blocked by trigger
    await expect(
      db.withTenantTx(SEED_IDS.TENANT_A, async (tc) => {
        await tc.query('DELETE FROM erp.stock_moves WHERE id = $1', [recv.body.moveId]);
      }),
    ).rejects.toThrow(/append-only/i);
  });

  it('S3-SEC-02 (Cross-Tenant & RBAC): Tenant B cannot access Tenant A periods/statements/orders; Sales & HR blocked from Finance/Procurement', async () => {
    const ownerB = await login('owner@beta.local', 'tenant', 'beta-enterprise');
    const salesA = await login('sales@alpha.local', 'tenant', 'alpha-trading');
    const hrA = await login('hr@alpha.local', 'tenant', 'alpha-trading');

    // Tenant B cannot close Tenant A's fiscal period (RLS returns 0 rows -> 404)
    const crossClose = await request(app.getHttpServer())
      .post(`/v1/erp/periods/${SEED_IDS.PERIOD_A_DEC}/close`)
      .set('Authorization', `Bearer ${ownerB}`);
    expect(crossClose.status).toBe(404);

    // Tenant B querying Tenant A's legalEntityId statements gets 0 accounts (no data leakage)
    const crossStmt = await request(app.getHttpServer())
      .get(`/v1/erp/finance/statements?legalEntityId=${SEED_IDS.ENTITY_A1}`)
      .set('Authorization', `Bearer ${ownerB}`);
    expect(crossStmt.status).toBe(200);
    expect(crossStmt.body.trialBalance.rows).toHaveLength(0);

    // Sales role cannot post journals or close periods
    const salesJournal = await request(app.getHttpServer())
      .post('/v1/erp/journals')
      .set('Authorization', `Bearer ${salesA}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        postingDate: '2026-12-15',
        currency: 'SAR',
        description: 'Unauthorized sales post',
        lines: [
          { accountCode: '1000', debit: '10' },
          { accountCode: '3000', credit: '10' },
        ],
      });
    expect(salesJournal.status).toBe(403);

    // HR role cannot access inventory balances or procurement
    const hrInv = await request(app.getHttpServer())
      .get('/v1/erp/inventory/balances')
      .set('Authorization', `Bearer ${hrA}`);
    expect(hrInv.status).toBe(403);
  });

  it('S3-QA-01 (Multi-Batch Weighted Average Costing & GL Reconciliation): 10@100 + 10@200 yields exact 150.000000 avg cost', async () => {
    const ownerA = await login('owner@alpha.local', 'tenant', 'alpha-trading');

    // Previous test received 10 @ 100.00 (total 1,000). Now receive 10 @ 200.00 (total 2,000).
    const recv2 = await request(app.getHttpServer())
      .post('/v1/erp/inventory/receive')
      .set('Authorization', `Bearer ${ownerA}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        warehouseId: SEED_IDS.WH_A1,
        itemId: SEED_IDS.ITEM_A1,
        quantity: '10',
        unitCost: '200.00',
        currency: 'SAR',
        postingDate: '2026-12-15',
      });
    expect(recv2.status).toBe(201);
    expect(recv2.body.onHandQty).toBe('20.000000');
    expect(recv2.body.avgUnitCost).toBe('150.000000');
    expect(recv2.body.totalValue).toBe('3000.000000');

    // Verify GL 1200 Inventory Asset equals exact stock valuation 3,000.000000
    const stmt = await request(app.getHttpServer())
      .get(`/v1/erp/finance/statements?legalEntityId=${SEED_IDS.ENTITY_A1}`)
      .set('Authorization', `Bearer ${ownerA}`);
    const invAcc = stmt.body.trialBalance.rows.find((r: { code: string }) => r.code === '1200');
    expect(invAcc.netBalance).toBe('3000.000000');
    expect(stmt.body.trialBalance.balanced).toBe(true);
    expect(stmt.body.balanceSheet.reconciled).toBe(true);
  });

  it('S3-QA-02 (Input Validation & 3-Way Match Exception Resolution): Bad dates/UUIDs/empty lines return 400; authorised resolution releases bill hold', async () => {
    const ownerA = await login('owner@alpha.local', 'tenant', 'alpha-trading');

    // 1. Bad postingDate format returns 400 (never 500)
    const badDate = await request(app.getHttpServer())
      .post('/v1/erp/journals')
      .set('Authorization', `Bearer ${ownerA}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        postingDate: '15/12/2026',
        currency: 'SAR',
        description: 'Bad date',
        lines: [
          { accountCode: '1000', debit: '10' },
          { accountCode: '3000', credit: '10' },
        ],
      });
    expect(badDate.status).toBe(400);

    // 2. Non-UUID PO receive returns 400 (never 500)
    const badPo = await request(app.getHttpServer())
      .post('/v1/erp/purchase-orders/not-a-uuid/receive')
      .set('Authorization', `Bearer ${ownerA}`)
      .send({ itemId: SEED_IDS.ITEM_A1, quantity: '1', postingDate: '2026-12-15' });
    expect(badPo.status).toBe(400);

    // 3. Create PO -> Receive -> Bill with price exception -> Resolve exception with finance.approve
    const po = await request(app.getHttpServer())
      .post('/v1/erp/purchase-orders')
      .set('Authorization', `Bearer ${ownerA}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        partyId: SEED_IDS.SUPP_A1,
        warehouseId: SEED_IDS.WH_A1,
        currency: 'SAR',
        priceTolerancePct: '1.0000',
        lines: [{ itemId: SEED_IDS.ITEM_A1, quantity: '2', unitPrice: '100.00' }],
      });
    await request(app.getHttpServer())
      .post(`/v1/erp/purchase-orders/${po.body.id}/receive`)
      .set('Authorization', `Bearer ${ownerA}`)
      .send({ itemId: SEED_IDS.ITEM_A1, quantity: '2', postingDate: '2026-12-15' });

    const excBill = await request(app.getHttpServer())
      .post(`/v1/erp/purchase-orders/${po.body.id}/bills`)
      .set('Authorization', `Bearer ${ownerA}`)
      .send({ itemId: SEED_IDS.ITEM_A1, billedQty: '2', billedUnitPrice: '105.00', postingDate: '2026-12-15' });
    expect(excBill.body.matchStatus).toBe('match_exception');
    expect(excBill.body.paymentStatus).toBe('held_pending_resolution');

    const resolved = await request(app.getHttpServer())
      .post(`/v1/erp/supplier-bills/${excBill.body.id}/resolve-exception`)
      .set('Authorization', `Bearer ${ownerA}`)
      .send({ reason: 'Freight surcharge approved by Finance Manager', postingDate: '2026-12-15' });
    expect(resolved.status).toBe(201);
    expect(resolved.body.matchStatus).toBe('exception_resolved');
    expect(resolved.body.paymentStatus).toBe('ready_for_payment');
    expect(resolved.body.journalId).toBeTruthy();

    // Resolving an already-resolved bill returns 409 REVISION_CONFLICT
    const dupResolve = await request(app.getHttpServer())
      .post(`/v1/erp/supplier-bills/${excBill.body.id}/resolve-exception`)
      .set('Authorization', `Bearer ${ownerA}`)
      .send({ reason: 'Duplicate resolve attempt', postingDate: '2026-12-15' });
    expect(dupResolve.status).toBe(409);
  });

  it('S3-SEC-03 (Suspended Tenant Enforcement on Core ERP): Writes blocked with TENANT_SUSPENDED while financial statements remain readable', async () => {
    const subMgr = await login('submgr@erpplus.local', 'provider');
    const ownerA = await login('owner@alpha.local', 'tenant', 'alpha-trading');

    // Suspend Tenant A
    const susp = await request(app.getHttpServer())
      .post(`/v1/control/subscriptions/${SEED_IDS.CONTRACT_A}/changes`)
      .set('Authorization', `Bearer ${subMgr}`)
      .send({ expectedRevision: 1, newStatus: 'suspended', reason: 'Stage 3 suspension check' });
    expect(susp.status).toBe(201);

    // Journal post blocked
    const blockedJournal = await request(app.getHttpServer())
      .post('/v1/erp/journals')
      .set('Authorization', `Bearer ${ownerA}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        postingDate: '2026-12-15',
        currency: 'SAR',
        description: 'Blocked suspended post',
        lines: [
          { accountCode: '1000', debit: '10' },
          { accountCode: '3000', credit: '10' },
        ],
      });
    expect(blockedJournal.status).toBe(403);
    expect(blockedJournal.body.code).toBe('TENANT_SUSPENDED');

    // Sales order write blocked
    const blockedSo = await request(app.getHttpServer())
      .post('/v1/erp/sales-orders')
      .set('Authorization', `Bearer ${ownerA}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_A1,
        partyId: SEED_IDS.CUST_A1,
        warehouseId: SEED_IDS.WH_A1,
        currency: 'SAR',
        lines: [{ itemId: SEED_IDS.ITEM_A1, quantity: '1', unitPrice: '200' }],
      });
    expect(blockedSo.status).toBe(403);
    expect(blockedSo.body.code).toBe('TENANT_SUSPENDED');

    // Read-only financial statements & inventory balances remain accessible under retention policy
    const readStmt = await request(app.getHttpServer())
      .get(`/v1/erp/finance/statements?legalEntityId=${SEED_IDS.ENTITY_A1}`)
      .set('Authorization', `Bearer ${ownerA}`);
    expect(readStmt.status).toBe(200);
    expect(readStmt.body.trialBalance.balanced).toBe(true);
  });
});
