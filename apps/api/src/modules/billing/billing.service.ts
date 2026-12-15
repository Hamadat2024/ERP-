import { Inject, Injectable, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import { SubscriptionStatus } from '@erp-plus/shared';
import { DatabaseService } from '../../db/database.service';
import { DomainException } from '../../common/errors';
import { PolicyService, ProviderActorContext, TenantActorContext } from '../policy/policy.service';
import { SandboxPaymentAdapter } from './payment-adapter';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCALE = 1_000_000n;

/**
 * Exact fixed-point decimal conversion (NUMERIC(20,6)) using BigInt micro-units.
 * Never uses IEEE 754 floating-point arithmetic for monetary calculations (TECH FIN 001).
 */
export function parseDecimalToMicros(input: string | number): bigint {
  const str = String(input).trim();
  if (!/^-?\d+(\.\d{1,6})?$/.test(str)) {
    throw new DomainException('VALIDATION_ERROR', `Invalid decimal monetary amount: ${str}`, HttpStatus.BAD_REQUEST);
  }
  const neg = str.startsWith('-');
  const unsigned = neg ? str.slice(1) : str;
  const [whole, frac = ''] = unsigned.split('.');
  const paddedFrac = (frac + '000000').slice(0, 6);
  const value = BigInt(whole) * SCALE + BigInt(paddedFrac);
  return neg ? -value : value;
}

export function formatMicrosToDecimal(micros: bigint): string {
  const neg = micros < 0n;
  const abs = neg ? -micros : micros;
  const whole = abs / SCALE;
  const frac = (abs % SCALE).toString().padStart(6, '0');
  return `${neg ? '-' : ''}${whole.toString()}.${frac}`;
}

@Injectable()
export class BillingService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(PolicyService) private readonly policy: PolicyService,
    @Inject(SandboxPaymentAdapter) private readonly paymentAdapter: SandboxPaymentAdapter,
  ) {}

  async createInvoice(
    actor: ProviderActorContext,
    input: {
      tenantId: string;
      contractId: string;
      currency: string;
      dueDate?: string;
      taxAmount?: string;
      discountAmount?: string;
      lines: Array<{ description: string; quantity: string; unitPrice: string }>;
    },
  ) {
    if (!UUID_REGEX.test(input.tenantId) || !UUID_REGEX.test(input.contractId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid tenantId or contractId', HttpStatus.BAD_REQUEST);
    }
    if (!Array.isArray(input.lines) || input.lines.length === 0) {
      throw new DomainException('VALIDATION_ERROR', 'Invoice requires at least one line item', HttpStatus.BAD_REQUEST);
    }

    let subtotalMicros = 0n;
    const computedLines = input.lines.map((line) => {
      const qtyMicros = parseDecimalToMicros(line.quantity);
      const unitMicros = parseDecimalToMicros(line.unitPrice);
      if (qtyMicros <= 0n || unitMicros < 0n) {
        throw new DomainException('VALIDATION_ERROR', 'Line quantity must be > 0 and unitPrice >= 0', HttpStatus.BAD_REQUEST);
      }
      const lineTotalMicros = (qtyMicros * unitMicros) / SCALE;
      subtotalMicros += lineTotalMicros;
      return {
        id: crypto.randomUUID(),
        description: line.description,
        quantity: formatMicrosToDecimal(qtyMicros),
        unitPrice: formatMicrosToDecimal(unitMicros),
        lineTotal: formatMicrosToDecimal(lineTotalMicros),
      };
    });

    const taxMicros = parseDecimalToMicros(input.taxAmount || '0');
    const discountMicros = parseDecimalToMicros(input.discountAmount || '0');
    const totalMicros = subtotalMicros + taxMicros - discountMicros;
    if (totalMicros < 0n) {
      throw new DomainException('VALIDATION_ERROR', 'Invoice total cannot be negative', HttpStatus.BAD_REQUEST);
    }

    const invoiceId = crypto.randomUUID();
    const invoiceNumber = `INV-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const dueDate = input.dueDate || new Date(Date.now() + 14 * 86400 * 1000).toISOString();

    await this.db.withControlTx(async (c) => {
      await c.query(
        `INSERT INTO control.billing_invoices
         (id, tenant_id, contract_id, invoice_number, currency, subtotal_amount, tax_amount, discount_amount, total_amount, paid_amount, balance_due, status, due_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $9, 'open', $10)`,
        [
          invoiceId,
          input.tenantId,
          input.contractId,
          invoiceNumber,
          input.currency || 'USD',
          formatMicrosToDecimal(subtotalMicros),
          formatMicrosToDecimal(taxMicros),
          formatMicrosToDecimal(discountMicros),
          formatMicrosToDecimal(totalMicros),
          dueDate,
        ],
      );

      for (const l of computedLines) {
        await c.query(
          `INSERT INTO control.billing_invoice_lines (id, invoice_id, description, quantity, unit_price, line_total)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [l.id, invoiceId, l.description, l.quantity, l.unitPrice, l.lineTotal],
        );
      }
    });

    await this.policy.recordControlAudit({
      tenantId: input.tenantId,
      actualActorId: actor.userId,
      action: 'billing.invoice.created',
      resourceType: 'billing_invoice',
      resourceId: invoiceId,
      summary: { invoiceNumber, total: formatMicrosToDecimal(totalMicros), currency: input.currency || 'USD' },
      correlationId: actor.correlationId,
    });

    return {
      id: invoiceId,
      invoiceNumber,
      currency: input.currency || 'USD',
      totalAmount: formatMicrosToDecimal(totalMicros),
      balanceDue: formatMicrosToDecimal(totalMicros),
      status: 'open',
      dueDate,
      lines: computedLines,
    };
  }

  /**
   * Provider billing console summary with aging buckets, receipts, refunds, and disputes (PAY 004).
   */
  async getBillingOverview() {
    return this.db.withControlTx(async (c) => {
      const invoices = await c.query<{
        id: string;
        tenant_id: string;
        contract_id: string;
        invoice_number: string;
        currency: string;
        total_amount: string;
        paid_amount: string;
        balance_due: string;
        status: string;
        due_date: string;
        retry_count: number;
      }>('SELECT id, tenant_id, contract_id, invoice_number, currency, total_amount, paid_amount, balance_due, status, due_date, retry_count FROM control.billing_invoices ORDER BY created_at DESC LIMIT 50');

      const nowMs = Date.now();
      const aging = { current: 0n, days_1_30: 0n, days_31_60: 0n, days_61_90: 0n, days_90_plus: 0n };
      for (const inv of invoices.rows) {
        if (inv.status === 'paid' || inv.status === 'void') continue;
        const bal = parseDecimalToMicros(inv.balance_due);
        const daysPastDue = Math.floor((nowMs - new Date(inv.due_date).getTime()) / 86400_000);
        if (daysPastDue <= 0) aging.current += bal;
        else if (daysPastDue <= 30) aging.days_1_30 += bal;
        else if (daysPastDue <= 60) aging.days_31_60 += bal;
        else if (daysPastDue <= 90) aging.days_61_90 += bal;
        else aging.days_90_plus += bal;
      }

      const receipts = await c.query(
        'SELECT id, tenant_id, provider, provider_payment_id, payment_method, currency, amount, allocated_amount, refunded_amount, status, evidence_ref, received_at FROM control.receipts ORDER BY created_at DESC LIMIT 50',
      );
      const refunds = await c.query(
        'SELECT id, tenant_id, receipt_id, currency, amount, reason, status, requested_by, approved_by, provider_refund_id, created_at FROM control.refunds ORDER BY created_at DESC LIMIT 50',
      );
      const disputes = await c.query(
        'SELECT id, tenant_id, receipt_id, provider_dispute_id, currency, amount, status, reason, opened_at FROM control.disputes ORDER BY opened_at DESC LIMIT 20',
      );

      return {
        adapterMode: this.paymentAdapter.isSandbox ? 'sandbox' : 'live',
        agingBuckets: {
          current: formatMicrosToDecimal(aging.current),
          days_1_30: formatMicrosToDecimal(aging.days_1_30),
          days_31_60: formatMicrosToDecimal(aging.days_31_60),
          days_61_90: formatMicrosToDecimal(aging.days_61_90),
          days_90_plus: formatMicrosToDecimal(aging.days_90_plus),
        },
        invoices: invoices.rows,
        receipts: receipts.rows,
        refunds: refunds.rows,
        disputes: disputes.rows,
      };
    });
  }

  /**
   * Manual bank transfer submission (PAY 001): requires evidence & separate approval before activating service.
   */
  async submitManualBankTransfer(
    actor: ProviderActorContext,
    input: {
      tenantId: string;
      amount: string;
      currency: string;
      evidenceRef: string;
    },
  ) {
    if (!UUID_REGEX.test(input.tenantId) || !input.evidenceRef?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'tenantId and evidenceRef are required', HttpStatus.BAD_REQUEST);
    }
    const amtMicros = parseDecimalToMicros(input.amount);
    if (amtMicros <= 0n) {
      throw new DomainException('VALIDATION_ERROR', 'Receipt amount must be positive', HttpStatus.BAD_REQUEST);
    }

    const receiptId = crypto.randomUUID();
    await this.db.withControlTx(async (c) => {
      await c.query(
        `INSERT INTO control.receipts (id, tenant_id, provider, payment_method, currency, amount, status, evidence_ref, prepared_by)
         VALUES ($1, $2, 'manual_bank', 'bank_transfer', $3, $4, 'pending_approval', $5, $6)`,
        [receiptId, input.tenantId, input.currency || 'USD', formatMicrosToDecimal(amtMicros), input.evidenceRef.trim(), actor.userId],
      );
    });

    await this.policy.recordControlAudit({
      tenantId: input.tenantId,
      actualActorId: actor.userId,
      action: 'billing.bank_transfer.submitted',
      resourceType: 'receipt',
      resourceId: receiptId,
      summary: { amount: formatMicrosToDecimal(amtMicros), evidenceRef: input.evidenceRef },
      correlationId: actor.correlationId,
    });

    return { id: receiptId, status: 'pending_approval', amount: formatMicrosToDecimal(amtMicros) };
  }

  /**
   * Separate approval of manual bank transfer (PAY 001 / SUB 003) -> allocates to invoice & activates tenant atomically.
   */
  async approveManualBankTransfer(actor: ProviderActorContext, receiptId: string, invoiceId: string) {
    if (!UUID_REGEX.test(receiptId) || !UUID_REGEX.test(invoiceId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid receiptId or invoiceId', HttpStatus.BAD_REQUEST);
    }

    const result = await this.db.withControlTx(async (c) => {
      const rRes = await c.query<{
        id: string;
        tenant_id: string;
        amount: string;
        currency: string;
        status: string;
        prepared_by: string | null;
      }>('SELECT id, tenant_id, amount, currency, status, prepared_by FROM control.receipts WHERE id = $1 FOR UPDATE', [receiptId]);
      if (rRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Receipt not found', HttpStatus.NOT_FOUND);
      }
      const receipt = rRes.rows[0];
      if (receipt.status !== 'pending_approval') {
        throw new DomainException('REVISION_CONFLICT', `Receipt is already in status ${receipt.status}`, HttpStatus.CONFLICT);
      }
      if (receipt.prepared_by === actor.userId) {
        throw new DomainException('APPROVAL_REQUIRED', 'Separation of duties: preparer cannot approve own manual bank transfer', HttpStatus.FORBIDDEN);
      }

      const invRes = await c.query<{
        id: string;
        tenant_id: string;
        contract_id: string;
        balance_due: string;
        paid_amount: string;
        currency: string;
      }>('SELECT id, tenant_id, contract_id, balance_due, paid_amount, currency FROM control.billing_invoices WHERE id = $1 FOR UPDATE', [invoiceId]);
      if (invRes.rows.length === 0 || invRes.rows[0].tenant_id !== receipt.tenant_id) {
        throw new DomainException('NOT_FOUND', 'Invoice not found for receipt tenant', HttpStatus.NOT_FOUND);
      }
      const inv = invRes.rows[0];
      if (receipt.currency !== inv.currency) {
        throw new DomainException(
          'VALIDATION_ERROR',
          `Receipt currency (${receipt.currency}) does not match invoice currency (${inv.currency})`,
          HttpStatus.BAD_REQUEST,
        );
      }

      const recMicros = parseDecimalToMicros(receipt.amount);
      const balMicros = parseDecimalToMicros(inv.balance_due);
      if (balMicros <= 0n) {
        throw new DomainException('REVISION_CONFLICT', 'Invoice is already fully paid', HttpStatus.CONFLICT);
      }
      const allocMicros = recMicros <= balMicros ? recMicros : balMicros;
      const newPaidMicros = parseDecimalToMicros(inv.paid_amount) + allocMicros;
      const newBalMicros = balMicros - allocMicros;
      const newInvStatus = newBalMicros === 0n ? 'paid' : 'partially_paid';

      await c.query(
        `UPDATE control.receipts SET status = 'verified', approved_by = $1, allocated_amount = $2 WHERE id = $3`,
        [actor.userId, formatMicrosToDecimal(allocMicros), receiptId],
      );
      await c.query(
        `INSERT INTO control.receipt_allocations (id, receipt_id, invoice_id, amount) VALUES ($1, $2, $3, $4)`,
        [crypto.randomUUID(), receiptId, invoiceId, formatMicrosToDecimal(allocMicros)],
      );
      await c.query(
        `UPDATE control.billing_invoices SET paid_amount = $1, balance_due = $2, status = $3, updated_at = NOW() WHERE id = $4`,
        [formatMicrosToDecimal(newPaidMicros), formatMicrosToDecimal(newBalMicros), newInvStatus, invoiceId],
      );

      let activated = false;
      if (newInvStatus === 'paid') {
        await this.activateContractInTx(c, inv.tenant_id, inv.contract_id, 'Manual bank transfer approved', actor.userId, actor.correlationId);
        activated = true;
      }

      await c.query(
        `INSERT INTO control.outbox_events (id, event_type, tenant_id, aggregate_id, correlation_id, payload)
         VALUES ($1, 'invoice.paid.v1', $2, $3, $4, $5::jsonb)`,
        [crypto.randomUUID(), inv.tenant_id, invoiceId, actor.correlationId, JSON.stringify({ invoiceId, receiptId, allocated: formatMicrosToDecimal(allocMicros) })],
      );

      return { tenantId: inv.tenant_id, receiptId, invoiceId, newInvStatus, balanceDue: formatMicrosToDecimal(newBalMicros), activated };
    });

    this.policy.invalidateTenantCache(result.tenantId);
    return result;
  }

  /**
   * Refund request by billing_operator (PAY 003 / AT09). Separate approval required before submission.
   */
  async requestRefund(
    actor: ProviderActorContext,
    input: {
      receiptId: string;
      amount: string;
      reason: string;
      idempotencyKey: string;
    },
  ) {
    if (!UUID_REGEX.test(input.receiptId) || !input.reason?.trim() || !input.idempotencyKey?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'receiptId, reason, and idempotencyKey are required', HttpStatus.BAD_REQUEST);
    }
    const reqMicros = parseDecimalToMicros(input.amount);
    if (reqMicros <= 0n) {
      throw new DomainException('VALIDATION_ERROR', 'Refund amount must be positive', HttpStatus.BAD_REQUEST);
    }

    return this.db.withControlTx(async (c) => {
      const existing = await c.query<{ id: string; status: string; amount: string }>(
        'SELECT id, status, amount FROM control.refunds WHERE idempotency_key = $1',
        [input.idempotencyKey],
      );
      if (existing.rows.length > 0) {
        return { created: false, refund: existing.rows[0] };
      }

      const rRes = await c.query<{ id: string; tenant_id: string; currency: string; amount: string; refunded_amount: string; status: string }>(
        'SELECT id, tenant_id, currency, amount, refunded_amount, status FROM control.receipts WHERE id = $1 FOR UPDATE',
        [input.receiptId],
      );
      if (rRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Receipt not found', HttpStatus.NOT_FOUND);
      }
      const receipt = rRes.rows[0];
      if (receipt.status !== 'verified') {
        throw new DomainException('VALIDATION_ERROR', 'Only verified receipts can be refunded', HttpStatus.BAD_REQUEST);
      }

      const pendingSumRes = await c.query<{ total: string }>(
        `SELECT COALESCE(SUM(amount), 0)::text AS total FROM control.refunds
         WHERE receipt_id = $1 AND status IN ('requested', 'approved', 'submitted', 'succeeded')`,
        [input.receiptId],
      );
      const alreadyCommitted = parseDecimalToMicros(pendingSumRes.rows[0].total);
      const receiptTotal = parseDecimalToMicros(receipt.amount);
      if (alreadyCommitted + reqMicros > receiptTotal) {
        throw new DomainException(
          'VALIDATION_ERROR',
          'Cumulative refund amount exceeds original receipt amount',
          HttpStatus.CONFLICT,
          { receiptAmount: receipt.amount, alreadyCommitted: formatMicrosToDecimal(alreadyCommitted) },
        );
      }

      const refundId = crypto.randomUUID();
      await c.query(
        `INSERT INTO control.refunds (id, tenant_id, receipt_id, idempotency_key, currency, amount, reason, status, requested_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'requested', $8)`,
        [refundId, receipt.tenant_id, receipt.id, input.idempotencyKey, receipt.currency, formatMicrosToDecimal(reqMicros), input.reason.trim(), actor.userId],
      );

      return {
        created: true,
        refund: { id: refundId, status: 'requested', amount: formatMicrosToDecimal(reqMicros), currency: receipt.currency },
      };
    });
  }

  /**
   * Separate approval & submission of refund (PAY 003 / AT09).
   */
  async approveRefund(actor: ProviderActorContext, refundId: string) {
    if (!UUID_REGEX.test(refundId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid refundId', HttpStatus.BAD_REQUEST);
    }

    return this.db.withControlTx(async (c) => {
      const refRes = await c.query<{
        id: string;
        tenant_id: string;
        receipt_id: string;
        idempotency_key: string;
        currency: string;
        amount: string;
        status: string;
        requested_by: string;
      }>('SELECT id, tenant_id, receipt_id, idempotency_key, currency, amount, status, requested_by FROM control.refunds WHERE id = $1 FOR UPDATE', [refundId]);
      if (refRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Refund request not found', HttpStatus.NOT_FOUND);
      }
      const ref = refRes.rows[0];
      if (ref.status !== 'requested') {
        throw new DomainException('REVISION_CONFLICT', `Refund is already in status ${ref.status}`, HttpStatus.CONFLICT);
      }
      if (ref.requested_by === actor.userId) {
        throw new DomainException('APPROVAL_REQUIRED', 'Separation of duties: billing operator cannot approve own refund request', HttpStatus.FORBIDDEN);
      }

      const recRes = await c.query<{ id: string; provider_payment_id: string | null; amount: string; refunded_amount: string }>(
        'SELECT id, provider_payment_id, amount, refunded_amount FROM control.receipts WHERE id = $1 FOR UPDATE',
        [ref.receipt_id],
      );
      const rec = recRes.rows[0];
      const refMicros = parseDecimalToMicros(ref.amount);
      const curRefundedMicros = parseDecimalToMicros(rec.refunded_amount);
      const recTotalMicros = parseDecimalToMicros(rec.amount);

      if (curRefundedMicros + refMicros > recTotalMicros) {
        throw new DomainException('VALIDATION_ERROR', 'Cumulative refunded amount exceeds receipt total', HttpStatus.CONFLICT);
      }

      const submission = await this.paymentAdapter.submitRefund({
        providerPaymentId: rec.provider_payment_id || rec.id,
        amountMicros: refMicros,
        currency: ref.currency,
        idempotencyKey: ref.idempotency_key,
      });

      const nextRefundedMicros = submission.status === 'succeeded' ? curRefundedMicros + refMicros : curRefundedMicros;
      await c.query(
        `UPDATE control.refunds
         SET status = $1, approved_by = $2, provider_refund_id = $3, failure_reason = $4, updated_at = NOW()
         WHERE id = $5`,
        [submission.status, actor.userId, submission.providerRefundId, submission.failureReason || null, ref.id],
      );
      if (submission.status === 'succeeded') {
        await c.query('UPDATE control.receipts SET refunded_amount = $1 WHERE id = $2', [
          formatMicrosToDecimal(nextRefundedMicros),
          rec.id,
        ]);
        await c.query(
          `INSERT INTO control.outbox_events (id, event_type, tenant_id, aggregate_id, correlation_id, payload)
           VALUES ($1, 'refund.succeeded.v1', $2, $3, $4, $5::jsonb)`,
          [crypto.randomUUID(), ref.tenant_id, ref.id, actor.correlationId, JSON.stringify({ refundId: ref.id, receiptId: rec.id, amount: ref.amount })],
        );
      }

      return {
        id: ref.id,
        status: submission.status,
        providerRefundId: submission.providerRefundId,
        cumulativeRefunded: formatMicrosToDecimal(nextRefundedMicros),
      };
    });
  }

  /**
   * Verified Webhook Inbox (PAY 002 / TECH PAY 001 / AT03 / AT09).
   * - Verifies HMAC-SHA256 over raw request bytes
   * - Deduplicates durably via control.inbox_events
   * - Rejects/ignores stale out-of-order cancellation/failure events after paid recovery
   * - Commits receipt, allocation, activation, and outbox atomically
   */
  async processWebhook(provider: string, rawBody: Buffer, signatureHeader?: string) {
    if (provider !== this.paymentAdapter.providerKey) {
      throw new DomainException('NOT_FOUND', `Unsupported payment provider: ${provider}`, HttpStatus.NOT_FOUND);
    }
    if (!this.paymentAdapter.verifyWebhookSignature(rawBody, signatureHeader)) {
      throw new DomainException('UNAUTHENTICATED', 'Invalid webhook signature', HttpStatus.UNAUTHORIZED);
    }

    let event: {
      eventId: string;
      eventType: 'payment.succeeded' | 'payment.failed' | 'subscription.canceled' | 'refund.succeeded';
      occurredAt: string;
      data: Record<string, string>;
    };
    try {
      event = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new DomainException('VALIDATION_ERROR', 'Malformed webhook JSON payload', HttpStatus.BAD_REQUEST);
    }

    if (!event.eventId || !event.eventType || !event.occurredAt || !event.data) {
      throw new DomainException('VALIDATION_ERROR', 'Incomplete webhook event envelope', HttpStatus.BAD_REQUEST);
    }
    const parsedEventTimeMs = new Date(event.occurredAt).getTime();
    if (Number.isNaN(parsedEventTimeMs)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid webhook occurredAt timestamp', HttpStatus.BAD_REQUEST);
    }

    const correlationId = crypto.randomUUID();
    let invalidatedTenantId: string | null = null;

    const outcome = await this.db.withControlTx(async (c) => {
      // 1. Durable inbox deduplication (AT03 / AT09)
      const inboxInsert = await c.query<{ id: string }>(
        `INSERT INTO control.inbox_events (id, provider, provider_event_id, event_type, event_occurred_at, payload, status)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'received')
         ON CONFLICT (provider, provider_event_id) DO NOTHING
         RETURNING id`,
        [crypto.randomUUID(), provider, event.eventId, event.eventType, event.occurredAt, JSON.stringify(event)],
      );

      if (inboxInsert.rows.length === 0) {
        return { status: 'duplicate_ignored', eventId: event.eventId };
      }
      const inboxId = inboxInsert.rows[0].id;
      const eventTimeMs = new Date(event.occurredAt).getTime();

      if (event.eventType === 'payment.succeeded') {
        const { invoiceId, providerPaymentId, amount, currency } = event.data;
        if (!invoiceId || !UUID_REGEX.test(invoiceId) || !providerPaymentId) {
          throw new DomainException('VALIDATION_ERROR', 'Invalid invoiceId or missing providerPaymentId in webhook', HttpStatus.BAD_REQUEST);
        }
        const amtMicros = parseDecimalToMicros(amount);
        if (amtMicros <= 0n) {
          throw new DomainException('VALIDATION_ERROR', 'Webhook payment amount must be positive', HttpStatus.BAD_REQUEST);
        }
        const invRes = await c.query<{
          id: string;
          tenant_id: string;
          contract_id: string;
          balance_due: string;
          paid_amount: string;
          currency: string;
        }>('SELECT id, tenant_id, contract_id, balance_due, paid_amount, currency FROM control.billing_invoices WHERE id = $1 FOR UPDATE', [invoiceId]);
        if (invRes.rows.length === 0) {
          await c.query("UPDATE control.inbox_events SET status = 'failed', processing_note = 'Invoice not found', processed_at = NOW() WHERE id = $1", [inboxId]);
          throw new DomainException('NOT_FOUND', 'Invoice not found', HttpStatus.NOT_FOUND);
        }
        const inv = invRes.rows[0];
        if (currency && currency !== inv.currency) {
          throw new DomainException(
            'VALIDATION_ERROR',
            `Webhook currency (${currency}) does not match invoice currency (${inv.currency})`,
            HttpStatus.BAD_REQUEST,
          );
        }
        const balMicros = parseDecimalToMicros(inv.balance_due);
        const allocMicros = amtMicros <= balMicros ? amtMicros : balMicros;
        const newPaidMicros = parseDecimalToMicros(inv.paid_amount) + allocMicros;
        const newBalMicros = balMicros - allocMicros;
        const newInvStatus = newBalMicros === 0n ? 'paid' : 'partially_paid';

        // Upsert-safe receipt keyed by (provider, provider_payment_id)
        const existingRec = await c.query<{ id: string }>(
          'SELECT id FROM control.receipts WHERE provider = $1 AND provider_payment_id = $2',
          [provider, providerPaymentId],
        );
        let receiptId: string;
        if (existingRec.rows.length === 0) {
          receiptId = crypto.randomUUID();
          await c.query(
            `INSERT INTO control.receipts (id, tenant_id, provider, provider_payment_id, payment_method, currency, amount, allocated_amount, status)
             VALUES ($1, $2, $3, $4, 'card_sandbox', $5, $6, $7, 'verified')`,
            [receiptId, inv.tenant_id, provider, providerPaymentId, currency || inv.currency, formatMicrosToDecimal(amtMicros), formatMicrosToDecimal(allocMicros)],
          );
          if (allocMicros > 0n) {
            await c.query(
              'INSERT INTO control.receipt_allocations (id, receipt_id, invoice_id, amount) VALUES ($1, $2, $3, $4)',
              [crypto.randomUUID(), receiptId, inv.id, formatMicrosToDecimal(allocMicros)],
            );
            await c.query(
              'UPDATE control.billing_invoices SET paid_amount = $1, balance_due = $2, status = $3, updated_at = NOW() WHERE id = $4',
              [formatMicrosToDecimal(newPaidMicros), formatMicrosToDecimal(newBalMicros), newInvStatus, inv.id],
            );
          }
        } else {
          receiptId = existingRec.rows[0].id;
        }

        if (newInvStatus === 'paid') {
          await this.activateContractInTx(c, inv.tenant_id, inv.contract_id, `Verified ${provider} payment ${providerPaymentId}`, null, correlationId, event.occurredAt);
          invalidatedTenantId = inv.tenant_id;
        }

        await c.query(
          `INSERT INTO control.outbox_events (id, event_type, tenant_id, aggregate_id, correlation_id, payload)
           VALUES ($1, 'invoice.paid.v1', $2, $3, $4, $5::jsonb)`,
          [crypto.randomUUID(), inv.tenant_id, inv.id, correlationId, JSON.stringify({ invoiceId: inv.id, receiptId, providerPaymentId })],
        );

        await c.query("UPDATE control.inbox_events SET status = 'processed', processed_at = NOW() WHERE id = $1", [inboxId]);
        return { status: 'processed', eventId: event.eventId, receiptId, invoiceStatus: newInvStatus };
      }

      if (event.eventType === 'subscription.canceled' || event.eventType === 'payment.failed') {
        const { contractId } = event.data;
        if (!contractId || !UUID_REGEX.test(contractId)) {
          throw new DomainException('VALIDATION_ERROR', 'Invalid contractId in webhook', HttpStatus.BAD_REQUEST);
        }
        const ctRes = await c.query<{ id: string; tenant_id: string; status: SubscriptionStatus; last_event_occurred_at: string | null }>(
          'SELECT id, tenant_id, status, last_event_occurred_at FROM control.contracts WHERE id = $1 FOR UPDATE',
          [contractId],
        );
        if (ctRes.rows.length === 0) {
          throw new DomainException('NOT_FOUND', 'Contract not found', HttpStatus.NOT_FOUND);
        }
        const ct = ctRes.rows[0];
        const lastMs = ct.last_event_occurred_at ? new Date(ct.last_event_occurred_at).getTime() : 0;

        // Out-of-order protection (AT03): stale event NEVER overrides newer authoritative paid state
        if (eventTimeMs < lastMs) {
          await c.query(
            "UPDATE control.inbox_events SET status = 'ignored_stale', processing_note = 'Out-of-order event older than latest authoritative state', processed_at = NOW() WHERE id = $1",
            [inboxId],
          );
          return { status: 'ignored_stale', eventId: event.eventId, preservedState: ct.status };
        }

        const nextState: SubscriptionStatus = event.eventType === 'subscription.canceled' ? 'canceled' : 'past_due';
        await c.query('UPDATE control.contracts SET status = $1, last_event_occurred_at = $2, updated_at = NOW() WHERE id = $3', [
          nextState,
          event.occurredAt,
          ct.id,
        ]);
        await c.query('UPDATE control.tenants SET status = $1, updated_at = NOW() WHERE id = $2', [nextState, ct.tenant_id]);
        await c.query(
          `INSERT INTO control.subscription_states (id, tenant_id, contract_id, previous_state, new_state, reason)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [crypto.randomUUID(), ct.tenant_id, ct.id, ct.status, nextState, `Webhook ${event.eventType}`],
        );
        await c.query("UPDATE control.inbox_events SET status = 'processed', processed_at = NOW() WHERE id = $1", [inboxId]);
        invalidatedTenantId = ct.tenant_id;
        return { status: 'processed', eventId: event.eventId, newState: nextState };
      }

      if (event.eventType === 'refund.succeeded') {
        // Idempotent callback reconciliation (AT09): never double-count already succeeded refund
        const { providerRefundId } = event.data;
        const refRes = await c.query<{ id: string; status: string }>(
          'SELECT id, status FROM control.refunds WHERE provider_refund_id = $1 FOR UPDATE',
          [providerRefundId],
        );
        if (refRes.rows.length > 0 && refRes.rows[0].status === 'succeeded') {
          await c.query("UPDATE control.inbox_events SET status = 'processed', processing_note = 'Already reconciled', processed_at = NOW() WHERE id = $1", [inboxId]);
          return { status: 'processed', eventId: event.eventId, note: 'Refund already reconciled' };
        }
        await c.query("UPDATE control.inbox_events SET status = 'processed', processed_at = NOW() WHERE id = $1", [inboxId]);
        return { status: 'processed', eventId: event.eventId };
      }

      await c.query("UPDATE control.inbox_events SET status = 'processed', processed_at = NOW() WHERE id = $1", [inboxId]);
      return { status: 'processed', eventId: event.eventId };
    });

    if (invalidatedTenantId) {
      this.policy.invalidateTenantCache(invalidatedTenantId);
    }

    return outcome;
  }

  /**
   * Dunning & Lifecycle Scheduler (SUB 004 / SUB 005 / AT08).
   */
  async runDunning(actor: ProviderActorContext, asOfIso?: string) {
    const asOf = asOfIso ? new Date(asOfIso) : new Date();
    const transitions: Array<{ tenantId: string; from: string; to: string; reason: string }> = [];

    await this.db.withControlTx(async (c) => {
      const contracts = await c.query<{
        id: string;
        tenant_id: string;
        status: SubscriptionStatus;
        trial_ends_at: string | null;
        grace_ends_at: string | null;
        current_period_end: string;
        cancel_at_period_end: boolean;
        grace_days: number;
      }>(
        `SELECT ct.id, ct.tenant_id, ct.status, ct.trial_ends_at, ct.grace_ends_at, ct.current_period_end, ct.cancel_at_period_end, pv.grace_days
         FROM control.contracts ct
         JOIN control.plan_versions pv ON pv.id = ct.plan_version_id`,
      );

      for (const ct of contracts.rows) {
        let nextStatus: SubscriptionStatus | null = null;
        let reason = '';
        let newGraceEndsAt: string | null = ct.grace_ends_at;

        if (ct.status === 'trial' && ct.trial_ends_at && new Date(ct.trial_ends_at).getTime() <= asOf.getTime()) {
          nextStatus = 'pending_payment';
          reason = 'Trial period expired';
        } else if (ct.status === 'past_due') {
          nextStatus = 'grace';
          newGraceEndsAt = new Date(asOf.getTime() + ct.grace_days * 86400_000).toISOString();
          reason = `Entered ${ct.grace_days}-day configurable grace period`;
        } else if (ct.status === 'grace' && ct.grace_ends_at && new Date(ct.grace_ends_at).getTime() <= asOf.getTime()) {
          nextStatus = 'suspended';
          reason = 'Grace period expired without verified payment';
        } else if (ct.status === 'active' && ct.cancel_at_period_end && new Date(ct.current_period_end).getTime() <= asOf.getTime()) {
          nextStatus = 'canceled';
          reason = 'Scheduled cancellation at period end reached';
        }

        if (nextStatus) {
          await c.query(
            'UPDATE control.contracts SET status = $1, grace_ends_at = $2, updated_at = NOW() WHERE id = $3',
            [nextStatus, newGraceEndsAt, ct.id],
          );
          await c.query('UPDATE control.tenants SET status = $1, updated_at = NOW() WHERE id = $2', [nextStatus, ct.tenant_id]);
          await c.query(
            `INSERT INTO control.subscription_states (id, tenant_id, contract_id, previous_state, new_state, reason, actor_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [crypto.randomUUID(), ct.tenant_id, ct.id, ct.status, nextStatus, reason, actor.userId],
          );
          transitions.push({ tenantId: ct.tenant_id, from: ct.status, to: nextStatus, reason });
        }
      }
    });

    for (const t of transitions) {
      this.policy.invalidateTenantCache(t.tenantId);
    }

    return { asOf: asOf.toISOString(), transitions };
  }

  /**
   * Settlement Reconciliation (PAY 002): compares processor settlements against verified receipts.
   */
  async reconcileSettlements(
    actor: ProviderActorContext,
    settlements: Array<{ provider: string; providerPaymentId: string; amount: string; currency: string }>,
  ) {
    const result = await this.db.withControlTx(async (c) => {
      const matched: string[] = [];
      const missingInLedger: string[] = [];
      const amountMismatches: Array<{ providerPaymentId: string; settlementAmount: string; ledgerAmount: string }> = [];

      for (const s of settlements) {
        const res = await c.query<{ amount: string; status: string }>(
          'SELECT amount, status FROM control.receipts WHERE provider = $1 AND provider_payment_id = $2',
          [s.provider, s.providerPaymentId],
        );
        if (res.rows.length === 0) {
          missingInLedger.push(s.providerPaymentId);
        } else if (parseDecimalToMicros(res.rows[0].amount) !== parseDecimalToMicros(s.amount)) {
          amountMismatches.push({
            providerPaymentId: s.providerPaymentId,
            settlementAmount: s.amount,
            ledgerAmount: res.rows[0].amount,
          });
        } else {
          matched.push(s.providerPaymentId);
        }
      }

      return { matched, missingInLedger, amountMismatches, balanced: missingInLedger.length === 0 && amountMismatches.length === 0 };
    });

    await this.policy.recordControlAudit({
      actualActorId: actor.userId,
      action: 'billing.reconciliation.run',
      resourceType: 'settlement_batch',
      summary: {
        matchedCount: result.matched.length,
        missingCount: result.missingInLedger.length,
        mismatchCount: result.amountMismatches.length,
      },
      correlationId: actor.correlationId,
    });

    return result;
  }

  /**
   * Credit notes distinct from cash refunds (PAY 003) with dual approval.
   */
  async issueCreditNote(
    actor: ProviderActorContext,
    input: { tenantId: string; invoiceId: string; currency: string; amount: string; reason: string },
  ) {
    if (!UUID_REGEX.test(input.tenantId) || !UUID_REGEX.test(input.invoiceId) || !input.reason?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'tenantId, invoiceId, and reason are required', HttpStatus.BAD_REQUEST);
    }
    const amtMicros = parseDecimalToMicros(input.amount);
    if (amtMicros <= 0n) {
      throw new DomainException('VALIDATION_ERROR', 'Credit note amount must be positive', HttpStatus.BAD_REQUEST);
    }

    const creditId = crypto.randomUUID();
    await this.db.withControlTx(async (c) => {
      const inv = await c.query<{ tenant_id: string; currency: string; balance_due: string }>(
        'SELECT tenant_id, currency, balance_due FROM control.billing_invoices WHERE id = $1',
        [input.invoiceId],
      );
      if (inv.rows.length === 0 || inv.rows[0].tenant_id !== input.tenantId) {
        throw new DomainException('NOT_FOUND', 'Invoice not found for tenant', HttpStatus.NOT_FOUND);
      }
      if (inv.rows[0].currency !== (input.currency || 'USD')) {
        throw new DomainException('VALIDATION_ERROR', 'Credit note currency must match invoice currency', HttpStatus.BAD_REQUEST);
      }
      if (amtMicros > parseDecimalToMicros(inv.rows[0].balance_due)) {
        throw new DomainException('VALIDATION_ERROR', 'Credit note exceeds invoice balance due', HttpStatus.CONFLICT);
      }
      await c.query(
        `INSERT INTO control.credits (id, tenant_id, invoice_id, currency, amount, reason, status, prepared_by)
         VALUES ($1, $2, $3, $4, $5, $6, 'pending_approval', $7)`,
        [creditId, input.tenantId, input.invoiceId, input.currency || 'USD', formatMicrosToDecimal(amtMicros), input.reason.trim(), actor.userId],
      );
    });

    return { id: creditId, status: 'pending_approval', amount: formatMicrosToDecimal(amtMicros) };
  }

  async approveCreditNote(actor: ProviderActorContext, creditId: string) {
    if (!UUID_REGEX.test(creditId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid creditId', HttpStatus.BAD_REQUEST);
    }
    return this.db.withControlTx(async (c) => {
      const crRes = await c.query<{
        id: string;
        tenant_id: string;
        invoice_id: string;
        amount: string;
        status: string;
        prepared_by: string;
      }>('SELECT id, tenant_id, invoice_id, amount, status, prepared_by FROM control.credits WHERE id = $1 FOR UPDATE', [creditId]);
      if (crRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Credit note not found', HttpStatus.NOT_FOUND);
      }
      const cr = crRes.rows[0];
      if (cr.status !== 'pending_approval') {
        throw new DomainException('REVISION_CONFLICT', `Credit note already in status ${cr.status}`, HttpStatus.CONFLICT);
      }
      if (cr.prepared_by === actor.userId) {
        throw new DomainException('APPROVAL_REQUIRED', 'Separation of duties: preparer cannot approve own credit note', HttpStatus.FORBIDDEN);
      }
      const invRes = await c.query<{ balance_due: string; credit_applied_amount: string }>(
        'SELECT balance_due, credit_applied_amount FROM control.billing_invoices WHERE id = $1 FOR UPDATE',
        [cr.invoice_id],
      );
      const crMicros = parseDecimalToMicros(cr.amount);
      const balMicros = parseDecimalToMicros(invRes.rows[0].balance_due);
      if (crMicros > balMicros) {
        throw new DomainException('VALIDATION_ERROR', 'Credit note exceeds current invoice balance due', HttpStatus.CONFLICT);
      }
      const newBalMicros = balMicros - crMicros;
      const newCreditApplied = parseDecimalToMicros(invRes.rows[0].credit_applied_amount) + crMicros;
      const newStatus = newBalMicros === 0n ? 'paid' : 'partially_paid';

      await c.query("UPDATE control.credits SET status = 'applied', approved_by = $1 WHERE id = $2", [actor.userId, cr.id]);
      await c.query(
        'UPDATE control.billing_invoices SET credit_applied_amount = $1, balance_due = $2, status = $3, updated_at = NOW() WHERE id = $4',
        [formatMicrosToDecimal(newCreditApplied), formatMicrosToDecimal(newBalMicros), newStatus, cr.invoice_id],
      );

      return { id: cr.id, status: 'applied', invoiceBalanceDue: formatMicrosToDecimal(newBalMicros), invoiceStatus: newStatus };
    });
  }

  async scheduleCancelAtPeriodEnd(actor: ProviderActorContext, contractId: string, reason: string) {
    if (!UUID_REGEX.test(contractId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid contractId', HttpStatus.BAD_REQUEST);
    }
    return this.db.withControlTx(async (c) => {
      const res = await c.query<{ tenant_id: string; current_period_end: string }>(
        'UPDATE control.contracts SET cancel_at_period_end = TRUE, updated_at = NOW() WHERE id = $1 RETURNING tenant_id, current_period_end',
        [contractId],
      );
      if (res.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Contract not found', HttpStatus.NOT_FOUND);
      }
      return {
        contractId,
        cancelAtPeriodEnd: true,
        effectiveAt: res.rows[0].current_period_end,
        reason,
      };
    });
  }

  async getTenantBillingInvoices(actor: TenantActorContext) {
    return this.db.withControlTx(async (c) => {
      const res = await c.query(
        'SELECT id, invoice_number, currency, total_amount, paid_amount, balance_due, status, issue_date, due_date FROM control.billing_invoices WHERE tenant_id = $1 ORDER BY issue_date DESC',
        [actor.tenantId],
      );
      return { invoices: res.rows };
    });
  }

  private async activateContractInTx(
    c: { query: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> },
    tenantId: string,
    contractId: string,
    reason: string,
    actorId: string | null,
    correlationId: string,
    eventOccurredAt?: string,
  ) {
    const ctRes = await c.query<{ status: string }>(
      'SELECT status FROM control.contracts WHERE id = $1',
      [contractId],
    );
    const prev = ctRes.rows[0]?.status || null;
    await c.query(
      `UPDATE control.contracts
       SET status = 'active', grace_ends_at = NULL, last_event_occurred_at = GREATEST(COALESCE(last_event_occurred_at, '1970-01-01T00:00:00Z'), $1::timestamptz), updated_at = NOW()
       WHERE id = $2`,
      [eventOccurredAt || new Date().toISOString(), contractId],
    );
    await c.query("UPDATE control.tenants SET status = 'active', updated_at = NOW() WHERE id = $1", [tenantId]);
    await c.query(
      `INSERT INTO control.subscription_states (id, tenant_id, contract_id, previous_state, new_state, reason, actor_id)
       VALUES ($1, $2, $3, $4, 'active', $5, $6)`,
      [crypto.randomUUID(), tenantId, contractId, prev, reason, actorId],
    );
    await c.query(
      `INSERT INTO control.outbox_events (id, event_type, tenant_id, aggregate_id, correlation_id, payload)
       VALUES ($1, 'subscription.activated.v1', $2, $3, $4, $5::jsonb)`,
      [crypto.randomUUID(), tenantId, contractId, correlationId, JSON.stringify({ contractId, previousState: prev, newState: 'active' })],
    );
  }
}
