import { Body, Controller, Headers, Inject, Param, Post } from '@nestjs/common';
import { PolicyService } from '../policy/policy.service';
import { SpecialistService } from './specialist.service';

@Controller('v1/erp')
export class SpecialistController {
  constructor(
    @Inject(PolicyService) private readonly policy: PolicyService,
    @Inject(SpecialistService) private readonly specialist: SpecialistService,
  ) {}

  // M06 Payroll
  @Post('payroll/runs')
  async preparePayroll(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { legalEntityId: string; countryPackId: string; periodLabel: string; currency: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M06',
      requiredFeature: 'm06.payroll',
      requiredPermission: 'payroll.prepare',
      isWrite: true,
    });
    return this.specialist.preparePayrollRun(actor, body);
  }

  @Post('payroll/runs/:id/approve')
  async approvePayroll(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') runId: string,
    @Body() body: { postingDate: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M06',
      requiredFeature: 'm06.payroll',
      requiredPermission: 'payroll.approve',
      isWrite: true,
    });
    return this.specialist.approveAndPostPayrollRun(actor, runId, body.postingDate);
  }

  // M09 Manufacturing
  @Post('manufacturing/boms')
  async createBom(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { finishedItemId: string; bomCode: string; components: Array<{ componentItemId: string; qtyPerUnit: string }> },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M09',
      requiredFeature: 'm09.manufacturing',
      requiredPermission: 'mfg.write',
      isWrite: true,
    });
    return this.specialist.createBom(actor, body);
  }

  @Post('manufacturing/orders')
  async createProductionOrder(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { legalEntityId: string; warehouseId: string; bomId: string; plannedQty: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M09',
      requiredFeature: 'm09.manufacturing',
      requiredPermission: 'mfg.write',
      isWrite: true,
    });
    return this.specialist.createProductionOrder(actor, body);
  }

  @Post('manufacturing/orders/:id/issue')
  async issueMaterials(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') prodOrderId: string,
    @Body() body: { postingDate: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M09',
      requiredFeature: 'm09.manufacturing',
      requiredPermission: 'mfg.write',
      isWrite: true,
    });
    return this.specialist.issueProductionMaterials(actor, prodOrderId, body.postingDate);
  }

  @Post('manufacturing/orders/:id/complete')
  async completeProduction(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') prodOrderId: string,
    @Body() body: { outputQty: string; scrapQty: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M09',
      requiredFeature: 'm09.manufacturing',
      requiredPermission: 'mfg.write',
      isWrite: true,
    });
    return this.specialist.completeProductionOrder(actor, prodOrderId, body);
  }

  @Post('manufacturing/orders/:id/release')
  async releaseProduction(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') prodOrderId: string,
    @Body() body: { postingDate: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M09',
      requiredFeature: 'm09.manufacturing',
      requiredPermission: 'mfg.write',
      isWrite: true,
    });
    return this.specialist.releaseProductionToStock(actor, prodOrderId, body.postingDate);
  }

  // M11 Quality Management
  @Post('quality/checks/:prodOrderId')
  async recordQualityCheck(
    @Headers('authorization') authHeader: string | undefined,
    @Param('prodOrderId') prodOrderId: string,
    @Body() body: { status: 'hold' | 'passed' | 'rejected'; findings: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M11',
      requiredFeature: 'm11.quality',
      requiredPermission: 'quality.inspect',
      isWrite: true,
    });
    return this.specialist.recordQualityCheck(actor, prodOrderId, body);
  }

  // M08 Retail & POS
  @Post('pos/sessions')
  async openPosSession(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { legalEntityId: string; warehouseId: string; openingFloat: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M08',
      requiredFeature: 'm08.pos',
      requiredPermission: 'pos.operate',
      isWrite: true,
    });
    return this.specialist.openPosSession(actor, body);
  }

  @Post('pos/sessions/:id/sales')
  async recordPosSale(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') sessionId: string,
    @Body() body: { itemId: string; quantity: string; unitPrice: string; postingDate: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M08',
      requiredFeature: 'm08.pos',
      requiredPermission: 'pos.operate',
      isWrite: true,
    });
    return this.specialist.recordPosSale(actor, sessionId, body);
  }

  @Post('pos/sessions/:id/returns')
  async recordPosReturn(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') sessionId: string,
    @Body() body: { originalSaleId: string; quantity: string; postingDate: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M08',
      requiredFeature: 'm08.pos',
      requiredPermission: 'pos.operate',
      isWrite: true,
    });
    return this.specialist.recordPosReturn(actor, sessionId, body);
  }

  @Post('pos/sessions/:id/close')
  async closePosSession(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') sessionId: string,
    @Body() body: { countedCash: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M08',
      requiredFeature: 'm08.pos',
      requiredPermission: 'pos.operate',
      isWrite: true,
    });
    return this.specialist.closePosSession(actor, sessionId, body.countedCash);
  }
}
