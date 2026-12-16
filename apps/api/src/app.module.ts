import { Controller, Get, Inject, Module } from '@nestjs/common';
import { DatabaseService } from './db/database.service';
import { AuthService } from './modules/auth/auth.service';
import { AuthController } from './modules/auth/auth.controller';
import { PolicyService } from './modules/policy/policy.service';
import { ControlService } from './modules/control/control.service';
import { ControlController } from './modules/control/control.controller';
import { TenantService } from './modules/tenant/tenant.service';
import { TenantController } from './modules/tenant/tenant.controller';
import { SandboxPaymentAdapter } from './modules/billing/payment-adapter';
import { BillingService } from './modules/billing/billing.service';
import { BillingController } from './modules/billing/billing.controller';
import { PostingService } from './modules/finance/posting.service';
import { InventoryService } from './modules/inventory/inventory.service';
import { ErpCoreService } from './modules/erp-core/erp-core.service';
import { ErpCoreController } from './modules/erp-core/erp-core.controller';
import { OpsService } from './modules/ops/ops.service';
import { OpsController } from './modules/ops/ops.controller';
import { SpecialistService } from './modules/specialist/specialist.service';
import { SpecialistController } from './modules/specialist/specialist.controller';
import { EnterpriseService } from './modules/enterprise/enterprise.service';
import { EnterpriseController } from './modules/enterprise/enterprise.controller';
import { PublicService } from './modules/public/public.service';
import { PublicController } from './modules/public/public.controller';

@Controller('health')
class HealthController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  health() {
    return {
      service: 'erp-plus-api',
      status: 'ok',
      dbEngine: this.db.getEngineMode(),
      stage: 'Stage 6-7 Enterprise & Release Readiness (M01-M16)',
    };
  }
}

@Module({
  controllers: [HealthController, PublicController, AuthController, ControlController, TenantController, BillingController, ErpCoreController, OpsController, SpecialistController, EnterpriseController],
  providers: [
    DatabaseService,
    PublicService,
    AuthService,
    PolicyService,
    ControlService,
    TenantService,
    SandboxPaymentAdapter,
    BillingService,
    PostingService,
    InventoryService,
    ErpCoreService,
    OpsService,
    SpecialistService,
    EnterpriseService,
  ],
  exports: [
    DatabaseService,
    PublicService,
    AuthService,
    PolicyService,
    ControlService,
    TenantService,
    SandboxPaymentAdapter,
    BillingService,
    PostingService,
    InventoryService,
    ErpCoreService,
    OpsService,
    SpecialistService,
    EnterpriseService,
  ],
})
export class AppModule {}
