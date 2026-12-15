import { Controller, Get, Inject, Module } from '@nestjs/common';
import { DatabaseService } from './db/database.service';
import { AuthService } from './modules/auth/auth.service';
import { AuthController } from './modules/auth/auth.controller';
import { PolicyService } from './modules/policy/policy.service';
import { ControlService } from './modules/control/control.service';
import { ControlController } from './modules/control/control.controller';
import { TenantService } from './modules/tenant/tenant.service';
import { TenantController } from './modules/tenant/tenant.controller';

@Controller('health')
class HealthController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  health() {
    return {
      service: 'erp-plus-api',
      status: 'ok',
      dbEngine: this.db.getEngineMode(),
      stage: 'Stage 1 Foundation',
    };
  }
}

@Module({
  controllers: [HealthController, AuthController, ControlController, TenantController],
  providers: [DatabaseService, AuthService, PolicyService, ControlService, TenantService],
  exports: [DatabaseService, AuthService, PolicyService, ControlService, TenantService],
})
export class AppModule {}
