import { Inject, Injectable, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import { AuthAudience } from '@erp-plus/shared';
import { DatabaseService } from '../../db/database.service';
import { verifyPassword } from '../../db/seed';
import { DomainException } from '../../common/errors';

export interface AccessTokenClaims {
  sub: string;
  email: string;
  fullName: string;
  aud: AuthAudience;
  tid?: string;
  sid: string;
  supportGrantId?: string;
  iat: number;
  exp: number;
}

const DEFAULT_SECRET = 'erp-plus-local-dev-secret-change-in-prod-32bytes';

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded, 'base64').toString('utf8');
}

@Injectable()
export class AuthService {
  private readonly jwtSecret = process.env.JWT_SECRET || DEFAULT_SECRET;
  private readonly accessTtlSec = Number(process.env.JWT_ACCESS_TTL_SECONDS || 900);
  private readonly refreshTtlSec = Number(process.env.JWT_REFRESH_TTL_SECONDS || 604800);

  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  signToken(claims: Omit<AccessTokenClaims, 'iat' | 'exp'>): string {
    const now = Math.floor(Date.now() / 1000);
    const payload: AccessTokenClaims = {
      ...claims,
      iat: now,
      exp: now + this.accessTtlSec,
    };
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const body = base64UrlEncode(JSON.stringify(payload));
    const sig = base64UrlEncode(
      crypto.createHmac('sha256', this.jwtSecret).update(`${header}.${body}`).digest(),
    );
    return `${header}.${body}.${sig}`;
  }

  verifyTokenSignature(token: string): AccessTokenClaims {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
      throw new DomainException('UNAUTHENTICATED', 'Invalid token format', HttpStatus.UNAUTHORIZED);
    }
    const [headerB64, bodyB64, sig] = parts;
    let parsedHeader: { alg?: string; typ?: string };
    try {
      parsedHeader = JSON.parse(base64UrlDecode(headerB64)) as { alg?: string; typ?: string };
    } catch {
      throw new DomainException('UNAUTHENTICATED', 'Malformed token header', HttpStatus.UNAUTHORIZED);
    }
    if (parsedHeader.alg !== 'HS256' || parsedHeader.typ !== 'JWT') {
      throw new DomainException('UNAUTHENTICATED', 'Unsupported JWT algorithm or type', HttpStatus.UNAUTHORIZED);
    }

