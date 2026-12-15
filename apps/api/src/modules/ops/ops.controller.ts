import { Body, Controller, Get, Headers, Inject, Param, Post } from '@nestjs/common';
import { PolicyService } from '../policy/policy.service';
import { OpsService } from './ops.service';

@Controller('v1')
export class OpsController {
  constructor(
    @Inject(PolicyService) private readonly policy: PolicyService,
    @Inject(OpsService) private readonly ops: OpsService,
  ) {}

  // M05 HR Leave
  @Post('erp/hr/leave')
  async submitLeave(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { employeeId: string; leaveType: 'annual' | 'sick' | 'unpaid' | 'emergency'; startDate: string; endDate: string; reason?: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M05',
      requiredFeature: 'm05.hr',
      requiredPermission: 'hr.leave.write',
      isWrite: true,
    });
    return this.ops.submitLeaveRequest(actor, body);
  }

  @Post('erp/hr/leave/:id/approve')
  async approveLeave(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') leaveId: string,
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M05',
      requiredFeature: 'm05.hr',
      requiredPermission: 'hr.leave.approve',
      isWrite: true,
    });
    return this.ops.approveLeaveRequest(actor, leaveId);
  }

  // M07 Projects & Timesheets
  @Post('erp/projects')
  async createProject(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { legalEntityId: string; customerPartyId?: string; code: string; nameEn: string; nameAr: string; currency: string; budgetAmount: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M07',
      requiredFeature: 'm07.projects',
      requiredPermission: 'projects.write',
      isWrite: true,
    });
    return this.ops.createProject(actor, body);
  }

  @Post('erp/timesheets')
  async submitTimesheet(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { projectId: string; employeeId: string; workDate: string; hours: string; billableRate: string; description: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M07',
      requiredFeature: 'm07.projects',
      requiredPermission: 'projects.write',
      isWrite: true,
    });
    return this.ops.submitTimesheet(actor, body);
  }

  @Post('erp/timesheets/:id/approve')
  async approveTimesheet(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') timesheetId: string,
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M07',
      requiredFeature: 'm07.projects',
      requiredPermission: 'projects.write',
      isWrite: true,
    });
    return this.ops.approveTimesheet(actor, timesheetId);
  }

  @Post('erp/timesheets/:id/bill')
  async billTimesheet(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') timesheetId: string,
    @Body() body: { postingDate: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M07',
      requiredFeature: 'm07.projects',
      requiredPermission: 'projects.bill',
      isWrite: true,
    });
    return this.ops.billTimesheet(actor, timesheetId, body.postingDate);
  }

  // M10 Maintenance
  @Post('erp/maintenance/assets')
  async createAsset(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { legalEntityId: string; assetCode: string; nameEn: string; nameAr?: string; serialNumber?: string; preventiveIntervalDays?: number },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M10',
      requiredFeature: 'm10.maintenance',
      requiredPermission: 'maintenance.write',
      isWrite: true,
    });
    return this.ops.createEquipmentAsset(actor, body);
  }

  @Post('erp/maintenance/work-orders')
  async createWorkOrder(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { assetId: string; woType: 'preventive' | 'breakdown'; description: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M10',
      requiredFeature: 'm10.maintenance',
      requiredPermission: 'maintenance.write',
      isWrite: true,
    });
    return this.ops.createMaintenanceWorkOrder(actor, body);
  }

  @Post('erp/maintenance/work-orders/:id/complete')
  async completeWorkOrder(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') woId: string,
    @Body() body: { partsCost: string; laborCost: string; downtimeMinutes: number },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M10',
      requiredFeature: 'm10.maintenance',
      requiredPermission: 'maintenance.write',
      isWrite: true,
    });
    return this.ops.completeMaintenanceWorkOrder(actor, woId, body);
  }

  // M12 Customer & Supplier Portals (POR 001 / POR 002)
  @Get('portal/orders')
  async portalCustomerOrders(
    @Headers('authorization') authHeader?: string,
    @Headers('x-tenant-id') explicitTenantHeader?: string,
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M12',
      requiredFeature: 'm12.portals',
      requiredPermission: 'portal.orders.read_own',
      allowWhenSuspended: true,
      explicitTenantHeader,
    });
    return this.ops.getPortalCustomerOrders(actor);
  }

  @Post('portal/claims')
  async submitPortalClaim(
    @Headers('authorization') authHeader: string | undefined,
    @Headers('x-tenant-id') explicitTenantHeader: string | undefined,
    @Body() body: { salesOrderId: string; reason: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M12',
      requiredFeature: 'm12.portals',
      requiredPermission: 'portal.claims.write_own',
      isWrite: true,
      explicitTenantHeader,
    });
    return this.ops.submitPortalClaim(actor, body);
  }

  @Get('portal/claims')
  async listPortalClaims(
    @Headers('authorization') authHeader?: string,
    @Headers('x-tenant-id') explicitTenantHeader?: string,
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M12',
      requiredFeature: 'm12.portals',
      requiredPermission: 'portal.orders.read_own',
      allowWhenSuspended: true,
      explicitTenantHeader,
    });
    return this.ops.getPortalClaims(actor);
  }

  @Post('erp/claims/:id/review')
  async reviewClaim(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') claimId: string,
    @Body() body: { status: 'under_review' | 'approved' | 'rejected' | 'settled'; internalDecisionNotes: string; publicResolutionNote?: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M12',
      requiredFeature: 'm12.portals',
      requiredPermission: 'claims.manage',
      isWrite: true,
    });
    return this.ops.reviewCustomerClaim(actor, claimId, body);
  }

  @Get('portal/purchase-orders')
  async portalSupplierOrders(
    @Headers('authorization') authHeader?: string,
    @Headers('x-tenant-id') explicitTenantHeader?: string,
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M12',
      requiredFeature: 'm12.portals',
      requiredPermission: 'portal.po.read_own',
      allowWhenSuspended: true,
      explicitTenantHeader,
    });
    return this.ops.getPortalSupplierOrders(actor);
  }

  // SUP 001 Support Tickets
  @Post('erp/support/tickets')
  async createTicket(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { queueType: 'provider_commercial' | 'tenant_customer_claim'; category: string; severity: 'low' | 'medium' | 'high' | 'critical'; subject: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M16',
      requiredPermission: 'support.manage',
      isWrite: true,
    });
    return this.ops.createSupportTicket(actor, body);
  }
}
