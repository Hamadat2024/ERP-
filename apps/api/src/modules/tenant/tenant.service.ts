import { Inject, Injectable, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import { CapabilitiesResponse, SeatClass } from '@erp-plus/shared';
import { DatabaseService } from '../../db/database.service';
import { DomainException } from '../../common/errors';
import { EmployeeRow, PolicyService, TenantActorContext } from '../policy/policy.service';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class TenantService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(PolicyService) private readonly policy: PolicyService,
  ) {}

  async getCapabilities(actor: TenantActorContext): Promise<CapabilitiesResponse> {
    const quotas = await this.db.withControlTx(async (c) => {
      const res = await c.query<{
        resource_key: string;
        limit_value: number;
        used_value: number;
        reserved_value: number;
      }>(
        'SELECT resource_key, limit_value, used_value, reserved_value FROM control.quota_buckets WHERE tenant_id = $1 ORDER BY resource_key ASC',
        [actor.tenantId],
      );
      return res.rows.map((q) => ({
        resourceKey: q.resource_key,
        limitValue: q.limit_value,
        usedValue: q.used_value,
        reservedValue: q.reserved_value,
      }));
    });

    return {
      user: {
        id: actor.userId,
        email: actor.email,
        fullName: actor.fullName,
        audience: 'tenant',
      },
      tenant: {
        id: actor.tenantId,
        code: actor.tenantCode,
        name: actor.tenantName,
        status: actor.tenantStatus,
        planCode: actor.planCode,
        entitlementRevision: actor.entitlementRevision,
        readOnlyMode: actor.readOnlyMode,
      },
      roles: [actor.roleKey],
      permissions: actor.permissions,
      entitledModules: actor.entitledModules,
      entitledFeatures: actor.entitledFeatures,
      quotas,
      supportGrant: actor.supportGrant,
    };
  }

  async getOrganisation(actor: TenantActorContext) {
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const entities = await tc.query(
        'SELECT id, code, name_en, name_ar, country_code, functional_currency, status FROM erp.legal_entities ORDER BY code ASC',
      );
      const branches = await tc.query(
        'SELECT id, legal_entity_id, code, name_en, name_ar, status FROM erp.branches ORDER BY code ASC',
      );
      const departments = await tc.query(
        'SELECT id, legal_entity_id, code, name_en, name_ar FROM erp.departments ORDER BY code ASC',
      );
      return {
        entities: entities.rows,
        branches: branches.rows,
        departments: departments.rows,
      };
    });
  }

  /**
   * Atomic seat invitation & quota reservation (ENT 004 / AT07).
   * Uses conditional atomic UPDATE inside a transaction so concurrent invitations
   * against 1 remaining seat yield at most 1 success and consistent reserved count.
   */
  async inviteUser(
    actor: TenantActorContext,
    input: {
      email: string;
      roleKey: string;
      seatClass?: SeatClass;
      idempotencyKey: string;
    },
  ) {
    const email = (input.email || '').trim().toLowerCase();
    const seatClass: SeatClass = input.seatClass || 'internal_user';
    if (!email || !input.roleKey || !input.idempotencyKey) {
      throw new DomainException('VALIDATION_ERROR', 'email, roleKey, and idempotencyKey are required', HttpStatus.BAD_REQUEST);
    }

    const reservation = await this.db.withControlTx(async (c) => {
      // Idempotency check
      const existing = await c.query<{ id: string; status: string; expires_at: string }>(
        'SELECT id, status, expires_at FROM control.seat_reservations WHERE tenant_id = $1 AND idempotency_key = $2',
        [actor.tenantId, input.idempotencyKey],
      );
      if (existing.rows.length > 0) {
        return { created: false, reservation: existing.rows[0] };
      }

      // Release expired reservations first
      const expired = await c.query<{ id: string }>(
        `UPDATE control.seat_reservations
         SET status = 'expired'
         WHERE tenant_id = $1 AND seat_class = $2 AND status = 'reserved' AND expires_at <= NOW()
         RETURNING id`,
        [actor.tenantId, seatClass],
      );
      if (expired.rows.length > 0) {
        await c.query(
          `UPDATE control.quota_buckets
           SET reserved_value = GREATEST(reserved_value - $1, 0), updated_at = NOW()
           WHERE tenant_id = $2 AND resource_key = $3`,
          [expired.rows.length, actor.tenantId, seatClass],
        );
      }

      // Atomic conditional seat reservation (AT07)
      const updatedBucket = await c.query<{ limit_value: number; used_value: number; reserved_value: number }>(
        `UPDATE control.quota_buckets
         SET reserved_value = reserved_value + 1, updated_at = NOW()
         WHERE tenant_id = $1 AND resource_key = $2 AND (used_value + reserved_value + 1) <= limit_value
         RETURNING limit_value, used_value, reserved_value`,
        [actor.tenantId, seatClass],
      );

      if (updatedBucket.rows.length === 0) {
        throw new DomainException(
          'QUOTA_EXCEEDED',
          `No remaining ${seatClass} seats available for tenant`,
          HttpStatus.CONFLICT,
          { resourceKey: seatClass },
          actor.correlationId,
        );
      }

      const id = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
      await c.query(
        `INSERT INTO control.seat_reservations
         (id, tenant_id, invitee_email, role_key, seat_class, idempotency_key, status, invited_by, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'reserved', $7, $8)`,
        [id, actor.tenantId, email, input.roleKey, seatClass, input.idempotencyKey, actor.userId, expiresAt],
      );

      return {
        created: true,
        reservation: { id, email, roleKey: input.roleKey, seatClass, status: 'reserved', expiresAt },
        quota: updatedBucket.rows[0],
      };
    });

    await this.policy.recordTenantAudit(actor.tenantId, {
      actualActorId: actor.userId,
      supportGrantId: actor.supportGrant?.id,
      action: 'seat.reserved',
      resourceType: 'seat_reservation',
      resourceId: reservation.reservation.id,
      summary: { email, seatClass, roleKey: input.roleKey },
      correlationId: actor.correlationId,
    });

    return reservation;
  }

  /**
   * Immediate user deactivation & session revocation (ENT 004: <= 60s SLA).
   */
  async deactivateUser(actor: TenantActorContext, targetUserId: string) {
    if (!UUID_REGEX.test(targetUserId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid userId format', HttpStatus.BAD_REQUEST, undefined, actor.correlationId);
    }
    if (targetUserId === actor.userId) {
      throw new DomainException('VALIDATION_ERROR', 'Users cannot deactivate their own active membership', HttpStatus.BAD_REQUEST, undefined, actor.correlationId);
    }
    await this.db.withTenantTx(actor.tenantId, async (tc) => {
      const res = await tc.query(
        "UPDATE erp.tenant_memberships SET status = 'deactivated' WHERE tenant_id = $1 AND user_id = $2 RETURNING id",
        [actor.tenantId, targetUserId],
      );
      if (res.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'User membership not found in tenant', HttpStatus.NOT_FOUND);
      }
    });

    await this.db.withControlTx(async (c) => {
      await c.query(
        'UPDATE control.sessions SET revoked_at = NOW() WHERE user_id = $1 AND tenant_id = $2 AND revoked_at IS NULL',
        [targetUserId, actor.tenantId],
      );
    });

    await this.policy.recordTenantAudit(actor.tenantId, {
      actualActorId: actor.userId,
      action: 'user.deactivated',
      resourceType: 'tenant_membership',
      resourceId: targetUserId,
      summary: { targetUserId },
      correlationId: actor.correlationId,
    });

    return { userId: targetUserId, status: 'deactivated', sessionsRevoked: true };
  }

  /**
   * List employees with PostgreSQL RLS + server-side sensitive field masking.
   */
  async listEmployees(actor: TenantActorContext) {
    const rows = await this.db.withTenantTx(actor.tenantId, async (tc) => {
      const res = await tc.query<EmployeeRow>(
        'SELECT * FROM erp.employee_records ORDER BY employee_code ASC',
      );
      return res.rows;
    });

    return {
      employees: rows.map((r) => this.policy.serializeEmployeeRecord(r, actor.permissions)),
    };
  }

  /**
   * Get single employee by ID. RLS ensures cross-tenant IDs return 404 without leaking existence (AT04).
   */
  async getEmployeeById(actor: TenantActorContext, employeeId: string) {
    if (!UUID_REGEX.test(employeeId)) {
      throw new DomainException('NOT_FOUND', 'Record not found', HttpStatus.NOT_FOUND, undefined, actor.correlationId);
    }
    const rows = await this.db.withTenantTx(actor.tenantId, async (tc) => {
      const res = await tc.query<EmployeeRow>(
        'SELECT * FROM erp.employee_records WHERE id = $1',
        [employeeId],
      );
      return res.rows;
    });

    if (rows.length === 0) {
      throw new DomainException('NOT_FOUND', 'Record not found', HttpStatus.NOT_FOUND, undefined, actor.correlationId);
    }

    return {
      employee: this.policy.serializeEmployeeRecord(rows[0], actor.permissions),
    };
  }

  /**
   * Authorised export (POST /v1/exports) — applies server-side field policy & remains allowed in suspended mode (AT08).
   */
  async createExport(actor: TenantActorContext, dataset: string) {
    if (dataset !== 'employees') {
      throw new DomainException('VALIDATION_ERROR', 'Unsupported export dataset in Stage 1 (supported: employees)', HttpStatus.BAD_REQUEST);
    }

    const rows = await this.db.withTenantTx(actor.tenantId, async (tc) => {
      const res = await tc.query<EmployeeRow>('SELECT * FROM erp.employee_records ORDER BY employee_code ASC');
      return res.rows;
    });

    const sanitized = rows.map((r) => this.policy.serializeEmployeeRecord(r, actor.permissions));
    const exportId = crypto.randomUUID();

    await this.db.withTenantTx(actor.tenantId, async (tc) => {
      await tc.query(
        `INSERT INTO erp.export_jobs (id, tenant_id, requested_by, dataset, status, row_count, payload)
         VALUES ($1, $2, $3, $4, 'completed', $5, $6::jsonb)`,
        [exportId, actor.tenantId, actor.userId, dataset, sanitized.length, JSON.stringify(sanitized)],
      );
    });

    await this.policy.recordTenantAudit(actor.tenantId, {
      actualActorId: actor.userId,
      supportGrantId: actor.supportGrant?.id,
      action: 'export.created',
      resourceType: 'export_job',
      resourceId: exportId,
      summary: { dataset, rowCount: sanitized.length },
      correlationId: actor.correlationId,
    });

    return {
      id: exportId,
      dataset,
      status: 'completed',
      rowCount: sanitized.length,
      rows: sanitized,
    };
  }

  async getTenantAudit(actor: TenantActorContext) {
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const res = await tc.query(
        'SELECT id, actual_actor_id, effective_actor_id, support_grant_id, action, resource_type, resource_id, summary, correlation_id, occurred_at FROM erp.audit_events ORDER BY occurred_at DESC LIMIT 50',
      );
      return { events: res.rows };
    });
  }
}
