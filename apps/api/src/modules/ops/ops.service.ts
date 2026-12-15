import { Inject, Injectable, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../../db/database.service';
import { DomainException } from '../../common/errors';
import { formatMicrosToDecimal, parseDecimalToMicros } from '../billing/billing.service';
import { PostingService } from '../finance/posting.service';
import { TenantActorContext } from '../policy/policy.service';

const SCALE = 1_000_000n;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class OpsService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(PostingService) private readonly posting: PostingService,
  ) {}

  // ============================================================
  // M05 HUMAN RESOURCES — LEAVE REQUESTS
  // ============================================================

  async submitLeaveRequest(
    actor: TenantActorContext,
    input: { employeeId: string; leaveType: 'annual' | 'sick' | 'unpaid' | 'emergency'; startDate: string; endDate: string; reason?: string },
  ) {
    if (!UUID_REGEX.test(input.employeeId || '') || !/^\d{4}-\d{2}-\d{2}$/.test(input.startDate || '') || !/^\d{4}-\d{2}-\d{2}$/.test(input.endDate || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Valid employeeId, startDate, and endDate (YYYY-MM-DD) are required', HttpStatus.BAD_REQUEST);
    }
    if (!['annual', 'sick', 'unpaid', 'emergency'].includes(input.leaveType)) {
      throw new DomainException('VALIDATION_ERROR', `Invalid leaveType: ${input.leaveType}`, HttpStatus.BAD_REQUEST);
    }
    if (input.endDate < input.startDate) {
      throw new DomainException('VALIDATION_ERROR', 'endDate cannot be earlier than startDate', HttpStatus.BAD_REQUEST);
    }
    const id = crypto.randomUUID();
    await this.db.withTenantTx(actor.tenantId, async (tc) => {
      await tc.query(
        `INSERT INTO erp.leave_requests (id, tenant_id, employee_id, requested_by_user_id, leave_type, start_date, end_date, status, reason)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'submitted', $8)`,
        [id, actor.tenantId, input.employeeId, actor.userId, input.leaveType, input.startDate, input.endDate, input.reason || null],
      );
    });
    return { id, status: 'submitted', leaveType: input.leaveType };
  }

  async approveLeaveRequest(actor: TenantActorContext, leaveId: string) {
    if (!UUID_REGEX.test(leaveId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid leaveId', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const res = await tc.query<{ id: string; requested_by_user_id: string; status: string }>(
        'SELECT id, requested_by_user_id, status FROM erp.leave_requests WHERE id = $1 FOR UPDATE',
        [leaveId],
      );
      if (res.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Leave request not found', HttpStatus.NOT_FOUND);
      }
      const lr = res.rows[0];
      if (lr.status !== 'submitted') {
        throw new DomainException('REVISION_CONFLICT', `Leave request already in status ${lr.status}`, HttpStatus.CONFLICT);
      }
      if (lr.requested_by_user_id === actor.userId) {
        throw new DomainException('APPROVAL_REQUIRED', 'Separation of duties: requester cannot approve own leave request', HttpStatus.FORBIDDEN);
      }
      await tc.query("UPDATE erp.leave_requests SET status = 'approved', approved_by_user_id = $1 WHERE id = $2", [actor.userId, lr.id]);
      return { id: lr.id, status: 'approved' };
    });
  }

  // ============================================================
  // M07 PROJECTS & SERVICES — TIME APPROVAL & NO-DUPLICATE BILLING (FLOW 006)
  // ============================================================

  async createProject(
    actor: TenantActorContext,
    input: { legalEntityId: string; customerPartyId?: string; code: string; nameEn: string; nameAr: string; currency: string; budgetAmount: string },
  ) {
    if (!UUID_REGEX.test(input.legalEntityId || '') || !input.code?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'Valid legalEntityId and project code are required', HttpStatus.BAD_REQUEST);
    }
    if (input.customerPartyId && !UUID_REGEX.test(input.customerPartyId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid customerPartyId', HttpStatus.BAD_REQUEST);
    }
    const budgetMicros = parseDecimalToMicros(input.budgetAmount || '0');
    const id = crypto.randomUUID();
    await this.db.withTenantTx(actor.tenantId, async (tc) => {
      await tc.query(
        `INSERT INTO erp.projects (id, tenant_id, legal_entity_id, customer_party_id, code, name_en, name_ar, currency, budget_amount, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active')`,
        [id, actor.tenantId, input.legalEntityId, input.customerPartyId || null, input.code.trim(), input.nameEn, input.nameAr || input.nameEn, input.currency || 'AED', formatMicrosToDecimal(budgetMicros)],
      );
    });
    return { id, code: input.code.trim(), status: 'active' };
  }

  async submitTimesheet(
    actor: TenantActorContext,
    input: { projectId: string; employeeId: string; workDate: string; hours: string; billableRate: string; description: string },
  ) {
    if (!UUID_REGEX.test(input.projectId || '') || !UUID_REGEX.test(input.employeeId || '') || !/^\d{4}-\d{2}-\d{2}$/.test(input.workDate || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Valid projectId, employeeId, and workDate are required', HttpStatus.BAD_REQUEST);
    }
    const hoursMicros = parseDecimalToMicros(input.hours);
    const rateMicros = parseDecimalToMicros(input.billableRate);
    if (hoursMicros <= 0n || rateMicros < 0n) {
      throw new DomainException('VALIDATION_ERROR', 'hours must be > 0 and billableRate >= 0', HttpStatus.BAD_REQUEST);
    }
    const amountMicros = (hoursMicros * rateMicros) / SCALE;
    const id = crypto.randomUUID();

    await this.db.withTenantTx(actor.tenantId, async (tc) => {
      await tc.query(
        `INSERT INTO erp.timesheets (id, tenant_id, project_id, employee_id, work_date, hours, billable_rate, billable_amount, description, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'submitted')`,
        [
          id,
          actor.tenantId,
          input.projectId,
          input.employeeId,
          input.workDate,
          formatMicrosToDecimal(hoursMicros),
          formatMicrosToDecimal(rateMicros),
          formatMicrosToDecimal(amountMicros),
          input.description || 'Project work',
        ],
      );
    });
    return { id, status: 'submitted', billableAmount: formatMicrosToDecimal(amountMicros) };
  }

  async approveTimesheet(actor: TenantActorContext, timesheetId: string) {
    if (!UUID_REGEX.test(timesheetId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid timesheetId', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const res = await tc.query<{ id: string; status: string }>(
        'SELECT id, status FROM erp.timesheets WHERE id = $1 FOR UPDATE',
        [timesheetId],
      );
      if (res.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Timesheet not found', HttpStatus.NOT_FOUND);
      }
      if (res.rows[0].status !== 'submitted') {
        throw new DomainException('REVISION_CONFLICT', `Timesheet already in status ${res.rows[0].status}`, HttpStatus.CONFLICT);
      }
      await tc.query("UPDATE erp.timesheets SET status = 'approved', approved_by = $1 WHERE id = $2", [actor.userId, timesheetId]);
      return { id: timesheetId, status: 'approved' };
    });
  }

  /**
   * Bill approved timesheet atomically & prevent duplicate billing (FLOW 006).
   */
  async billTimesheet(actor: TenantActorContext, timesheetId: string, postingDate: string) {
    if (!UUID_REGEX.test(timesheetId) || !/^\d{4}-\d{2}-\d{2}$/.test(postingDate || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Valid timesheetId and postingDate (YYYY-MM-DD) are required', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const res = await tc.query<{
        id: string;
        project_id: string;
        billable_amount: string;
        status: string;
        legal_entity_id: string;
        currency: string;
      }>(
        `SELECT t.id, t.project_id, t.billable_amount, t.status, p.legal_entity_id, p.currency
         FROM erp.timesheets t
         JOIN erp.projects p ON p.tenant_id = t.tenant_id AND p.id = t.project_id
         WHERE t.id = $1 FOR UPDATE`,
        [timesheetId],
      );
      if (res.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Timesheet not found', HttpStatus.NOT_FOUND);
      }
      const ts = res.rows[0];
      if (ts.status === 'billed') {
        throw new DomainException('REVISION_CONFLICT', 'Timesheet has already been billed (duplicate billing blocked)', HttpStatus.CONFLICT);
      }
      if (ts.status !== 'approved') {
        throw new DomainException('APPROVAL_REQUIRED', 'Timesheet must be approved before billing', HttpStatus.CONFLICT);
      }

      const journal = await this.posting.postJournalInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: ts.legal_entity_id,
        postingDate,
        currency: ts.currency,
        description: `Project timesheet billing (${ts.id})`,
        sourceType: 'timesheet_billing',
        sourceId: ts.id,
        postingPurpose: 'project_billing',
        actorId: actor.userId,
        lines: [
          { accountCode: '1100', debit: ts.billable_amount, description: 'Project AR' },
          { accountCode: '4000', credit: ts.billable_amount, description: 'Project Service Revenue' },
        ],
      });

      await tc.query("UPDATE erp.timesheets SET status = 'billed', billed_journal_id = $1 WHERE id = $2", [journal.id, ts.id]);
      return { id: ts.id, status: 'billed', billableAmount: ts.billable_amount, journalId: journal.id };
    });
  }

  // ============================================================
  // M10 ASSETS & MAINTENANCE
  // ============================================================

  async createEquipmentAsset(
    actor: TenantActorContext,
    input: { legalEntityId: string; assetCode: string; nameEn: string; nameAr?: string; serialNumber?: string; preventiveIntervalDays?: number },
  ) {
    if (!UUID_REGEX.test(input.legalEntityId || '') || !input.assetCode?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'Valid legalEntityId and assetCode are required', HttpStatus.BAD_REQUEST);
    }
    const id = crypto.randomUUID();
    await this.db.withTenantTx(actor.tenantId, async (tc) => {
      await tc.query(
        `INSERT INTO erp.equipment_assets (id, tenant_id, legal_entity_id, asset_code, name_en, name_ar, serial_number, preventive_interval_days, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'operational')`,
        [id, actor.tenantId, input.legalEntityId, input.assetCode.trim(), input.nameEn, input.nameAr || input.nameEn, input.serialNumber || null, input.preventiveIntervalDays || 90],
      );
    });
    return { id, assetCode: input.assetCode.trim(), status: 'operational' };
  }

  async createMaintenanceWorkOrder(
    actor: TenantActorContext,
    input: { assetId: string; woType: 'preventive' | 'breakdown'; description: string },
  ) {
    if (!UUID_REGEX.test(input.assetId || '') || !input.description?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'Valid assetId and description are required', HttpStatus.BAD_REQUEST);
    }
    if (!['preventive', 'breakdown'].includes(input.woType)) {
      throw new DomainException('VALIDATION_ERROR', `Invalid woType: ${input.woType}`, HttpStatus.BAD_REQUEST);
    }
    const id = crypto.randomUUID();
    const woNumber = `MWO-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    await this.db.withTenantTx(actor.tenantId, async (tc) => {
      const assetCheck = await tc.query<{ id: string }>('SELECT id FROM erp.equipment_assets WHERE id = $1', [input.assetId]);
      if (assetCheck.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Equipment asset not found', HttpStatus.NOT_FOUND);
      }
      await tc.query(
        `INSERT INTO erp.maintenance_work_orders (id, tenant_id, asset_id, wo_number, wo_type, description, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'open')`,
        [id, actor.tenantId, input.assetId, woNumber, input.woType, input.description.trim()],
      );
      await tc.query("UPDATE erp.equipment_assets SET status = 'under_maintenance' WHERE id = $1", [input.assetId]);
    });
    return { id, woNumber, status: 'open' };
  }

  async completeMaintenanceWorkOrder(
    actor: TenantActorContext,
    woId: string,
    input: { partsCost: string; laborCost: string; downtimeMinutes: number },
  ) {
    if (!UUID_REGEX.test(woId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid work order ID', HttpStatus.BAD_REQUEST);
    }
    const parts = formatMicrosToDecimal(parseDecimalToMicros(input.partsCost || '0'));
    const labor = formatMicrosToDecimal(parseDecimalToMicros(input.laborCost || '0'));
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const existing = await tc.query<{ id: string; asset_id: string; status: string }>(
        'SELECT id, asset_id, status FROM erp.maintenance_work_orders WHERE id = $1 FOR UPDATE',
        [woId],
      );
      if (existing.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Maintenance work order not found', HttpStatus.NOT_FOUND);
      }
      if (existing.rows[0].status === 'completed') {
        throw new DomainException('REVISION_CONFLICT', 'Maintenance work order is already completed', HttpStatus.CONFLICT);
      }
      await tc.query(
        `UPDATE erp.maintenance_work_orders
         SET status = 'completed', parts_cost = $1, labor_cost = $2, downtime_minutes = $3, completed_at = NOW()
         WHERE id = $4`,
        [parts, labor, Math.max(0, Number(input.downtimeMinutes || 0)), woId],
      );
      await tc.query("UPDATE erp.equipment_assets SET status = 'operational' WHERE id = $1", [existing.rows[0].asset_id]);
      return { id: woId, status: 'completed', partsCost: parts, laborCost: labor, downtimeMinutes: input.downtimeMinutes };
    });
  }

  // ============================================================
  // M12 PORTALS (POR 001 CUSTOMER, POR 002 SUPPLIER) & SUP 001
  // ============================================================

  async getPortalCustomerOrders(actor: TenantActorContext) {
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const pa = await tc.query<{ party_id: string; portal_type: string }>(
        "SELECT party_id, portal_type FROM erp.portal_accounts WHERE user_id = $1 AND portal_type = 'customer' AND verified = TRUE",
        [actor.userId],
      );
      if (pa.rows.length === 0) {
        throw new DomainException('ACCESS_DENIED', 'No verified customer portal binding for this account', HttpStatus.FORBIDDEN);
      }
      const orders = await tc.query(
        'SELECT id, order_number, currency, status, total_amount, created_at FROM erp.sales_orders WHERE party_id = $1 ORDER BY created_at DESC',
        [pa.rows[0].party_id],
      );
      return { partyId: pa.rows[0].party_id, orders: orders.rows };
    });
  }

  async submitPortalClaim(actor: TenantActorContext, input: { salesOrderId: string; reason: string }) {
    if (!UUID_REGEX.test(input.salesOrderId || '') || !input.reason?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'Valid salesOrderId and reason are required', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const pa = await tc.query<{ party_id: string }>(
        "SELECT party_id FROM erp.portal_accounts WHERE user_id = $1 AND portal_type = 'customer' AND verified = TRUE",
        [actor.userId],
      );
      if (pa.rows.length === 0) {
        throw new DomainException('ACCESS_DENIED', 'No verified customer portal binding', HttpStatus.FORBIDDEN);
      }
      const partyId = pa.rows[0].party_id;

      // Verify sales order belongs strictly to this customer party (POR 001)
      const so = await tc.query<{ id: string }>(
        'SELECT id FROM erp.sales_orders WHERE id = $1 AND party_id = $2',
        [input.salesOrderId, partyId],
      );
      if (so.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Order not found for your account', HttpStatus.NOT_FOUND);
      }

      const id = crypto.randomUUID();
      const claimNumber = `CLM-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      await tc.query(
        `INSERT INTO erp.customer_claims (id, tenant_id, party_id, sales_order_id, claim_number, reason, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'submitted')`,
        [id, actor.tenantId, partyId, input.salesOrderId, claimNumber, input.reason.trim()],
      );
      return { id, claimNumber, status: 'submitted' };
    });
  }

  async reviewCustomerClaim(
    actor: TenantActorContext,
    claimId: string,
    input: { status: 'under_review' | 'approved' | 'rejected' | 'settled'; internalDecisionNotes: string; publicResolutionNote?: string },
  ) {
    if (!UUID_REGEX.test(claimId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid claimId', HttpStatus.BAD_REQUEST);
    }
    if (!['under_review', 'approved', 'rejected', 'settled'].includes(input.status)) {
      throw new DomainException('VALIDATION_ERROR', `Invalid claim status: ${input.status}`, HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const existing = await tc.query<{ id: string; status: string }>(
        'SELECT id, status FROM erp.customer_claims WHERE id = $1 FOR UPDATE',
        [claimId],
      );
      if (existing.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Claim not found', HttpStatus.NOT_FOUND);
      }
      if (existing.rows[0].status === 'settled') {
        throw new DomainException('REVISION_CONFLICT', 'Settled claims are immutable', HttpStatus.CONFLICT);
      }
      await tc.query(
        `UPDATE erp.customer_claims
         SET status = $1, internal_decision_notes = $2, public_resolution_note = $3
         WHERE id = $4`,
        [input.status, input.internalDecisionNotes, input.publicResolutionNote || null, claimId],
      );
      return { id: claimId, status: input.status };
    });
  }

  /**
   * Portal claim list: strips internal_decision_notes on server serializer (POR 001).
   */
  async getPortalClaims(actor: TenantActorContext) {
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const pa = await tc.query<{ party_id: string }>(
        "SELECT party_id FROM erp.portal_accounts WHERE user_id = $1 AND portal_type = 'customer' AND verified = TRUE",
        [actor.userId],
      );
      if (pa.rows.length === 0) {
        throw new DomainException('ACCESS_DENIED', 'No verified customer portal binding', HttpStatus.FORBIDDEN);
      }
      const claims = await tc.query(
        `SELECT id, claim_number, sales_order_id, reason, status, public_resolution_note, created_at
         FROM erp.customer_claims WHERE party_id = $1 ORDER BY created_at DESC`,
        [pa.rows[0].party_id],
      );
      return { claims: claims.rows };
    });
  }

  async getPortalSupplierOrders(actor: TenantActorContext) {
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const pa = await tc.query<{ party_id: string }>(
        "SELECT party_id FROM erp.portal_accounts WHERE user_id = $1 AND portal_type = 'supplier' AND verified = TRUE",
        [actor.userId],
      );
      if (pa.rows.length === 0) {
        throw new DomainException('ACCESS_DENIED', 'No verified supplier portal binding for this account', HttpStatus.FORBIDDEN);
      }
      const partyId = pa.rows[0].party_id;
      const pos = await tc.query(
        'SELECT id, po_number, currency, status, total_amount, created_at FROM erp.purchase_orders WHERE party_id = $1 ORDER BY created_at DESC',
        [partyId],
      );
      const bills = await tc.query(
        'SELECT id, bill_number, currency, total_amount, match_status, payment_status, created_at FROM erp.supplier_bills WHERE party_id = $1 ORDER BY created_at DESC',
        [partyId],
      );
      return { partyId, purchaseOrders: pos.rows, supplierBills: bills.rows };
    });
  }

  async createSupportTicket(
    actor: TenantActorContext,
    input: { queueType: 'provider_commercial' | 'tenant_customer_claim'; category: string; severity: 'low' | 'medium' | 'high' | 'critical'; subject: string },
  ) {
    if (!['provider_commercial', 'tenant_customer_claim'].includes(input.queueType)) {
      throw new DomainException('VALIDATION_ERROR', `Invalid queueType: ${input.queueType}`, HttpStatus.BAD_REQUEST);
    }
    if (!['low', 'medium', 'high', 'critical'].includes(input.severity)) {
      throw new DomainException('VALIDATION_ERROR', `Invalid severity: ${input.severity}`, HttpStatus.BAD_REQUEST);
    }
    if (!input.category?.trim() || !input.subject?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'category and subject are required', HttpStatus.BAD_REQUEST);
    }
    const slaHours = input.severity === 'critical' ? 4 : input.severity === 'high' ? 8 : 24;
    const slaDueAt = new Date(Date.now() + slaHours * 3600_000).toISOString();
    const id = crypto.randomUUID();
    await this.db.withTenantTx(actor.tenantId, async (tc) => {
      await tc.query(
        `INSERT INTO erp.support_tickets (id, tenant_id, queue_type, category, severity, subject, status, sla_due_at, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, 'open', $7, $8)`,
        [id, actor.tenantId, input.queueType, input.category, input.severity, input.subject, slaDueAt, actor.userId],
      );
    });
    return { id, queueType: input.queueType, severity: input.severity, status: 'open', slaDueAt };
  }
}
