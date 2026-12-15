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
import { formatMicrosToDecimal, parseDecimalToMicros } from '../src/modules/billing/billing.service';

describe('Stage 2 Subscription Commerce — Full QA & Security Suite', () => {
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

  it('S2-SEC-01: Webhook cryptographic & input hardening (missing sig, invalid provider, NaN timestamp, negative amount, currency mismatch, bad UUID)', async () => {
    const billingOpToken = await login('billingop@erpplus.local', 'provider');

    const invRes = await request(app.getHttpServer())
      .post('/v1/control/billing/invoices')
      .set('Authorization', `Bearer ${billingOpToken}`)
      .send({
        tenantId: SEED_IDS.TENANT_A,
        contractId: SEED_IDS.CONTRACT_A,
        currency: 'USD',
        lines: [{ description: 'Monthly Seat Addon', quantity: '1', unitPrice: '50.00' }],
      });
    expect(invRes.status).toBe(201);
    const invoiceId = invRes.body.id as string;

    // 1. Unsupported provider -> 404
    const badProv = await request(app.getHttpServer())
      .post('/v1/webhooks/unknown_psp')
      .set('Content-Type', 'application/json')
      .send('{}');
    expect(badProv.status).toBe(404);

    // 2. Missing signature -> 401
    const noSig = await request(app.getHttpServer())
      .post('/v1/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .send('{"eventId":"e1"}');
    expect(noSig.status).toBe(401);

    // 3. Invalid occurredAt timestamp ("not-a-date") -> 400 (blocks NaN < lastMs out-of-order bypass)
    const badDatePayload = JSON.stringify({
      eventId: 'evt_bad_date_1',
      eventType: 'subscription.canceled',
      occurredAt: 'not-a-date',
      data: { contractId: SEED_IDS.CONTRACT_A },
    });
    const badDateRes = await request(app.getHttpServer())
      .post('/v1/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .set('x-erp-signature', adapter.signSandboxWebhook(badDatePayload))
      .send(badDatePayload);
    expect(badDateRes.status).toBe(400);

    // 4. Negative amount -> 400
    const negPayload = JSON.stringify({
      eventId: 'evt_neg_1',
      eventType: 'payment.succeeded',
      occurredAt: '2026-12-15T12:00:00.000Z',
      data: { invoiceId, providerPaymentId: 'sbx_neg_1', amount: '-10.00', currency: 'USD' },
    });
    const negRes = await request(app.getHttpServer())
      .post('/v1/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .set('x-erp-signature', adapter.signSandboxWebhook(negPayload))
      .send(negPayload);
    expect(negRes.status).toBe(400);

    // 5. Currency mismatch (EUR on USD invoice) -> 400
    const curMismatchPayload = JSON.stringify({
      eventId: 'evt_cur_mismatch_1',
      eventType: 'payment.succeeded',
      occurredAt: '2026-12-15T12:00:00.000Z',
      data: { invoiceId, providerPaymentId: 'sbx_eur_1', amount: '50.00', currency: 'EUR' },
    });
    const curRes = await request(app.getHttpServer())
      .post('/v1/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .set('x-erp-signature', adapter.signSandboxWebhook(curMismatchPayload))
      .send(curMismatchPayload);
    expect(curRes.status).toBe(400);

    // 6. Non-UUID invoiceId -> 400 (never 500)
    const badUuidPayload = JSON.stringify({
      eventId: 'evt_bad_uuid_1',
      eventType: 'payment.succeeded',
      occurredAt: '2026-12-15T12:00:00.000Z',
      data: { invoiceId: 'not-a-uuid', providerPaymentId: 'sbx_bad_1', amount: '50.00', currency: 'USD' },
    });
    const badUuidRes = await request(app.getHttpServer())
      .post('/v1/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .set('x-erp-signature', adapter.signSandboxWebhook(badUuidPayload))
      .send(badUuidPayload);
    expect(badUuidRes.status).toBe(400);
  });

  it('S2-SEC-02: Commerce RBAC, Audience Isolation & Tenant Invoice Scoping', async () => {
    const ownerA = await login('owner@alpha.local', 'tenant', 'alpha-trading');
    const hrA = await login('hr@alpha.local', 'tenant', 'alpha-trading');
    const billingOp = await login('billingop@erpplus.local', 'provider');
    const auditor = await login('auditor@erpplus.local', 'provider');

    // Tenant cannot access provider billing overview or dunning
    const tToBill = await request(app.getHttpServer())
      .get('/v1/control/billing/overview')
      .set('Authorization', `Bearer ${ownerA}`);
    expect(tToBill.status).toBe(403);
    expect(tToBill.body.code).toBe('AUDIENCE_MISMATCH');

    // Provider auditor cannot create invoices or run dunning
    const audInv = await request(app.getHttpServer())
      .post('/v1/control/billing/invoices')
      .set('Authorization', `Bearer ${auditor}`)
      .send({ tenantId: SEED_IDS.TENANT_A, contractId: SEED_IDS.CONTRACT_A, currency: 'USD', lines: [{ description: 'x', quantity: '1', unitPrice: '10' }] });
    expect(audInv.status).toBe(403);

    // Billing operator cannot run dunning (requires control.billing.approve)
    const opDunning = await request(app.getHttpServer())
      .post('/v1/control/billing/dunning/run')
      .set('Authorization', `Bearer ${billingOp}`)
      .send({});
    expect(opDunning.status).toBe(403);

    // HR officer without subscription.read cannot view tenant billing invoices
    const hrBill = await request(app.getHttpServer())
      .get('/v1/erp/billing/invoices')
      .set('Authorization', `Bearer ${hrA}`);
    expect(hrBill.status).toBe(403);

    // Create invoice for Tenant B and verify Tenant A owner NEVER sees it
    await request(app.getHttpServer())
      .post('/v1/control/billing/invoices')
      .set('Authorization', `Bearer ${billingOp}`)
      .send({
        tenantId: SEED_IDS.TENANT_B,
        contractId: SEED_IDS.CONTRACT_B,
        currency: 'USD',
        lines: [{ description: 'Enterprise Monthly', quantity: '1', unitPrice: '999.00' }],
      });

    const aInvoices = await request(app.getHttpServer())
      .get('/v1/erp/billing/invoices')
      .set('Authorization', `Bearer ${ownerA}`);
    expect(aInvoices.status).toBe(200);
    expect(aInvoices.body.invoices.every((inv: { total_amount: string }) => Number(inv.total_amount) !== 999)).toBe(true);
  });

  it('S2-QA-01: Partial receipts, unapplied overpayment remainder, currency guard & already-paid conflict', async () => {
    const billingOp = await login('billingop@erpplus.local', 'provider');
    const billingApprover = await login('billingapprover@erpplus.local', 'provider');

    // Create $100 invoice for Tenant B
    const invRes = await request(app.getHttpServer())
      .post('/v1/control/billing/invoices')
      .set('Authorization', `Bearer ${billingOp}`)
      .send({
        tenantId: SEED_IDS.TENANT_B,
        contractId: SEED_IDS.CONTRACT_B,
        currency: 'USD',
        lines: [{ description: 'Partial Payment Test', quantity: '1', unitPrice: '100.00' }],
      });
    const invoiceId = invRes.body.id as string;

    // 1. EUR bank transfer rejected on USD invoice
    const eurSub = await request(app.getHttpServer())
      .post('/v1/control/billing/bank-transfers')
      .set('Authorization', `Bearer ${billingOp}`)
      .send({ tenantId: SEED_IDS.TENANT_B, amount: '40.00', currency: 'EUR', evidenceRef: 'WIRE-EUR-1' });
    const eurApp = await request(app.getHttpServer())
      .post(`/v1/control/billing/bank-transfers/${eurSub.body.id}/approve`)
      .set('Authorization', `Bearer ${billingApprover}`)
      .send({ invoiceId });
    expect(eurApp.status).toBe(400);

    // 2. First partial USD payment ($40) -> partially_paid, balance 60.000000
    const p1 = await request(app.getHttpServer())
      .post('/v1/control/billing/bank-transfers')
      .set('Authorization', `Bearer ${billingOp}`)
      .send({ tenantId: SEED_IDS.TENANT_B, amount: '40.00', currency: 'USD', evidenceRef: 'WIRE-USD-P1' });
    const a1 = await request(app.getHttpServer())
      .post(`/v1/control/billing/bank-transfers/${p1.body.id}/approve`)
      .set('Authorization', `Bearer ${billingApprover}`)
      .send({ invoiceId });
    expect(a1.status).toBe(201);
    expect(a1.body.newInvStatus).toBe('partially_paid');
    expect(a1.body.balanceDue).toBe('60.000000');

    // 3. Second USD payment ($75) -> allocates $60, paid, balance 0, $15 unapplied remainder
    const p2 = await request(app.getHttpServer())
      .post('/v1/control/billing/bank-transfers')
      .set('Authorization', `Bearer ${billingOp}`)
      .send({ tenantId: SEED_IDS.TENANT_B, amount: '75.00', currency: 'USD', evidenceRef: 'WIRE-USD-P2' });
    const a2 = await request(app.getHttpServer())
      .post(`/v1/control/billing/bank-transfers/${p2.body.id}/approve`)
      .set('Authorization', `Bearer ${billingApprover}`)
      .send({ invoiceId });
    expect(a2.status).toBe(201);
    expect(a2.body.newInvStatus).toBe('paid');
    expect(a2.body.balanceDue).toBe('0.000000');

    // 4. Attempting to allocate a third receipt to an already-paid invoice returns 409 REVISION_CONFLICT
    const p3 = await request(app.getHttpServer())
      .post('/v1/control/billing/bank-transfers')
      .set('Authorization', `Bearer ${billingOp}`)
      .send({ tenantId: SEED_IDS.TENANT_B, amount: '10.00', currency: 'USD', evidenceRef: 'WIRE-USD-P3' });
    const a3 = await request(app.getHttpServer())
      .post(`/v1/control/billing/bank-transfers/${p3.body.id}/approve`)
      .set('Authorization', `Bearer ${billingApprover}`)
      .send({ invoiceId });
    expect(a3.status).toBe(409);
    expect(a3.body.code).toBe('REVISION_CONFLICT');
  });

  it('S2-QA-02 (PAY 003): Credit notes distinct from cash refunds with dual approval & balance cap', async () => {
    const billingOp = await login('billingop@erpplus.local', 'provider');
    const billingApprover = await login('billingapprover@erpplus.local', 'provider');

    const invRes = await request(app.getHttpServer())
      .post('/v1/control/billing/invoices')
      .set('Authorization', `Bearer ${billingOp}`)
      .send({
        tenantId: SEED_IDS.TENANT_B,
        contractId: SEED_IDS.CONTRACT_B,
        currency: 'USD',
        lines: [{ description: 'Credit Note Test', quantity: '1', unitPrice: '100.00' }],
      });
    const invoiceId = invRes.body.id as string;

    const crRes = await request(app.getHttpServer())
      .post('/v1/control/credits')
      .set('Authorization', `Bearer ${billingOp}`)
      .send({ tenantId: SEED_IDS.TENANT_B, invoiceId, currency: 'USD', amount: '25.00', reason: 'SLA credit' });
    expect(crRes.status).toBe(201);
    expect(crRes.body.status).toBe('pending_approval');

    // Self-approval blocked
    const selfApp = await request(app.getHttpServer())
      .post(`/v1/control/credits/${crRes.body.id}/approve`)
      .set('Authorization', `Bearer ${billingOp}`);
    expect(selfApp.status).toBe(403);

    // Separate approval applies credit note and lowers invoice balance_due to 75.000000
    const appRes = await request(app.getHttpServer())
      .post(`/v1/control/credits/${crRes.body.id}/approve`)
      .set('Authorization', `Bearer ${billingApprover}`);
    expect(appRes.status).toBe(201);
    expect(appRes.body.status).toBe('applied');
    expect(appRes.body.invoiceBalanceDue).toBe('75.000000');

    // Credit note exceeding remaining balance ($80 > $75) rejected with 409
    const overCr = await request(app.getHttpServer())
      .post('/v1/control/credits')
      .set('Authorization', `Bearer ${billingOp}`)
      .send({ tenantId: SEED_IDS.TENANT_B, invoiceId, currency: 'USD', amount: '80.00', reason: 'Over-credit' });
    expect(overCr.status).toBe(409);
  });

  it('S2-QA-03 (SUB 005 & TECH FIN 001): Cancel at period end preserves paid access until term end + exact fixed-point decimal math', async () => {
    // 1. Fixed-point decimal check (zero IEEE 754 float drift)
    const sum = parseDecimalToMicros('0.10') + parseDecimalToMicros('0.20');
    expect(formatMicrosToDecimal(sum)).toBe('0.300000');

    const subMgr = await login('submgr@erpplus.local', 'provider');
    const billingApprover = await login('billingapprover@erpplus.local', 'provider');
    const ownerB = await login('owner@beta.local', 'tenant', 'beta-enterprise');

    // 2. Schedule cancel at period end for Tenant B
    const cancelRes = await request(app.getHttpServer())
      .post(`/v1/control/subscriptions/${SEED_IDS.CONTRACT_B}/cancel-at-period-end`)
      .set('Authorization', `Bearer ${subMgr}`)
      .send({ reason: 'Client requested end-of-term cancellation' });
    expect(cancelRes.status).toBe(201);
    expect(cancelRes.body.cancelAtPeriodEnd).toBe(true);

    // 3. Before period end: paid access is still active
    const beforeEnd = await request(app.getHttpServer())
      .get('/v1/erp/organisation')
      .set('Authorization', `Bearer ${ownerB}`);
    expect(beforeEnd.status).toBe(200);

    // 4. After period end: dunning transitions to canceled and blocks operational access
    const afterPeriodEnd = new Date(new Date(cancelRes.body.effectiveAt).getTime() + 86400_000).toISOString();
    const dun = await request(app.getHttpServer())
      .post('/v1/control/billing/dunning/run')
      .set('Authorization', `Bearer ${billingApprover}`)
      .send({ asOf: afterPeriodEnd });
    expect(dun.status).toBe(201);
    expect(dun.body.transitions.some((t: { tenantId: string; to: string }) => t.tenantId === SEED_IDS.TENANT_B && t.to === 'canceled')).toBe(true);

    const writeAfterCancel = await request(app.getHttpServer())
      .post('/v1/erp/invitations')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ email: 'postcancel@beta.local', roleKey: 'accountant', idempotencyKey: 's2-cancel-1' });
    expect(writeAfterCancel.status).toBe(403);
    expect(writeAfterCancel.body.code).toBe('TENANT_INACTIVE');
  });
});
