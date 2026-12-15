import { Inject, Injectable, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import { SubscriptionStatus } from '@erp-plus/shared';
import { DatabaseService } from '../../db/database.service';
import { AccessTokenClaims, AuthService } from '../auth/auth.service';
import { DomainException } from '../../common/errors';

export interface ProviderActorContext {
  userId: string;
  email: string;
  fullName: string;
  roleKey: string;
  permissions: string[];
  correlationId: string;
}

export interface TenantActorContext {
  userId: string;
  email: string;
  fullName: string;
  tenantId: string;
  tenantCode: string;
  tenantName: string;
  tenantStatus: SubscriptionStatus;
  entitlementRevision: number;
  planCode: string;
  roleKey: string;
  permissions: string[];
  entitledModules: string[];
  entitledFeatures: string[];
  entityScope: string[];
  branchScope: string[];
  readOnlyMode: boolean;
  supportGrant?: {
    id: string;
    expiresAt: string;
    readOnly: boolean;
    reason: string;
  };
  correlationId: string;
}

interface CachedEntitlement {
  revision: number;
  tenantStatus: SubscriptionStatus;
  tenantCode: string;
  tenantName: string;
  planCode: string;
  modules: string[];
  features: string[];
  expiresAtMs: number;
}

export interface EmployeeRow {
  id: string;
  tenant_id: string;
  legal_entity_id: string;
  employee_code: string;
  full_name_en: string;
  full_name_ar: string;
  job_title: string;
  base_salary: string;
  currency: string;
  bank_iban: string;
  national_id: string;
  medical_notes: string | null;
  created_at: string;
}

@Injectable()
export class PolicyService {
  // Short-lived cache bounded to <= 60 seconds (ENT 004 / TECH ENT 001), invalidated immediately on change
  private readonly entitlementCache = new Map<string, CachedEntitlement>();
  private readonly cacheTtlMs = 30_000;

  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  invalidateTenantCache(tenantId: string): void {
    this.entitlementCache.delete(tenantId);
  }

  async authenticateProvider(
    authHeader: string | undefined,
    requiredPermission?: string,
  ): Promise<ProviderActorContext> {
    const correlationId = crypto.randomUUID();
    const token = this.auth.extractBearerToken(authHeader);
    const claims = this.auth.verifyTokenSignature(token);
    await this.auth.validateActiveSession(claims);

    if (claims.aud !== 'provider') {
      throw new DomainException(
        'AUDIENCE_MISMATCH',
        'Provider control-plane endpoints require provider authentication audience',
        HttpStatus.FORBIDDEN,
        undefined,
        correlationId,
      );
    }

    return this.db.withControlTx(async (c) => {
      const res = await c.query<{ role_key: string; status: string; permissions: string[] }>(
        `SELECT pm.role_key, pm.status, pr.permissions
         FROM control.provider_memberships pm
         JOIN control.provider_roles pr ON pr.role_key = pm.role_key
         WHERE pm.user_id = $1`,
        [claims.sub],
      );
      if (res.rows.length === 0 || res.rows[0].status !== 'active') {
        throw new DomainException('ACCESS_DENIED', 'No active provider role', HttpStatus.FORBIDDEN, undefined, correlationId);
      }
      const row = res.rows[0];
      const permissions = Array.isArray(row.permissions) ? row.permissions : [];
      if (requiredPermission && !permissions.includes(requiredPermission)) {
        throw new DomainException(
          'ACCESS_DENIED',
          `Missing required provider permission: ${requiredPermission}`,
          HttpStatus.FORBIDDEN,
          undefined,
          correlationId,
        );
      }
      return {
        userId: claims.sub,
        email: claims.email,
        fullName: claims.fullName,
        roleKey: row.role_key,
        permissions,
        correlationId,
      };
    });
  }

  /**
   * Central 7-step deny-by-default tenant authorization evaluator (ENT 001 / TECH ENT 001).
   */
  async evaluateTenantAccess(
    authHeader: string | undefined,
    opts: {
      requiredModule?: string;
      requiredFeature?: string;
      requiredPermission?: string;
      isWrite?: boolean;
      allowWhenSuspended?: boolean;
      explicitTenantHeader?: string;
    } = {},
  ): Promise<TenantActorContext> {
    const correlationId = crypto.randomUUID();
    const token = this.auth.extractBearerToken(authHeader);
    const claims: AccessTokenClaims = this.auth.verifyTokenSignature(token);
    await this.auth.validateActiveSession(claims);

    if (claims.aud !== 'tenant' || !claims.tid) {
      throw new DomainException(
        'AUDIENCE_MISMATCH',
        'Tenant workspace endpoints require tenant authentication audience',
        HttpStatus.FORBIDDEN,
        undefined,
        correlationId,
      );
    }

    // Never trust an arbitrary x-tenant-id header to switch tenants (TECH SEC 001)
    if (opts.explicitTenantHeader && opts.explicitTenantHeader !== claims.tid) {
      throw new DomainException(
        'ACCESS_DENIED',
        'Cross-tenant access denied',
        HttpStatus.FORBIDDEN,
        undefined,
        correlationId,
      );
    }

    const tenantId = claims.tid;

    // Step 3 & 4: Tenant operation mode, kill switch & commercial entitlement snapshot
    const ent = await this.loadTenantEntitlement(tenantId);

    const readOnlyMode = ent.tenantStatus === 'suspended';
    if (ent.tenantStatus === 'canceled' || ent.tenantStatus === 'expired') {
      if (!opts.allowWhenSuspended || opts.isWrite) {
        throw new DomainException(
          'TENANT_INACTIVE',
          `Tenant subscription state (${ent.tenantStatus}) does not permit this operation`,
          HttpStatus.FORBIDDEN,
          undefined,
          correlationId,
        );
      }
    }
    if (ent.tenantStatus === 'suspended') {
      if (opts.isWrite || !opts.allowWhenSuspended) {
        throw new DomainException(
          'TENANT_SUSPENDED',
          'Tenant is suspended; writes are blocked and only explicitly permitted read/export/billing routes are allowed',
          HttpStatus.FORBIDDEN,
          undefined,
          correlationId,
        );
      }
    }

    // Check global kill switch
    if (opts.requiredFeature) {
      const killed = await this.db.withControlTx(async (c) => {
        const ks = await c.query<{ is_disabled: boolean; reason: string }>(
          'SELECT is_disabled, reason FROM control.kill_switches WHERE feature_key = $1',
          [opts.requiredFeature],
        );
        return ks.rows[0]?.is_disabled === true ? ks.rows[0].reason : null;
      });
      if (killed !== null) {
        throw new DomainException(
          'KILL_SWITCH_ACTIVE',
          `Feature temporarily disabled by service operator: ${killed || 'emergency kill switch'}`,
          HttpStatus.FORBIDDEN,
          undefined,
          correlationId,
        );
      }
    }

    // Check commercial entitlement (AT01)
    if (opts.requiredModule && !ent.modules.includes(opts.requiredModule)) {
      throw new DomainException(
        'FEATURE_NOT_ENTITLED',
        `Module ${opts.requiredModule} is not included in active tenant entitlements`,
        HttpStatus.FORBIDDEN,
        { moduleKey: opts.requiredModule },
        correlationId,
      );
    }
    if (opts.requiredFeature && !ent.features.includes(opts.requiredFeature)) {
      throw new DomainException(
        'FEATURE_NOT_ENTITLED',
        `Feature ${opts.requiredFeature} is not included in active tenant entitlements`,
        HttpStatus.FORBIDDEN,
        { featureKey: opts.requiredFeature },
        correlationId,
      );
    }

    // Step 6: Role, membership, or scoped support grant
    let roleKey = '';
    let permissions: string[] = [];
    let entityScope: string[] = ['*'];
    let branchScope: string[] = ['*'];
    let supportGrantInfo: TenantActorContext['supportGrant'];

    if (claims.supportGrantId) {
      const sg = await this.db.withControlTx(async (c) => {
        const res = await c.query<{
          id: string;
          reason: string;
          permission_scope: string[];
          read_only: boolean;
          expires_at: string;
          revoked_at: string | null;
        }>(
          `SELECT id, reason, permission_scope, read_only, expires_at, revoked_at
           FROM control.support_grants
           WHERE id = $1 AND tenant_id = $2 AND provider_user_id = $3`,
          [claims.supportGrantId, tenantId, claims.sub],
        );
        return res.rows[0];
      });

      if (!sg || sg.revoked_at !== null || new Date(sg.expires_at).getTime() <= Date.now()) {
        throw new DomainException(
          'ACCESS_DENIED',
          'Support grant has expired or been revoked',
          HttpStatus.FORBIDDEN,
          undefined,
          correlationId,
        );
      }
      if (sg.read_only && opts.isWrite) {
        throw new DomainException(
          'ACCESS_DENIED',
          'Support grant is read-only; write operations are forbidden',
          HttpStatus.FORBIDDEN,
          undefined,
          correlationId,
        );
      }
      roleKey = 'provider_support_grant';
      permissions = Array.isArray(sg.permission_scope) ? sg.permission_scope : [];
      supportGrantInfo = {
        id: sg.id,
        expiresAt: sg.expires_at,
        readOnly: sg.read_only,
        reason: sg.reason,
      };
    } else {
      const membership = await this.db.withTenantTx(tenantId, async (tc) => {
        const res = await tc.query<{
          status: string;
          role_key: string;
          permissions: string[];
          entity_scope: string[];
          branch_scope: string[];
        }>(
          `SELECT m.status, r.role_key, r.permissions, m.entity_scope, m.branch_scope
           FROM erp.tenant_memberships m
           JOIN erp.tenant_roles r ON r.tenant_id = m.tenant_id AND r.id = m.role_id
           WHERE m.tenant_id = $1 AND m.user_id = $2`,
          [tenantId, claims.sub],
        );
        return res.rows[0];
      });

      if (!membership || membership.status !== 'active') {
        throw new DomainException(
          'ACCESS_DENIED',
          'Tenant membership is inactive or missing',
          HttpStatus.FORBIDDEN,
          undefined,
          correlationId,
        );
      }
      roleKey = membership.role_key;
      permissions = Array.isArray(membership.permissions) ? membership.permissions : [];
      entityScope = Array.isArray(membership.entity_scope) ? membership.entity_scope : ['*'];
      branchScope = Array.isArray(membership.branch_scope) ? membership.branch_scope : ['*'];
    }

    if (opts.requiredPermission && !permissions.includes(opts.requiredPermission)) {
      throw new DomainException(
        'ACCESS_DENIED',
        `Role ${roleKey} lacks required permission: ${opts.requiredPermission}`,
        HttpStatus.FORBIDDEN,
        undefined,
        correlationId,
      );
    }

    return {
      userId: claims.sub,
      email: claims.email,
      fullName: claims.fullName,
      tenantId,
      tenantCode: ent.tenantCode,
      tenantName: ent.tenantName,
      tenantStatus: ent.tenantStatus,
      entitlementRevision: ent.revision,
      planCode: ent.planCode,
      roleKey,
      permissions,
      entitledModules: ent.modules,
      entitledFeatures: ent.features,
      entityScope,
      branchScope,
      readOnlyMode: readOnlyMode || Boolean(supportGrantInfo?.readOnly),
      supportGrant: supportGrantInfo,
      correlationId,
    };
  }

  private async loadTenantEntitlement(tenantId: string): Promise<CachedEntitlement> {
    const cached = this.entitlementCache.get(tenantId);
    if (cached && cached.expiresAtMs > Date.now()) {
      return cached;
    }

    const loaded = await this.db.withControlTx(async (c) => {
      const res = await c.query<{
        code: string;
        name: string;
        status: SubscriptionStatus;
        entitlement_revision: number;
        modules: string[];
        features: string[];
        plan_code: string;
      }>(
        `SELECT t.code, t.name, t.status, t.entitlement_revision,
                es.modules, es.features, p.code AS plan_code
         FROM control.tenants t
         JOIN control.entitlement_snapshots es
           ON es.tenant_id = t.id AND es.revision = t.entitlement_revision
         JOIN control.contracts ct ON ct.id = es.source_contract_id
         JOIN control.plan_versions pv ON pv.id = ct.plan_version_id
         JOIN control.plans p ON p.id = pv.plan_id
         WHERE t.id = $1`,
        [tenantId],
      );
      if (res.rows.length === 0) {
        throw new DomainException('ACCESS_DENIED', 'Tenant entitlement snapshot not found', HttpStatus.FORBIDDEN);
      }
      const r = res.rows[0];
      return {
        revision: r.entitlement_revision,
        tenantStatus: r.status,
        tenantCode: r.code,
        tenantName: r.name,
        planCode: r.plan_code,
        modules: Array.isArray(r.modules) ? r.modules : [],
        features: Array.isArray(r.features) ? r.features : [],
        expiresAtMs: Date.now() + this.cacheTtlMs,
      };
    });

    this.entitlementCache.set(tenantId, loaded);
    return loaded;
  }

  /**
   * Server-side sensitive field serializer (BRD Section 4 / Stage 1 Gate).
   * Restricted fields are omitted or masked BEFORE leaving the API server.
   */
  serializeEmployeeRecord(row: EmployeeRow, permissions: string[]): Record<string, unknown> {
    const canSeeSalary = permissions.includes('hr.salary.read');
    const canSeeFullBank = permissions.includes('hr.bank.read_full') || permissions.includes('finance.bank.read_full');
    const canSeeFullPii = permissions.includes('hr.pii.read_full');
    const canSeeMedical = permissions.includes('hr.medical.read');

    const maskTail = (val: string) => (val.length <= 4 ? '****' : `****${val.slice(-4)}`);

    const serialized: Record<string, unknown> = {
      id: row.id,
      legalEntityId: row.legal_entity_id,
      employeeCode: row.employee_code,
      fullNameEn: row.full_name_en,
      fullNameAr: row.full_name_ar,
      jobTitle: row.job_title,
      currency: row.currency,
      bankIban: canSeeFullBank ? row.bank_iban : maskTail(row.bank_iban),
      nationalId: canSeeFullPii ? row.national_id : maskTail(row.national_id),
      createdAt: row.created_at,
    };

    if (canSeeSalary) {
      serialized.baseSalary = row.base_salary;
    }
    if (canSeeMedical && row.medical_notes !== null) {
      serialized.medicalNotes = row.medical_notes;
    }

    return serialized;
  }

  async recordControlAudit(params: {
    tenantId?: string | null;
    actualActorId?: string | null;
    effectiveActorId?: string | null;
    supportGrantId?: string | null;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    summary?: Record<string, unknown>;
    reason?: string | null;
    correlationId: string;
  }): Promise<void> {
    await this.db.withControlTx(async (c) => {
      await c.query(
        `INSERT INTO control.audit_events
         (id, tenant_id, actual_actor_id, effective_actor_id, support_grant_id, action, resource_type, resource_id, summary, reason, correlation_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)`,
        [
          crypto.randomUUID(),
          params.tenantId ?? null,
          params.actualActorId ?? null,
          params.effectiveActorId ?? params.actualActorId ?? null,
          params.supportGrantId ?? null,
          params.action,
          params.resourceType,
          params.resourceId ?? null,
          JSON.stringify(params.summary ?? {}),
          params.reason ?? null,
          params.correlationId,
        ],
      );
    });
  }

  async recordTenantAudit(
    tenantId: string,
    params: {
      actualActorId?: string | null;
      effectiveActorId?: string | null;
      supportGrantId?: string | null;
      action: string;
      resourceType: string;
      resourceId?: string | null;
      summary?: Record<string, unknown>;
      correlationId: string;
    },
  ): Promise<void> {
    await this.db.withTenantTx(tenantId, async (c) => {
      await c.query(
        `INSERT INTO erp.audit_events
         (id, tenant_id, actual_actor_id, effective_actor_id, support_grant_id, action, resource_type, resource_id, summary, correlation_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)`,
        [
          crypto.randomUUID(),
          tenantId,
          params.actualActorId ?? null,
          params.effectiveActorId ?? params.actualActorId ?? null,
          params.supportGrantId ?? null,
          params.action,
          params.resourceType,
          params.resourceId ?? null,
          JSON.stringify(params.summary ?? {}),
          params.correlationId,
        ],
      );
    });
  }
}
