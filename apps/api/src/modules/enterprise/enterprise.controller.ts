import { Body, Controller, Headers, Inject, Param, Post } from '@nestjs/common';
import { PolicyService } from '../policy/policy.service';
import { EnterpriseService } from './enterprise.service';

@Controller('v1/erp')
export class EnterpriseController {
  constructor(
    @Inject(PolicyService) private readonly policy: PolicyService,
    @Inject(EnterpriseService) private readonly enterprise: EnterpriseService,
  ) {}

  @Post('group/eliminations')
  async createElimination(
    @Headers('authorization') authHeader: string | undefined,
    @Headers('x-tenant-id') explicitTenantHeader: string | undefined,
    @Body()
    body: {
      fromEntityId: string;
      toEntityId: string;
      eliminationType: 'ar_ap_balance' | 'revenue_expense';
      groupCurrency: string;
      amount: string;
      periodCode: string;
      description: string;
    },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M15',
      requiredFeature: 'm15.group',
      requiredPermission: 'group.consolidate',
      isWrite: true,
      explicitTenantHeader,
    });
    return this.enterprise.recordIntercompanyElimination(actor, body);
  }

  @Post('group/consolidate')
  async consolidate(
    @Headers('authorization') authHeader: string | undefined,
    @Headers('x-tenant-id') explicitTenantHeader: string | undefined,
    @Body() body: { groupCurrency: string; rateDate: string; periodCode: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M15',
      requiredFeature: 'm15.group',
      requiredPermission: 'group.consolidate',
      allowWhenSuspended: true,
      explicitTenantHeader,
    });
    return this.enterprise.runGroupConsolidation(actor, body);
  }

  @Post('enterprise/sso')
  async configureSso(
    @Headers('authorization') authHeader: string | undefined,
    @Headers('x-tenant-id') explicitTenantHeader: string | undefined,
    @Body() body: { providerName: string; protocol: 'oidc' | 'saml'; issuerUrl: string; clientId: string; allowedDomains: string[]; enforceSso?: boolean },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M15',
      requiredFeature: 'm15.group',
      requiredPermission: 'sso.manage',
      isWrite: true,
      explicitTenantHeader,
    });
    return this.enterprise.configureSsoProvider(actor, body);
  }

  @Post('migrations/opening-balances/dry-run')
  async dryRunOpeningBalances(
    @Headers('authorization') authHeader: string | undefined,
    @Headers('x-tenant-id') explicitTenantHeader: string | undefined,
    @Body() body: { legalEntityId: string; batchKey: string; rows: Array<{ accountCode: string; debit?: string; credit?: string }> },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M01',
      requiredFeature: 'm01.finance.basic',
      requiredPermission: 'migration.run',
      isWrite: true,
      explicitTenantHeader,
    });
    return this.enterprise.dryRunOpeningBalances(actor, body);
  }

  @Post('migrations/opening-balances/:batchId/commit')
  async commitOpeningBalances(
    @Headers('authorization') authHeader: string | undefined,
    @Headers('x-tenant-id') explicitTenantHeader: string | undefined,
    @Param('batchId') batchId: string,
    @Body() body: { postingDate: string; currency: string; rows: Array<{ accountCode: string; debit?: string; credit?: string }> },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M01',
      requiredFeature: 'm01.finance.basic',
      requiredPermission: 'migration.run',
      isWrite: true,
      explicitTenantHeader,
    });
    return this.enterprise.commitOpeningBalances(actor, batchId, body);
  }
}
