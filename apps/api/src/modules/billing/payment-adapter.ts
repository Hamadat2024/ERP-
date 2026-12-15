import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';

export interface RefundSubmissionResult {
  providerRefundId: string;
  status: 'succeeded' | 'failed';
  failureReason?: string;
}

export interface PaymentAdapter {
  readonly providerKey: string;
  readonly isSandbox: boolean;
  verifyWebhookSignature(rawBody: Buffer, signatureHeader?: string): boolean;
  signSandboxWebhook(rawBody: Buffer | string): string;
  submitRefund(params: {
    providerPaymentId: string;
    amountMicros: bigint;
    currency: string;
    idempotencyKey: string;
  }): Promise<RefundSubmissionResult>;
}

/**
 * Deterministic local sandbox payment adapter (Implementation Prompt Section 5).
 * Clearly labelled sandbox; never claims live PSP settlement.
 */
@Injectable()
export class SandboxPaymentAdapter implements PaymentAdapter {
  readonly providerKey = 'sandbox';
  readonly isSandbox = true;
  private readonly webhookSecret =
    process.env.PAYMENT_WEBHOOK_SECRET || 'erp-plus-sandbox-webhook-secret-v1';

  signSandboxWebhook(rawBody: Buffer | string): string {
    const buf = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;
    return crypto.createHmac('sha256', this.webhookSecret).update(buf).digest('hex');
  }

  verifyWebhookSignature(rawBody: Buffer, signatureHeader?: string): boolean {
    if (!signatureHeader || !rawBody || rawBody.length === 0) return false;
    const provided = signatureHeader.trim().toLowerCase();
    const expected = this.signSandboxWebhook(rawBody);
    if (provided.length !== expected.length) return false;
    return crypto.timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(expected, 'utf8'));
  }

  async submitRefund(params: {
    providerPaymentId: string;
    amountMicros: bigint;
    currency: string;
    idempotencyKey: string;
  }): Promise<RefundSubmissionResult> {
    const deterministicHash = crypto
      .createHash('sha256')
      .update(`${params.providerPaymentId}:${params.idempotencyKey}`)
      .digest('hex')
      .slice(0, 16);

    return {
      providerRefundId: `sbx_ref_${deterministicHash}`,
      status: 'succeeded',
    };
  }
}
