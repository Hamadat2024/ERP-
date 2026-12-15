import { Inject, Injectable, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import { SubscriptionStatus } from '@erp-plus/shared';
import { DatabaseService } from '../../db/database.service';
import { DEFAULT_TENANT_ROLES, hashPassword } from '../../db/seed';
import { DomainException } from '../../common/errors';
import { PolicyService, ProviderActorContext } from '../policy/policy.service';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ControlService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(PolicyService) private readonly policy: PolicyService,
  ) {}

  async getOverview(actor: ProviderActorContext) {
    return this.db.withControlTx(async (c) => {
      const tenants = await c.query<{
        id: string;
        code: string;
        name: string;
        country_code: string;
        billing_currency: string;
        status: SubscriptionStatus;
        entitlement_revision: number;
        plan_code: string;
        contracted_price: string;
        billing_interval: string;
        contract_id: string;
        contract_revision: number;
      }>(
        `SELECT t.id, t.code, t.name, t.country_code, t.billing_currency, t.status, t.entitlement_revision,
                p.code AS plan_code, ct.contracted_price, ct.billing_interval, ct.id AS contract_id, ct.revision AS contract_revision
         FROM control.tenants t
         JOIN control.contracts ct ON ct.tenant_id = t.id
         JOIN control.plan_versions pv ON pv.id = ct.plan_version_id
         JOIN control.plans p ON p.id = pv.plan_id
         ORDER BY t.created_at ASC`,
      );

      const activeMrrUsd = tenants.rows
        .filter((t) => t.status === 'active')
        .reduce((acc, t) => {
          const price = Number(t.contracted_price);
          return acc + (t.billing_interval === 'annual' ? price / 12 : price);
        }, 0);

      const quotas = await c.query<{
        tenant_id: string;
        resource_key: string;
        limit_value: number;
        used_value: number;
        reserved_value: number;
      }>('SELECT tenant_id, resource_key, limit_value, used_value, reserved_value FROM control.quota_buckets');

      const supportGrants = await c.query<{
        id: string;
        tenant_id: string;
        provider_user_id: string;
        reason: string;
        read_only: boolean;
        expires_at: string;
        revoked_at: string | null;
      }>('SELECT id, tenant_id, provider_user_id, reason, read_only, expires_at, revoked_at FROM control.support_grants ORDER BY created_at DESC LIMIT 20');

      return {
        actor: { id: actor.userId, roleKey: actor.roleKey, fullName: actor.fullName },
        summary: {
          totalTenants: tenants.rows.length,
          activeSubscriptions: tenants.rows.filter((t) => t.status === 'active').length,
          trialTenants: tenants.rows.filter((t) => t.status === 'trial').length,
          suspendedTenants: tenants.rows.filter((t) => t.status === 'suspended').length,
          mrrUsd: activeMrrUsd.toFixed(2),
          note: 'Proposed tariffs and MRR figures are configurable defaults; sandbox mode active.',
        },
        tenants: tenants.rows.map((t) => ({
          ...t,
          quotas: quotas.rows.filter((q) => q.tenant_id === t.id),
        })),
        supportGrants: supportGrants.rows,
      };
    });
  }

  async getCatalogue() {
    return this.db.withControlTx(async (c) => {
      const plans = await c.query(
        `SELECT p.id, p.code, p.name_en, p.name_ar, p.audience,
                pv.id AS plan_version_id, pv.version_number, pv.is_published, pv.trial_days, pv.grace_days,
                pv.included_modules, pv.included_features, pv.quotas
         FROM control.plans p
         JOIN control.plan_versions pv ON pv.plan_id = p.id
         ORDER BY p.code ASC, pv.version_number DESC`,
      );
      const prices = await c.query(
        'SELECT plan_version_id, currency, billing_interval, amount FROM control.plan_prices',
      );
      const modules = await c.query(
        'SELECT module_key, name_en, name_ar, readiness, commercial_availability, target_release, requires_country_pack FROM control.modules ORDER BY module_key ASC',
      );
      const deps = await c.query(
        'SELECT module_key, depends_on_module_key, is_optional FROM control.module_dependencies',
      );
      return {
        plans: plans.rows.map((p: Record<string, unknown>) => ({
          ...p,
          prices: prices.rows.filter((pr: Record<string, unknown>) => pr.plan_version_id === p.plan_version_id),
        })),
        modules: modules.rows.map((m: Record<string, unknown>) => ({
          ...m,
          dependencies: deps.rows
            .filter((d: Record<string, unknown>) => d.module_key === m.module_key)
            .map((d: Record<string, unknown>) => d.depends_on_module_key),
        })),
      };
    });
  }

  /**
   * Idempotent tenant onboarding with default 14-day trial (SUB 001 / POST /v1/control/tenants).
   */
  async createTenant(
    actor: ProviderActorContext,
    input: {
      code: string;
      name: string;
      countryCode: string;
      billingCurrency: string;
      termsVersion: string;
      planCode: string;
      ownerEmail: string;
      ownerName: string;
      ownerPassword?: string;
      onboardingKey: string;
    },
  ) {
    const code = (input.code || '').trim().toLowerCase();
    if (!code || !input.name || !input.onboardingKey || !input.ownerEmail || !input.planCode) {
      throw new DomainException('VALIDATION_ERROR', 'Missing required tenant onboarding fields', HttpStatus.BAD_REQUEST);
    }

    const result = await this.db.withControlTx(async (c) => {
      // Idempotency check
      const existing = await c.query<{ id: string; code: string; status: string }>(
        'SELECT id, code, status FROM control.tenants WHERE onboarding_idempotency_key = $1',
        [input.onboardingKey],
      );
      if (existing.rows.length > 0) {
        return { created: false, tenant: existing.rows[0] };
      }

      const pvRes = await c.query<{
        id: string;
        trial_days: number;
        included_modules: string[];
        included_features: string[];
        quotas: Record<string, number>;
        amount: string;
      }>(
        `SELECT pv.id, pv.trial_days, pv.included_modules, pv.included_features, pv.quotas, pp.amount
         FROM control.plans p
         JOIN control.plan_versions pv ON pv.plan_id = p.id AND pv.is_published = TRUE
         JOIN control.plan_prices pp ON pp.plan_version_id = pv.id AND pp.billing_interval = 'monthly'
         WHERE p.code = $1
         ORDER BY pv.version_number DESC LIMIT 1`,
        [input.planCode],
      );
      if (pvRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', `Published plan not found: ${input.planCode}`, HttpStatus.NOT_FOUND);
      }
      const pv = pvRes.rows[0];
      const tenantId = crypto.randomUUID();
      const contractId = crypto.randomUUID();
      const now = new Date();
      const trialEnd = new Date(now.getTime() + pv.trial_days * 86400 * 1000);

      await c.query(
        `INSERT INTO control.tenants (id, code, name, country_code, billing_currency, terms_version, onboarding_idempotency_key, status, entitlement_revision)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'trial', 1)`,
        [tenantId, code, input.name, input.countryCode || 'SA', input.billingCurrency || 'USD', input.termsVersion || '2026-12-v1', input.onboardingKey],
      );

      await c.query(
        `INSERT INTO control.contracts (id, tenant_id, plan_version_id, billing_currency, billing_interval, contracted_price, status, trial_ends_at, current_period_start, current_period_end, revision)
         VALUES ($1, $2, $3, $4, 'monthly', $5, 'trial', $6, $7, $6, 1)`,
        [contractId, tenantId, pv.id, input.billingCurrency || 'USD', pv.amount, trialEnd.toISOString(), now.toISOString()],
      );

      await c.query(
        `INSERT INTO control.subscription_states (id, tenant_id, contract_id, previous_state, new_state, reason, actor_id)
         VALUES ($1, $2, $3, NULL, 'trial', 'Tenant onboarding trial activation', $4)`,
        [crypto.randomUUID(), tenantId, contractId, actor.userId],
      );

      await c.query(
        `INSERT INTO control.entitlement_snapshots (id, tenant_id, source_contract_id, revision, modules, features)
         VALUES ($1, $2, $3, 1, $4::jsonb, $5::jsonb)`,
        [crypto.randomUUID(), tenantId, contractId, JSON.stringify(pv.included_modules), JSON.stringify(pv.included_features)],
      );

      for (const [rk, lim] of Object.entries(pv.quotas || {})) {
        const initialUsed = rk === 'internal_user' || rk === 'legal_entity' || rk === 'branch' ? 1 : 0;
        await c.query(
          `INSERT INTO control.quota_buckets (tenant_id, resource_key, limit_value, used_value, reserved_value)
           VALUES ($1, $2, $3, $4, 0)`,
          [tenantId, rk, lim, initialUsed],
        );
      }

      // Create or reuse owner user
      const email = input.ownerEmail.trim().toLowerCase();
      let ownerId: string;
      const existingUser = await c.query<{ id: string }>('SELECT id FROM control.users WHERE LOWER(email) = $1', [email]);
      if (existingUser.rows.length > 0) {
        ownerId = existingUser.rows[0].id;
      } else {
        ownerId = crypto.randomUUID();
        await c.query(
          `INSERT INTO control.users (id, email, full_name, password_hash, status)
           VALUES ($1, $2, $3, $4, 'active')`,
          [ownerId, email, input.ownerName || 'Tenant Owner', hashPassword(input.ownerPassword || 'DemoPass123!')],
        );
      }

      return {
        created: true,
        tenant: { id: tenantId, code, name: input.name, status: 'trial' },
        ownerId,
        countryCode: input.countryCode || 'SA',
        billingCurrency: input.billingCurrency || 'USD',
      };
    });

    if (result.created && result.ownerId) {
      // Provision default legal entity, branch, roles, and owner membership inside tenant RLS tx
      await this.db.withTenantTx(result.tenant.id, async (tc) => {
        const entityId = crypto.randomUUID();
        const branchId = crypto.randomUUID();
        await tc.query(
          `INSERT INTO erp.legal_entities (id, tenant_id, code, name_en, name_ar, country_code, functional_currency)
           VALUES ($1, $2, 'HQ', $3, $3, $4, $5)`,
          [entityId, result.tenant.id, input.name, result.countryCode, result.billingCurrency],
        );
        await tc.query(
          `INSERT INTO erp.branches (id, tenant_id, legal_entity_id, code, name_en, name_ar)
           VALUES ($1, $2, $3, 'MAIN', 'Main Branch', 'الفرع الرئيسي')`,
          [branchId, result.tenant.id, entityId],
        );

        let ownerRoleId = '';
        for (const r of DEFAULT_TENANT_ROLES) {
          const rid = crypto.randomUUID();
          await tc.query(
            `INSERT INTO erp.tenant_roles (id, tenant_id, role_key, name_en, name_ar, is_system, permissions)
             VALUES ($1, $2, $3, $4, $5, TRUE, $6::jsonb)`,
            [rid, result.tenant.id, r.roleKey, r.nameEn, r.nameAr, JSON.stringify(r.permissions)],
          );
          if (r.roleKey === 'tenant_owner') ownerRoleId = rid;
        }

        await tc.query(
          `INSERT INTO erp.tenant_memberships (id, tenant_id, user_id, role_id, seat_class, status)
           VALUES ($1, $2, $3, $4, 'internal_user', 'active')`,
          [crypto.randomUUID(), result.tenant.id, result.ownerId, ownerRoleId],
        );
      });

      await this.policy.recordControlAudit({
        tenantId: result.tenant.id,
        actualActorId: actor.userId,
        action: 'tenant.onboarded',
        resourceType: 'tenant',
        resourceId: result.tenant.id,
        summary: { code, planCode: input.planCode },
        correlationId: actor.correlationId,
      });
    }

    return result;
  }

  /**
   * Preview package or module change with dependency & capacity conflict detection (BRD PKG 002 / ENT 002 / ENT 003 / AT02).
   */
  async previewSubscriptionChange(
    contractId: string,
    input: {
      disableModules?: string[];
      enableModules?: string[];
      targetPlanCode?: string;
    },
  ) {
    if (!UUID_REGEX.test(contractId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid contractId format', HttpStatus.BAD_REQUEST);
    }
    return this.db.withControlTx(async (c) => {
      const ctRes = await c.query<{
        id: string;
        tenant_id: string;
        revision: number;
        modules: string[];
        features: string[];
      }>(
        `SELECT ct.id, ct.tenant_id, ct.revision, es.modules, es.features
         FROM control.contracts ct
         JOIN control.tenants t ON t.id = ct.tenant_id
         JOIN control.entitlement_snapshots es ON es.tenant_id = t.id AND es.revision = t.entitlement_revision
         WHERE ct.id = $1`,
        [contractId],
      );
      if (ctRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Subscription contract not found', HttpStatus.NOT_FOUND);
      }
      const current = ctRes.rows[0];
      const currentModules = new Set<string>(Array.isArray(current.modules) ? current.modules : []);
      const nextModules = new Set<string>(currentModules);

      for (const m of input.enableModules || []) nextModules.add(m);
      for (const m of input.disableModules || []) nextModules.delete(m);

      const depsRes = await c.query<{ module_key: string; depends_on_module_key: string; is_optional: boolean }>(
        'SELECT module_key, depends_on_module_key, is_optional FROM control.module_dependencies WHERE is_optional = FALSE',
      );

      const dependencyConflicts: Array<{ module: string; missingDependency: string; reason: string }> = [];
      for (const activeMod of nextModules) {
        const required = depsRes.rows.filter((d) => d.module_key === activeMod);
        for (const req of required) {
          if (!nextModules.has(req.depends_on_module_key)) {
            dependencyConflicts.push({
              module: activeMod,
              missingDependency: req.depends_on_module_key,
              reason: `Active module ${activeMod} requires ${req.depends_on_module_key}`,
            });
          }
        }
      }

      const capacityConflicts: Array<{ resourceKey: string; currentUsed: number; targetLimit: number }> = [];
      if (input.targetPlanCode) {
        const pvRes = await c.query<{ quotas: Record<string, number> }>(
          `SELECT pv.quotas FROM control.plans p
           JOIN control.plan_versions pv ON pv.plan_id = p.id AND pv.is_published = TRUE
           WHERE p.code = $1 ORDER BY pv.version_number DESC LIMIT 1`,
          [input.targetPlanCode],
        );
        if (pvRes.rows.length > 0) {
          const targetQuotas = pvRes.rows[0].quotas || {};
          const currentBuckets = await c.query<{ resource_key: string; used_value: number; reserved_value: number }>(
            'SELECT resource_key, used_value, reserved_value FROM control.quota_buckets WHERE tenant_id = $1',
            [current.tenant_id],
          );
          for (const b of currentBuckets.rows) {
            const targetLim = targetQuotas[b.resource_key];
            if (typeof targetLim === 'number' && b.used_value + b.reserved_value > targetLim) {
              capacityConflicts.push({
                resourceKey: b.resource_key,
                currentUsed: b.used_value + b.reserved_value,
                targetLimit: targetLim,
              });
            }
          }
        }
      }

      const canApply = dependencyConflicts.length === 0 && capacityConflicts.length === 0;
      return {
        contractId: current.id,
        tenantId: current.tenant_id,
        currentRevision: current.revision,
        addedModules: [...nextModules].filter((m) => !currentModules.has(m)),
        removedModules: [...currentModules].filter((m) => !nextModules.has(m)),
        dependencyConflicts,
        capacityConflicts,
        canApply,
      };
    });
  }

  /**
   * Apply an approved subscription/entitlement/status change with optimistic revision check (POST /v1/control/subscriptions/{id}/changes).
   */
  async applySubscriptionChange(
    actor: ProviderActorContext,
    contractId: string,
    input: {
      expectedRevision: number;
      disableModules?: string[];
      enableModules?: string[];
      newStatus?: SubscriptionStatus;
      reason: string;
    },
  ) {
    const preview = await this.previewSubscriptionChange(contractId, {
      disableModules: input.disableModules,
      enableModules: input.enableModules,
    });

    if (preview.currentRevision !== input.expectedRevision) {
      throw new DomainException(
        'REVISION_CONFLICT',
        `Expected contract revision ${input.expectedRevision}, found ${preview.currentRevision}`,
        HttpStatus.CONFLICT,
      );
    }

    if (preview.dependencyConflicts.length > 0) {
      throw new DomainException(
        'MODULE_DEPENDENCY_CONFLICT',
        'Unsafe module change blocked due to active dependencies',
        HttpStatus.CONFLICT,
        { conflicts: preview.dependencyConflicts },
        actor.correlationId,
      );
    }

    const updated = await this.db.withControlTx(async (c) => {
      const ctRes = await c.query<{
        id: string;
        tenant_id: string;
        status: SubscriptionStatus;
        entitlement_revision: number;
        modules: string[];
        features: string[];
      }>(
        `SELECT ct.id, ct.tenant_id, t.status, t.entitlement_revision, es.modules, es.features
         FROM control.contracts ct
         JOIN control.tenants t ON t.id = ct.tenant_id
         JOIN control.entitlement_snapshots es ON es.tenant_id = t.id AND es.revision = t.entitlement_revision
         WHERE ct.id = $1`,
        [contractId],
      );
      const cur = ctRes.rows[0];
      const nextModules = new Set<string>(cur.modules);
      for (const m of input.enableModules || []) nextModules.add(m);
      for (const m of input.disableModules || []) nextModules.delete(m);

      // Recompute features for remaining modules
      const featRes = await c.query<{ feature_key: string; module_key: string }>(
        'SELECT feature_key, module_key FROM control.features',
      );
      const nextFeatures = featRes.rows
        .filter((f) => nextModules.has(f.module_key))
        .map((f) => f.feature_key);

      const newRev = cur.entitlement_revision + 1;
      const nextStatus = input.newStatus || cur.status;

      await c.query(
        'UPDATE control.entitlement_snapshots SET valid_to = NOW() WHERE tenant_id = $1 AND revision = $2',
        [cur.tenant_id, cur.entitlement_revision],
      );
      await c.query(
        `INSERT INTO control.entitlement_snapshots (id, tenant_id, source_contract_id, revision, modules, features)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)`,
        [crypto.randomUUID(), cur.tenant_id, cur.id, newRev, JSON.stringify([...nextModules]), JSON.stringify(nextFeatures)],
      );
      await c.query(
        'UPDATE control.tenants SET status = $1, entitlement_revision = $2, updated_at = NOW() WHERE id = $3',
        [nextStatus, newRev, cur.tenant_id],
      );
      await c.query(
        'UPDATE control.contracts SET status = $1, revision = revision + 1, updated_at = NOW() WHERE id = $2',
        [nextStatus, cur.id],
      );

      if (input.newStatus && input.newStatus !== cur.status) {
        await c.query(
          `INSERT INTO control.subscription_states (id, tenant_id, contract_id, previous_state, new_state, reason, actor_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [crypto.randomUUID(), cur.tenant_id, cur.id, cur.status, nextStatus, input.reason || 'Provider change', actor.userId],
        );
      }

      return { tenantId: cur.tenant_id, newRevision: newRev, status: nextStatus, modules: [...nextModules] };
    });

    // Immediate cache invalidation (ENT 004: <= 60s SLA)
    this.policy.invalidateTenantCache(updated.tenantId);

    await this.policy.recordControlAudit({
      tenantId: updated.tenantId,
      actualActorId: actor.userId,
      action: 'subscription.changed',
      resourceType: 'contract',
      resourceId: contractId,
      summary: { ...updated, reason: input.reason },
      reason: input.reason,
      correlationId: actor.correlationId,
    });

    return updated;
  }

  async createSupportGrant(
    actor: ProviderActorContext,
    input: {
      tenantId: string;
      providerUserId: string;
      reason: string;
      permissionScope: string[];
      ttlMinutes?: number;
      readOnly?: boolean;
    },
  ) {
    if (!input.tenantId || !input.providerUserId || !input.reason) {
      throw new DomainException('VALIDATION_ERROR', 'tenantId, providerUserId, and reason are required', HttpStatus.BAD_REQUEST);
    }
    const ttlMin = Math.min(Math.max(input.ttlMinutes ?? 30, 1), 240);
    const expiresAt = new Date(Date.now() + ttlMin * 60_000).toISOString();
    const id = crypto.randomUUID();
    const readOnly = input.readOnly !== undefined ? input.readOnly : true;

    await this.db.withControlTx(async (c) => {
      await c.query(
        `INSERT INTO control.support_grants (id, tenant_id, provider_user_id, approved_by_user_id, reason, permission_scope, read_only, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`,
        [id, input.tenantId, input.providerUserId, actor.userId, input.reason, JSON.stringify(input.permissionScope || ['org.read', 'audit.read']), readOnly, expiresAt],
      );
    });

    await this.policy.recordControlAudit({
      tenantId: input.tenantId,
      actualActorId: actor.userId,
      supportGrantId: id,
      action: 'support_grant.created',
      resourceType: 'support_grant',
      resourceId: id,
      summary: { providerUserId: input.providerUserId, readOnly, expiresAt },
      reason: input.reason,
      correlationId: actor.correlationId,
    });

    return { id, tenantId: input.tenantId, readOnly, expiresAt };
  }

  async revokeSupportGrant(actor: ProviderActorContext, grantId: string) {
    await this.db.withControlTx(async (c) => {
      await c.query('UPDATE control.support_grants SET revoked_at = NOW() WHERE id = $1', [grantId]);
    });
    await this.policy.recordControlAudit({
      actualActorId: actor.userId,
      supportGrantId: grantId,
      action: 'support_grant.revoked',
      resourceType: 'support_grant',
      resourceId: grantId,
      correlationId: actor.correlationId,
    });
    return { id: grantId, status: 'revoked' };
  }

  async getAuditLog() {
    return this.db.withControlTx(async (c) => {
      const res = await c.query(
        'SELECT id, tenant_id, actual_actor_id, effective_actor_id, support_grant_id, action, resource_type, resource_id, summary, reason, correlation_id, occurred_at FROM control.audit_events ORDER BY occurred_at DESC LIMIT 50',
      );
      return { events: res.rows };
    });
  }
}
