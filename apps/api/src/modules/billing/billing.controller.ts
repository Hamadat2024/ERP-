import { Body, Controller, Get, Headers, Inject, Param, Post, Req } from '@nestjs/common';
import { PolicyService } from '../policy/policy.service';
import { BillingService } from './billing.service';

@Controller('v1')
export class BillingController {
  constructor(
    @Inject(PolicyService) private readonly policy: PolicyService,
    @Inject(BillingService) private readonly billing: BillingService,
  ) {}

  @Get('control/billing/overview')
  async billingOverview(@Headers('authorization') authHeader?: string) {
    await this.policy.authenticateProvider(authHeader, 'control.billing.read');
    return this.billing.getBillingOverview();
  }

  @Post('control/billing/invoices')
  async createInvoice(
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      tenantId: string;
      contractId: string;
      currency: string;
      dueDate?: string;
      taxAmount?: string;
      discountAmount?: string;
      lines: Array<{ description: string; quantity: string; unitPrice: string }>;
    },
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.billing.prepare');
    return this.billing.createInvoice(actor, body);
  }

  @Post('control/billing/bank-transfers')
  async submitBankTransfer(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { tenantId: string; amount: string; currency: string; evidenceRef: string },
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.billing.prepare');
    return this.billing.submitManualBankTransfer(actor, body);
  }

  @Post('control/billing/bank-transfers/:receiptId/approve')
  async approveBankTransfer(
    @Headers('authorization') authHeader: string | undefined,
    @Param('receiptId') receiptId: string,
    @Body() body: { invoiceId: string },
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.billing.approve');
    return this.billing.approveManualBankTransfer(actor, receiptId, body.invoiceId);
  }

  @Post('control/credits')
  async issueCreditNote(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { tenantId: string; invoiceId: string; currency: string; amount: string; reason: string },
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.billing.prepare');
    return this.billing.issueCreditNote(actor, body);
  }

  @Post('control/credits/:id/approve')
  async approveCreditNote(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') creditId: string,
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.billing.approve');
    return this.billing.approveCreditNote(actor, creditId);
  }

  @Post('control/refunds')
  async requestRefund(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { receiptId: string; amount: string; reason: string; idempotencyKey: string },
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.billing.prepare');
    return this.billing.requestRefund(actor, body);
  }

  @Post('control/refunds/:id/approve')
  async approveRefund(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') refundId: string,
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.billing.approve');
    return this.billing.approveRefund(actor, refundId);
  }

  @Post('control/subscriptions/:id/cancel-at-period-end')
  async cancelAtPeriodEnd(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') contractId: string,
    @Body() body: { reason: string },
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.subscriptions.manage');
    return this.billing.scheduleCancelAtPeriodEnd(actor, contractId, body.reason || 'Client requested cancellation');
  }

  @Post('control/billing/dunning/run')
  async runDunning(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { asOf?: string },
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.billing.approve');
    return this.billing.runDunning(actor, body?.asOf);
  }

  @Post('control/billing/reconcile')
  async reconcile(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { settlements: Array<{ provider: string; providerPaymentId: string; amount: string; currency: string }> },
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.billing.read');
    return this.billing.reconcileSettlements(actor, body.settlements || []);
  }

  /**
   * Verified Webhook Endpoint (POST /v1/webhooks/:provider) — verifies HMAC-SHA256 over raw request bytes.
   */
  @Post('webhooks/:provider')
  async receiveWebhook(
    @Param('provider') provider: string,
    @Headers('x-erp-signature') signature: string | undefined,
    @Req() req: { rawBody?: Buffer; body?: unknown },
  ) {
    const rawBuf = req.rawBody ? req.rawBody : Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
    return this.billing.processWebhook(provider, rawBuf, signature);
  }

  /**
   * Tenant Billing Invoices (explicitly allowed even when tenant is suspended under SUB 004).
   */
  @Get('erp/billing/invoices')
  async tenantInvoices(@Headers('authorization') authHeader?: string) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredPermission: 'subscription.read',
      allowWhenSuspended: true,
    });
    return this.billing.getTenantBillingInvoices(actor);
  }
}
