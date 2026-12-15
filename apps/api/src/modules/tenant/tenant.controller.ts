import { Body, Controller, Get, Headers, Inject, Param, Post } from '@nestjs/common';
import { SeatClass } from '@erp-plus/shared';
import { PolicyService } from '../policy/policy.service';
import { TenantService } from './tenant.service';

@Controller('v1')
export class TenantController {
  constructor(
    @Inject(PolicyService) private readonly policy: PolicyService,
    @Inject(TenantService) private readonly tenant: TenantService,
  ) {}

  @Get('me/capabilities')
  async capabilities(
    @Headers('authorization') authHeader?: string,
    @Headers('x-tenant-id') explicitTenantHeader?: string,
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      allowWhenSuspended: true,
      explicitTenantHeader,
    });
    return this.tenant.getCapabilities(actor);
  }

  @Get('erp/organisation')
  async organisation(
    @Headers('authorization') authHeader?: string,
    @Headers('x-tenant-id') explicitTenantHeader?: string,
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M16',
      requiredPermission: 'org.read',
      allowWhenSuspended: true,
      explicitTenantHeader,
    });
    return this.tenant.getOrganisation(actor);
  }

  @Post('erp/invitations')
  async inviteUser(
    @Headers('authorization') authHeader: string | undefined,
    @Headers('x-tenant-id') explicitTenantHeader: string | undefined,
    @Body()
    body: {
      email: string;
      roleKey: string;
      seatClass?: SeatClass;
      idempotencyKey: string;
    },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M16',
      requiredFeature: 'm16.users.manage',
      requiredPermission: 'users.invite',
      isWrite: true,
      explicitTenantHeader,
    });
    return this.tenant.inviteUser(actor, body);
  }

  @Post('erp/users/:userId/deactivate')
  async deactivateUser(
    @Headers('authorization') authHeader: string | undefined,
    @Param('userId') targetUserId: string,
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M16',
      requiredFeature: 'm16.users.manage',
      requiredPermission: 'users.deactivate',
      isWrite: true,
    });
    return this.tenant.deactivateUser(actor, targetUserId);
  }

  @Get('erp/employees')
  async listEmployees(
    @Headers('authorization') authHeader?: string,
    @Headers('x-tenant-id') explicitTenantHeader?: string,
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M16',
      requiredPermission: 'employees.read',
      allowWhenSuspended: true,
      explicitTenantHeader,
    });
    return this.tenant.listEmployees(actor);
  }

  @Get('erp/employees/:id')
  async getEmployee(
    @Headers('authorization') authHeader: string | undefined,
    @Headers('x-tenant-id') explicitTenantHeader: string | undefined,
    @Param('id') employeeId: string,
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M16',
      requiredPermission: 'employees.read',
      allowWhenSuspended: true,
      explicitTenantHeader,
    });
    return this.tenant.getEmployeeById(actor, employeeId);
  }

  /**
   * M06 Payroll entitlement-gated endpoint (verifies AT01: Starter tenant denied even with payroll_officer role).
   */
  @Get('erp/payroll/runs')
  async listPayrollRuns(
    @Headers('authorization') authHeader?: string,
    @Headers('x-tenant-id') explicitTenantHeader?: string,
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M06',
      requiredFeature: 'm06.payroll',
      requiredPermission: 'payroll.read',
      explicitTenantHeader,
    });
    return {
      tenantId: actor.tenantId,
      moduleReadiness: 'not_started',
      note: 'M06 Payroll requires a validated country pack (Stage 5). Entitlement check passed.',
      runs: [],
    };
  }

  @Post('exports')
  async createExport(
    @Headers('authorization') authHeader: string | undefined,
    @Headers('x-tenant-id') explicitTenantHeader: string | undefined,
    @Body() body: { dataset: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M16',
      requiredFeature: 'm16.exports',
      requiredPermission: 'exports.create',
      allowWhenSuspended: true,
      isWrite: false,
      explicitTenantHeader,
    });
    return this.tenant.createExport(actor, body.dataset);
  }

  @Get('erp/audit')
  async audit(@Headers('authorization') authHeader?: string) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M16',
      requiredPermission: 'audit.read',
      allowWhenSuspended: true,
    });
    return this.tenant.getTenantAudit(actor);
  }
}
