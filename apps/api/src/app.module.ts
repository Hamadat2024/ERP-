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

@Controller('health')
class HealthController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  health() {
    return {
      service: 'erp-plus-api',
      status: 'ok',
      dbEngine: this.db.getEngineMode(),
      stage: 'Stage 2 Subscription Commerce',
    };
  }
}

@Module({
  controllers: [HealthController, AuthController, ControlController, TenantController, BillingController],
  providers: [DatabaseService, AuthService, PolicyService, ControlService, TenantService, SandboxPaymentAdapter, BillingService],
  exports: [DatabaseService, AuthService, PolicyService, ControlService, TenantService, SandboxPaymentAdapter, BillingService],
})
export class AppModule {}
