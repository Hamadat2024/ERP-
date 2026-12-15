import { Body, Controller, Headers, Inject, Post } from '@nestjs/common';
import { AuthAudience } from '@erp-plus/shared';
import { AuthService } from './auth.service';

@Controller('v1/auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post('login')
  async login(
    @Body()
    body: {
      email: string;
      password: string;
      audience: AuthAudience;
      tenantCode?: string;
      supportGrantId?: string;
    },
  ) {
    return this.auth.login(body);
  }

  @Post('logout')
  async logout(@Headers('authorization') authHeader?: string) {
    const token = this.auth.extractBearerToken(authHeader);
    const claims = this.auth.verifyTokenSignature(token);
    await this.auth.logout(claims.sid);
    return { status: 'revoked' };
  }
}
