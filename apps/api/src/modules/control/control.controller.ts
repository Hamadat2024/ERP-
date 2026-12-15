import { Body, Controller, Get, Headers, Inject, Param, Post } from '@nestjs/common';
import { SubscriptionStatus } from '@erp-plus/shared';
import { PolicyService } from '../policy/policy.service';
import { ControlService } from './control.service';

@Controller('v1/control')
export class ControlController {
  constructor(
    @Inject(PolicyService) private readonly policy: PolicyService,
    @Inject(ControlService) private readonly control: ControlService,
  ) {}

  @Get('overview')
  async overview(@Headers('authorization') authHeader?: string) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.overview');
    return this.control.getOverview(actor);
  }

  @Get('catalogue')
  async catalogue(@Headers('authorization') authHeader?: string) {
    await this.policy.authenticateProvider(authHeader, 'control.overview');
    return this.control.getCatalogue();
  }

  @Post('tenants')
  async createTenant(
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      code: string;
      name: string;
      countryCode: string;
      billingCurrency: string;
      termsVersion: string;
      planCode: string;
      ownerEmail: string;
      ownerName: string;
      ownerPassword?: string;
      onboardingKey: string;
    },
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.tenants.manage');
    return this.control.createTenant(actor, body);
  }

  @Post('subscriptions/:id/preview')
  async previewSubscription(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') contractId: string,
    @Body() body: { disableModules?: string[]; enableModules?: string[]; targetPlanCode?: string },
  ) {
    await this.policy.authenticateProvider(authHeader, 'control.subscriptions.manage');
    return this.control.previewSubscriptionChange(contractId, body);
  }

  @Post('subscriptions/:id/changes')
  async changeSubscription(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') contractId: string,
    @Body()
    body: {
      expectedRevision: number;
      disableModules?: string[];
      enableModules?: string[];
      newStatus?: SubscriptionStatus;
      reason: string;
    },
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.subscriptions.manage');
    return this.control.applySubscriptionChange(actor, contractId, body);
  }

  @Post('support-grants')
  async createSupportGrant(
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      tenantId: string;
      providerUserId: string;
      reason: string;
      permissionScope: string[];
      ttlMinutes?: number;
      readOnly?: boolean;
    },
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.support.manage');
    return this.control.createSupportGrant(actor, body);
  }

  @Post('support-grants/:id/revoke')
  async revokeSupportGrant(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') grantId: string,
  ) {
    const actor = await this.policy.authenticateProvider(authHeader, 'control.support.manage');
    return this.control.revokeSupportGrant(actor, grantId);
  }

  @Get('audit')
  async audit(@Headers('authorization') authHeader?: string) {
    await this.policy.authenticateProvider(authHeader, 'control.audit.read');
    return this.control.getAuditLog();
  }
}