    const expected = base64UrlEncode(
      crypto.createHmac('sha256', this.jwtSecret).update(`${headerB64}.${bodyB64}`).digest(),
    );
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      throw new DomainException('UNAUTHENTICATED', 'Invalid token signature', HttpStatus.UNAUTHORIZED);
    }

    let claims: AccessTokenClaims;
    try {
      claims = JSON.parse(base64UrlDecode(bodyB64)) as AccessTokenClaims;
    } catch {
      throw new DomainException('UNAUTHENTICATED', 'Malformed token payload', HttpStatus.UNAUTHORIZED);
    }

    if (!claims || typeof claims.sub !== 'string' || typeof claims.sid !== 'string' || typeof claims.exp !== 'number') {
      throw new DomainException('UNAUTHENTICATED', 'Incomplete token claims', HttpStatus.UNAUTHORIZED);
    }
    const now = Math.floor(Date.now() / 1000);
    if (claims.exp <= now) {
      throw new DomainException('UNAUTHENTICATED', 'Token expired', HttpStatus.UNAUTHORIZED);
    }
    return claims;
  }

  async login(input: {
    email: string;
    password: string;
    audience: AuthAudience;
    tenantCode?: string;
    supportGrantId?: string;
  }): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    audience: AuthAudience;
    tenantId?: string;
  }> {
    const email = (input.email || '').trim().toLowerCase();
    const audience = input.audience;

    if (!email || !input.password || !audience) {
      throw new DomainException('VALIDATION_ERROR', 'email, password, and audience are required', HttpStatus.BAD_REQUEST);
    }

    const authLookup = await this.db.withControlTx(async (c) => {
      const userRes = await c.query<{
        id: string;
        email: string;
        full_name: string;
        password_hash: string;
        status: string;
      }>('SELECT id, email, full_name, password_hash, status FROM control.users WHERE LOWER(email) = $1', [email]);

      if (userRes.rows.length === 0) {
        throw new DomainException('UNAUTHENTICATED', 'Invalid credentials', HttpStatus.UNAUTHORIZED);
      }
      const user = userRes.rows[0];
      if (user.status !== 'active') {
        throw new DomainException('SESSION_REVOKED', 'User account is deactivated', HttpStatus.UNAUTHORIZED);
      }
      if (!verifyPassword(input.password, user.password_hash)) {
        throw new DomainException('UNAUTHENTICATED', 'Invalid credentials', HttpStatus.UNAUTHORIZED);
      }

      let tenantId: string | undefined;
      let supportGrantId: string | undefined;

      if (audience === 'provider') {
        const pm = await c.query<{ role_key: string; status: string }>(
          'SELECT role_key, status FROM control.provider_memberships WHERE user_id = $1',
          [user.id],
        );
        if (pm.rows.length === 0 || pm.rows[0].status !== 'active') {
          throw new DomainException('AUDIENCE_MISMATCH', 'User does not have an active provider membership', HttpStatus.FORBIDDEN);
        }
      } else {
        if (!input.tenantCode) {
          throw new DomainException('VALIDATION_ERROR', 'tenantCode is required for tenant workspace login', HttpStatus.BAD_REQUEST);
        }
        const tRes = await c.query<{ id: string; code: string }>(
          'SELECT id, code FROM control.tenants WHERE code = $1',
          [input.tenantCode.trim().toLowerCase()],
        );
        if (tRes.rows.length === 0) {
          throw new DomainException('ACCESS_DENIED', 'Invalid tenant workspace or credentials', HttpStatus.FORBIDDEN);
        }
        tenantId = tRes.rows[0].id;

        if (input.supportGrantId) {
          const sgRes = await c.query<{ id: string; expires_at: string; revoked_at: string | null }>(
            `SELECT id, expires_at, revoked_at FROM control.support_grants
             WHERE id = $1 AND tenant_id = $2 AND provider_user_id = $3`,
            [input.supportGrantId, tenantId, user.id],
          );
          if (
            sgRes.rows.length === 0 ||
            sgRes.rows[0].revoked_at !== null ||
            new Date(sgRes.rows[0].expires_at).getTime() <= Date.now()
          ) {
            throw new DomainException('ACCESS_DENIED', 'Support grant is invalid, revoked, or expired', HttpStatus.FORBIDDEN);
          }
          supportGrantId = sgRes.rows[0].id;
        }
      }

      return { user, tenantId, supportGrantId };
    });

    // If standard tenant login (no support grant), verify active membership inside tenant RLS tx
    if (audience === 'tenant' && authLookup.tenantId && !authLookup.supportGrantId) {
      const hasMembership = await this.verifyTenantMembershipExists(authLookup.tenantId, authLookup.user.id);
      if (!hasMembership) {
        throw new DomainException('ACCESS_DENIED', 'No active membership in requested tenant', HttpStatus.FORBIDDEN);
      }
    }

    return this.db.withControlTx(async (c) => {
      const sessionId = crypto.randomUUID();
      const refreshToken = crypto.randomBytes(32).toString('hex');
      const refreshHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      const expiresAt = new Date(Date.now() + this.refreshTtlSec * 1000).toISOString();

      await c.query(
        `INSERT INTO control.sessions (id, user_id, audience, tenant_id, refresh_token_hash, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [sessionId, authLookup.user.id, audience, authLookup.tenantId ?? null, refreshHash, expiresAt],
      );

      const accessToken = this.signToken({
        sub: authLookup.user.id,
        email: authLookup.user.email,
        fullName: authLookup.user.full_name,
        aud: audience,
        tid: authLookup.tenantId,
        sid: sessionId,
        supportGrantId: authLookup.supportGrantId,
      });

      return {
        accessToken,
        refreshToken,
        expiresIn: this.accessTtlSec,
        audience,
        tenantId: authLookup.tenantId,
      };
    });
  }

  private async verifyTenantMembershipExists(tenantId: string, userId: string): Promise<boolean> {
    // Runs in separate RLS-pinned transaction after outer control tx lookup
    return this.db.withTenantTx(tenantId, async (tc) => {
      const m = await tc.query<{ status: string }>(
        'SELECT status FROM erp.tenant_memberships WHERE tenant_id = $1 AND user_id = $2',
        [tenantId, userId],
      );
      return m.rows.length > 0 && m.rows[0].status === 'active';
    });
  }

  async logout(sessionId: string): Promise<void> {
    await this.db.withControlTx(async (c) => {
      await c.query('UPDATE control.sessions SET revoked_at = NOW() WHERE id = $1', [sessionId]);
    });
  }

  async validateActiveSession(claims: AccessTokenClaims): Promise<void> {
    await this.db.withControlTx(async (c) => {
      const res = await c.query<{
        user_status: string;
        revoked_before: string;
        session_revoked_at: string | null;
        session_expires_at: string;
      }>(
        `SELECT u.status AS user_status, u.revoked_before, s.revoked_at AS session_revoked_at, s.expires_at AS session_expires_at
         FROM control.sessions s
         JOIN control.users u ON u.id = s.user_id
         WHERE s.id = $1 AND s.user_id = $2`,
        [claims.sid, claims.sub],
      );
      if (res.rows.length === 0) {
        throw new DomainException('SESSION_REVOKED', 'Session not found', HttpStatus.UNAUTHORIZED);
      }
      const row = res.rows[0];
      if (row.user_status !== 'active') {
        throw new DomainException('SESSION_REVOKED', 'User has been deactivated', HttpStatus.UNAUTHORIZED);
      }
      if (row.session_revoked_at !== null) {
        throw new DomainException('SESSION_REVOKED', 'Session has been revoked', HttpStatus.UNAUTHORIZED);
      }
      if (new Date(row.session_expires_at).getTime() <= Date.now()) {
        throw new DomainException('UNAUTHENTICATED', 'Session expired', HttpStatus.UNAUTHORIZED);
      }
      const revokedBeforeSec = Math.floor(new Date(row.revoked_before).getTime() / 1000);
      if (claims.iat < revokedBeforeSec) {
        throw new DomainException('SESSION_REVOKED', 'Token issued prior to user revocation', HttpStatus.UNAUTHORIZED);
      }
    });
  }

  extractBearerToken(authHeader?: string): string {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new DomainException('UNAUTHENTICATED', 'Missing Bearer token', HttpStatus.UNAUTHORIZED);
    }
    return authHeader.slice(7).trim();
  }
}
