import { Body, Controller, Get, Headers, Inject, Param, Post, Query } from '@nestjs/common';
import { PolicyService } from '../policy/policy.service';
import { JournalLineInput, PostingService } from '../finance/posting.service';
import { InventoryService } from '../inventory/inventory.service';
import { ErpCoreService } from './erp-core.service';

@Controller('v1/erp')
export class ErpCoreController {
  constructor(
    @Inject(PolicyService) private readonly policy: PolicyService,
    @Inject(PostingService) private readonly posting: PostingService,
    @Inject(InventoryService) private readonly inventory: InventoryService,
    @Inject(ErpCoreService) private readonly core: ErpCoreService,
  ) {}

  // M01 Finance
  @Post('journals')
  async postJournal(
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      legalEntityId: string;
      postingDate: string;
      currency: string;
      description: string;
      sourceType?: string;
      sourceId?: string;
      postingPurpose?: string;
      lines: JournalLineInput[];
    },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M01',
      requiredFeature: 'm01.finance.basic',
      requiredPermission: 'finance.post',
      isWrite: true,
    });
    return this.posting.postDirectJournal(actor, body);
  }

  @Post('journals/:id/reverse')
  async reverseJournal(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') journalId: string,
    @Body() body: { postingDate: string; reason: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M01',
      requiredFeature: 'm01.finance.basic',
      requiredPermission: 'finance.post',
      isWrite: true,
    });
    return this.posting.reverseJournal(actor, journalId, body.postingDate, body.reason);
  }

  @Post('periods/:id/close')
  async closePeriod(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') periodId: string,
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M01',
      requiredFeature: 'm01.finance.basic',
      requiredPermission: 'finance.approve',
      isWrite: true,
    });
    return this.posting.closePeriod(actor, periodId);
  }

  @Post('periods/:id/reopen')
  async reopenPeriod(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') periodId: string,
    @Body() body: { reason: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M01',
      requiredFeature: 'm01.finance.basic',
      requiredPermission: 'finance.approve',
      isWrite: true,
    });
    return this.posting.reopenPeriod(actor, periodId, body.reason);
  }

  @Get('finance/statements')
  async statements(
    @Headers('authorization') authHeader: string | undefined,
    @Query('legalEntityId') legalEntityId: string,
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M01',
      requiredFeature: 'm01.finance.basic',
      requiredPermission: 'finance.read',
      allowWhenSuspended: true,
    });
    return this.posting.getFinancialStatements(actor, legalEntityId);
  }

  // M04 Inventory
  @Post('inventory/receive')
  async receiveStock(
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      legalEntityId: string;
      warehouseId: string;
      itemId: string;
      quantity: string;
      unitCost: string;
      currency: string;
      postingDate: string;
    },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M04',
      requiredFeature: 'm04.inventory.basic',
      requiredPermission: 'inventory.move',
      isWrite: true,
    });
    return this.inventory.receiveDirect(actor, body);
  }

  @Post('inventory/reserve')
  async reserveStock(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { warehouseId: string; itemId: string; quantity: string; sourceId?: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M04',
      requiredFeature: 'm04.inventory.basic',
      requiredPermission: 'inventory.move',
      isWrite: true,
    });
    return this.inventory.reserveDirect(actor, body);
  }

  @Get('inventory/balances')
  async stockBalances(@Headers('authorization') authHeader?: string) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M04',
      requiredFeature: 'm04.inventory.basic',
      requiredPermission: 'inventory.read',
      allowWhenSuspended: true,
    });
    return this.inventory.getBalances(actor);
  }

  // M02 Sales (Quote-to-Cash)
  @Post('sales-orders')
  async createSalesOrder(
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      legalEntityId: string;
      partyId: string;
      warehouseId: string;
      currency: string;
      reserveStock?: boolean;
      lines: Array<{ itemId: string; quantity: string; unitPrice: string }>;
    },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M02',
      requiredFeature: 'm02.sales.basic',
      requiredPermission: 'sales.write',
      isWrite: true,
    });
    return this.core.createSalesOrder(actor, body);
  }

  @Post('sales-orders/:id/deliver')
  async deliverSalesOrder(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') salesOrderId: string,
    @Body() body: { itemId: string; quantity: string; postingDate: string; consumeReservation?: boolean },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M02',
      requiredFeature: 'm02.sales.basic',
      requiredPermission: 'sales.write',
      isWrite: true,
    });
    return this.core.deliverSalesOrder(actor, salesOrderId, body);
  }

  @Post('sales-orders/:id/return')
  async returnSalesOrder(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') salesOrderId: string,
    @Body() body: { itemId: string; quantity: string; postingDate: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M02',
      requiredFeature: 'm02.sales.basic',
      requiredPermission: 'sales.write',
      isWrite: true,
    });
    return this.core.returnSalesDelivery(actor, salesOrderId, body);
  }

  // M03 Procurement (Procure-to-Pay)
  @Post('purchase-orders')
  async createPurchaseOrder(
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      legalEntityId: string;
      partyId: string;
      warehouseId: string;
      currency: string;
      priceTolerancePct?: string;
      lines: Array<{ itemId: string; quantity: string; unitPrice: string }>;
    },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M03',
      requiredFeature: 'm03.procurement.basic',
      requiredPermission: 'procurement.write',
      isWrite: true,
    });
    return this.core.createPurchaseOrder(actor, body);
  }

  @Post('purchase-orders/:id/receive')
  async receivePurchaseOrder(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') poId: string,
    @Body() body: { itemId: string; quantity: string; postingDate: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M03',
      requiredFeature: 'm03.procurement.basic',
      requiredPermission: 'procurement.write',
      isWrite: true,
    });
    return this.core.receivePurchaseOrder(actor, poId, body);
  }

  @Post('purchase-orders/:id/bills')
  async recordSupplierBill(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') poId: string,
    @Body() body: { itemId: string; billedQty: string; billedUnitPrice: string; postingDate: string; billNumber?: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M03',
      requiredFeature: 'm03.procurement.basic',
      requiredPermission: 'procurement.write',
      isWrite: true,
    });
    return this.core.recordSupplierBill(actor, poId, body);
  }

  @Post('supplier-bills/:id/resolve-exception')
  async resolveSupplierBillException(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') billId: string,
    @Body() body: { reason: string; postingDate: string },
  ) {
    const actor = await this.policy.evaluateTenantAccess(authHeader, {
      requiredModule: 'M03',
      requiredFeature: 'm03.procurement.basic',
      requiredPermission: 'finance.approve',
      isWrite: true,
    });
    return this.core.resolveSupplierBillException(actor, billId, body);
  }
}
