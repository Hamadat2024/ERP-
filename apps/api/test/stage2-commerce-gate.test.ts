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
import { SandboxPaymentAdapter } from '../src/modules/billing/payment-adapter';

describe('Stage 2 Subscription Commerce Gate — AT03, AT08, AT09, Dunning & Reconciliation', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let adapter: SandboxPaymentAdapter;

  beforeAll(async () => {
    process.env.DATABASE_URL = 'pglite://memory';
    app = await NestFactory.create(AppModule, { logger: false, rawBody: true });
    applySecurityHardening(app);
    await app.init();

    db = app.get(DatabaseService);
    adapter = app.get(SandboxPaymentAdapter);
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

  it('AT03 (Webhook Replay & Out-of-Order Protection): 3x paid webhook produces 1 receipt; stale cancellation does NOT revoke active access', async () => {
    const superToken = await login('superadmin@erpplus.local', 'provider');
    const billingOpToken = await login('billingop@erpplus.local', 'provider');

    // Onboard a new trial tenant
    const onboard = await request(app.getHttpServer())
      .post('/v1/control/tenants')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        code: 'delta-commerce',
        name: 'Delta Commerce LLC',
        countryCode: 'SA',
        billingCurrency: 'USD',
        termsVersion: '2026-12-v1',
        planCode: 'starter',
        ownerEmail: 'owner@delta.local',
        ownerName: 'Delta Owner',
        onboardingKey: 'stage2-delta-1',
      });
    expect(onboard.status).toBe(201);
    const tenantId = onboard.body.tenant.id as string;

    const contractId = await db.withControlTx(async (c) => {
      const r = await c.query<{ id: string }>('SELECT id FROM control.contracts WHERE tenant_id = $1', [tenantId]);
      return r.rows[0].id;
    });

    // Create invoice ($79.00)
    const invRes = await request(app.getHttpServer())
      .post('/v1/control/billing/invoices')
      .set('Authorization', `Bearer ${billingOpToken}`)
      .send({
        tenantId,
        contractId,
        currency: 'USD',
        lines: [{ description: 'Starter Monthly Plan', quantity: '1', unitPrice: '79.00' }],
      });
    expect(invRes.status).toBe(201);
    const invoiceId = invRes.body.id as string;

    // 1. Invalid webhook signature is rejected with 401
    const paidPayload = JSON.stringify({
      eventId: 'evt_paid_at03_001',
      eventType: 'payment.succeeded',
      occurredAt: '2026-12-15T12:00:00.000Z',
      data: { invoiceId, providerPaymentId: 'sbx_pay_001', amount: '79.00', currency: 'USD' },
    });
    const badSig = await request(app.getHttpServer())
      .post('/v1/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .set('x-erp-signature', 'deadbeef')
      .send(paidPayload);
    expect(badSig.status).toBe(401);

    // 2. Replay the SAME verified paid webhook THREE times (AT03)
    const validSig = adapter.signSandboxWebhook(paidPayload);
    const w1 = await request(app.getHttpServer())
      .post('/v1/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .set('x-erp-signature', validSig)
      .send(paidPayload);
    const w2 = await request(app.getHttpServer())
      .post('/v1/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .set('x-erp-signature', validSig)
      .send(paidPayload);
    const w3 = await request(app.getHttpServer())
      .post('/v1/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .set('x-erp-signature', validSig)
      .send(paidPayload);

    expect(w1.status).toBe(201);
    expect(w1.body.status).toBe('processed');
    expect(w2.body.status).toBe('duplicate_ignored');
    expect(w3.body.status).toBe('duplicate_ignored');

    // Assert exactly 1 receipt and 1 allocation exist
    const counts = await db.withControlTx(async (c) => {
      const recs = await c.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM control.receipts WHERE tenant_id = $1', [tenantId]);
      const allocs = await c.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM control.receipt_allocations WHERE invoice_id = $1', [invoiceId]);
      const ten = await c.query<{ status: string }>('SELECT status FROM control.tenants WHERE id = $1', [tenantId]);
      return { receipts: Number(recs.rows[0].cnt), allocations: Number(allocs.rows[0].cnt), status: ten.rows[0].status };
    });
    expect(counts).toEqual({ receipts: 1, allocations: 1, status: 'active' });

    // 3. Deliver a STALE cancellation event older than the paid recovery (AT03)
    const staleCancelPayload = JSON.stringify({
      eventId: 'evt_stale_cancel_001',
      eventType: 'subscription.canceled',
      occurredAt: '2026-12-15T11:00:00.000Z', // 1 hour BEFORE paid recovery
      data: { contractId },
    });
    const staleRes = await request(app.getHttpServer())
      .post('/v1/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .set('x-erp-signature', adapter.signSandboxWebhook(staleCancelPayload))
      .send(staleCancelPayload);
    expect(staleRes.status).toBe(201);
    expect(staleRes.body.status).toBe('ignored_stale');
    expect(staleRes.body.preservedState).toBe('active');
  });

  it('AT09 (Partial Refund, Separation of Duties, Cumulative Cap & Callback Replay)', async () => {
    const billingOpToken = await login('billingop@erpplus.local', 'provider');
    const billingApproverToken = await login('billingapprover@erpplus.local', 'provider');

    const receiptId = await db.withControlTx(async (c) => {
      const r = await c.query<{ id: string }>("SELECT id FROM control.receipts WHERE provider_payment_id = 'sbx_pay_001'");
      return r.rows[0].id;
    });

    // 1. Operator requests $30 partial refund on $79 receipt
    const reqRes = await request(app.getHttpServer())
      .post('/v1/control/refunds')
      .set('Authorization', `Bearer ${billingOpToken}`)
      .send({ receiptId, amount: '30.00', reason: 'Partial goodwill adjustment', idempotencyKey: 'ref-at09-1' });
    expect(reqRes.status).toBe(201);
    const refundId = reqRes.body.refund.id as string;

    // 2. Operator cannot approve their own refund (403)
    const selfApprove = await request(app.getHttpServer())
      .post(`/v1/control/refunds/${refundId}/approve`)
      .set('Authorization', `Bearer ${billingOpToken}`);
    expect(selfApprove.status).toBe(403);

    // 3. Separate billing_approver approves refund
    const approveRes = await request(app.getHttpServer())
      .post(`/v1/control/refunds/${refundId}/approve`)
      .set('Authorization', `Bearer ${billingApproverToken}`);
    expect(approveRes.status).toBe(201);
    expect(approveRes.body.status).toBe('succeeded');
    expect(approveRes.body.cumulativeRefunded).toBe('30.000000');

    // 4. Replay refund.succeeded webhook callback -> cumulative refunded stays 30.000000
    const refCbPayload = JSON.stringify({
      eventId: 'evt_ref_cb_001',
      eventType: 'refund.succeeded',
      occurredAt: '2026-12-15T12:15:00.000Z',
      data: { providerRefundId: approveRes.body.providerRefundId },
    });
    const cb1 = await request(app.getHttpServer())
      .post('/v1/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .set('x-erp-signature', adapter.signSandboxWebhook(refCbPayload))
      .send(refCbPayload);
    const cb2 = await request(app.getHttpServer())
      .post('/v1/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .set('x-erp-signature', adapter.signSandboxWebhook(refCbPayload))
      .send(refCbPayload);
    expect(cb1.status).toBe(201);
    expect(cb2.body.status).toBe('duplicate_ignored');

    // 5. Requesting another $55 refund (30 + 55 = 85 > 79) is blocked with 409
    const overRefund = await request(app.getHttpServer())
      .post('/v1/control/refunds')
      .set('Authorization', `Bearer ${billingOpToken}`)
      .send({ receiptId, amount: '55.00', reason: 'Over-limit attempt', idempotencyKey: 'ref-at09-over' });
    expect(overRefund.status).toBe(409);
  });

  it('PAY 001 / SUB 003: Manual bank transfer requires evidence & separate approval before activating tenant', async () => {
    const billingOpToken = await login('billingop@erpplus.local', 'provider');
    const billingApproverToken = await login('billingapprover@erpplus.local', 'provider');

    const invRes = await request(app.getHttpServer())
      .post('/v1/control/billing/invoices')
      .set('Authorization', `Bearer ${billingOpToken}`)
      .send({
        tenantId: SEED_IDS.TENANT_A,
        contractId: SEED_IDS.CONTRACT_A,
        currency: 'USD',
        lines: [{ description: 'Renewal Invoice', quantity: '1', unitPrice: '79.00' }],
      });
    const invoiceId = invRes.body.id as string;

    // Submit bank transfer -> pending_approval
    const subRes = await request(app.getHttpServer())
      .post('/v1/control/billing/bank-transfers')
      .set('Authorization', `Bearer ${billingOpToken}`)
      .send({ tenantId: SEED_IDS.TENANT_A, amount: '79.00', currency: 'USD', evidenceRef: 'WIRE-REF-2026-991' });
    expect(subRes.status).toBe(201);
    expect(subRes.body.status).toBe('pending_approval');

    // Approve by separate billing_approver -> verified, paid, outbox written
    const appRes = await request(app.getHttpServer())
      .post(`/v1/control/billing/bank-transfers/${subRes.body.id}/approve`)
      .set('Authorization', `Bearer ${billingApproverToken}`)
      .send({ invoiceId });
    expect(appRes.status).toBe(201);
    expect(appRes.body.newInvStatus).toBe('paid');
    expect(appRes.body.balanceDue).toBe('0.000000');
  });

  it('SUB 004 / AT08 (Dunning Lifecycle) & PAY 002 (Settlement Reconciliation)', async () => {
    const billingApproverToken = await login('billingapprover@erpplus.local', 'provider');
    const ownerTokenA = await login('owner@alpha.local', 'tenant', 'alpha-trading');

    // 1. Deliver payment.failed webhook -> past_due (use future-relative timestamps so test is clock-independent)
    const baseMs = Date.now() + 60_000;
    const failAt = new Date(baseMs).toISOString();
    const dun1At = new Date(baseMs + 60 * 60 * 1000).toISOString();
    const dun2At = new Date(baseMs + 8 * 24 * 60 * 60 * 1000).toISOString();

    const failPayload = JSON.stringify({
      eventId: 'evt_fail_alpha_001',
      eventType: 'payment.failed',
      occurredAt: failAt,
      data: { contractId: SEED_IDS.CONTRACT_A },
    });
    const failRes = await request(app.getHttpServer())
      .post('/v1/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .set('x-erp-signature', adapter.signSandboxWebhook(failPayload))
      .send(failPayload);
    expect(failRes.status).toBe(201);
    expect(failRes.body.newState).toBe('past_due');

    // 2. Dunning run moves past_due -> grace (7 days)
    const dun1 = await request(app.getHttpServer())
      .post('/v1/control/billing/dunning/run')
      .set('Authorization', `Bearer ${billingApproverToken}`)
      .send({ asOf: dun1At });
    expect(dun1.status).toBe(201);
    expect(dun1.body.transitions.some((t: { tenantId: string; to: string }) => t.tenantId === SEED_IDS.TENANT_A && t.to === 'grace')).toBe(true);

    // 3. Dunning run 8 days later moves grace -> suspended
    const dun2 = await request(app.getHttpServer())
      .post('/v1/control/billing/dunning/run')
      .set('Authorization', `Bearer ${billingApproverToken}`)
      .send({ asOf: dun2At });
    expect(dun2.status).toBe(201);
    expect(dun2.body.transitions.some((t: { tenantId: string; to: string }) => t.tenantId === SEED_IDS.TENANT_A && t.to === 'suspended')).toBe(true);

    // Suspended tenant: writes blocked (TENANT_SUSPENDED), billing invoices read still allowed!
    const blockedWrite = await request(app.getHttpServer())
      .post('/v1/erp/invitations')
      .set('Authorization', `Bearer ${ownerTokenA}`)
      .send({ email: 'blocked@alpha.local', roleKey: 'accountant', idempotencyKey: 's2-susp-1' });
    expect(blockedWrite.status).toBe(403);
    expect(blockedWrite.body.code).toBe('TENANT_SUSPENDED');

    const billingRead = await request(app.getHttpServer())
      .get('/v1/erp/billing/invoices')
      .set('Authorization', `Bearer ${ownerTokenA}`);
    expect(billingRead.status).toBe(200);
    expect(billingRead.body.invoices.length).toBeGreaterThanOrEqual(1);

    // 4. Settlement Reconciliation (PAY 002)
    const recRes = await request(app.getHttpServer())
      .post('/v1/control/billing/reconcile')
      .set('Authorization', `Bearer ${billingApproverToken}`)
      .send({
        settlements: [
          { provider: 'sandbox', providerPaymentId: 'sbx_pay_001', amount: '79.00', currency: 'USD' },
          { provider: 'sandbox', providerPaymentId: 'sbx_missing_999', amount: '10.00', currency: 'USD' },
        ],
      });
    expect(recRes.status).toBe(201);
    expect(recRes.body.matched).toContain('sbx_pay_001');
    expect(recRes.body.missingInLedger).toContain('sbx_missing_999');
    expect(recRes.body.balanced).toBe(false);
  });
});
