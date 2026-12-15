import { Inject, Injectable, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../../db/database.service';
import { DomainException } from '../../common/errors';
import { formatMicrosToDecimal, parseDecimalToMicros } from '../billing/billing.service';
import { PostingService } from '../finance/posting.service';
import { InventoryService } from '../inventory/inventory.service';
import { TenantActorContext } from '../policy/policy.service';

const SCALE = 1_000_000n;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class SpecialistService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(PostingService) private readonly posting: PostingService,
    @Inject(InventoryService) private readonly inventory: InventoryService,
  ) {}

  // ============================================================
  // M06 PAYROLL — COUNTRY-PACK VALIDATED & SEPARATE APPROVAL (FLOW 004)
  // ============================================================

  async preparePayrollRun(
    actor: TenantActorContext,
    input: { legalEntityId: string; countryPackId: string; periodLabel: string; currency: string },
  ) {
    if (!UUID_REGEX.test(input.legalEntityId || '') || !UUID_REGEX.test(input.countryPackId || '') || !input.periodLabel?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'Valid legalEntityId, countryPackId, and periodLabel are required', HttpStatus.BAD_REQUEST);
    }

    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const packRes = await tc.query<{
        id: string;
        pack_key: string;
        is_validated: boolean;
        social_contrib_pct: string;
        tax_rate_pct: string;
      }>('SELECT id, pack_key, is_validated, social_contrib_pct, tax_rate_pct FROM erp.country_packs WHERE id = $1', [input.countryPackId]);
      if (packRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Country pack not found', HttpStatus.NOT_FOUND);
      }
      const pack = packRes.rows[0];
      if (!pack.is_validated) {
        throw new DomainException(
          'APPROVAL_REQUIRED',
          `Country pack ${pack.pack_key} is not advisor-validated; statutory payroll activation is blocked`,
          HttpStatus.CONFLICT,
        );
      }

      const emps = await tc.query<{ id: string; base_salary: string }>(
        'SELECT id, base_salary FROM erp.employee_records WHERE legal_entity_id = $1 ORDER BY employee_code ASC',
        [input.legalEntityId],
      );
      if (emps.rows.length === 0) {
        throw new DomainException('VALIDATION_ERROR', 'No employees found in legal entity for payroll run', HttpStatus.BAD_REQUEST);
      }

      const socialPctMicros = parseDecimalToMicros(pack.social_contrib_pct);
      const taxPctMicros = parseDecimalToMicros(pack.tax_rate_pct);
      const hundredScale = 100n * SCALE;

      let totalGross = 0n;
      let totalDeductions = 0n;
      let totalNet = 0n;

      const slips = emps.rows.map((e) => {
        const gross = parseDecimalToMicros(e.base_salary);
        const social = (gross * socialPctMicros) / hundredScale;
        const tax = (gross * taxPctMicros) / hundredScale;
        const net = gross - social - tax;
        totalGross += gross;
        totalDeductions += social + tax;
        totalNet += net;
        return {
          id: crypto.randomUUID(),
          employeeId: e.id,
          gross: formatMicrosToDecimal(gross),
          social: formatMicrosToDecimal(social),
          tax: formatMicrosToDecimal(tax),
          net: formatMicrosToDecimal(net),
        };
      });

      const runId = crypto.randomUUID();
      await tc.query(
        `INSERT INTO erp.payroll_runs (id, tenant_id, legal_entity_id, country_pack_id, period_label, currency, status, total_gross, total_deductions, total_net, prepared_by)
         VALUES ($1, $2, $3, $4, $5, $6, 'draft', $7, $8, $9, $10)`,
        [
          runId,
          actor.tenantId,
          input.legalEntityId,
          pack.id,
          input.periodLabel.trim(),
          input.currency || 'AED',
          formatMicrosToDecimal(totalGross),
          formatMicrosToDecimal(totalDeductions),
          formatMicrosToDecimal(totalNet),
          actor.userId,
        ],
      );

      for (const s of slips) {
        await tc.query(
          `INSERT INTO erp.payslips (id, tenant_id, payroll_run_id, employee_id, gross_pay, social_deduction, tax_deduction, net_pay)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [s.id, actor.tenantId, runId, s.employeeId, s.gross, s.social, s.tax, s.net],
        );
      }

      return {
        id: runId,
        status: 'draft',
        countryPack: pack.pack_key,
        payslipCount: slips.length,
        totalGross: formatMicrosToDecimal(totalGross),
        totalDeductions: formatMicrosToDecimal(totalDeductions),
        totalNet: formatMicrosToDecimal(totalNet),
        payslips: slips,
      };
    });
  }

  async approveAndPostPayrollRun(actor: TenantActorContext, runId: string, postingDate: string) {
    if (!UUID_REGEX.test(runId) || !/^\d{4}-\d{2}-\d{2}$/.test(postingDate || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Valid runId and postingDate (YYYY-MM-DD) are required', HttpStatus.BAD_REQUEST);
    }

    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const res = await tc.query<{
        id: string;
        legal_entity_id: string;
        period_label: string;
        currency: string;
        status: string;
        total_gross: string;
        prepared_by: string;
      }>('SELECT id, legal_entity_id, period_label, currency, status, total_gross, prepared_by FROM erp.payroll_runs WHERE id = $1 FOR UPDATE', [runId]);
      if (res.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Payroll run not found', HttpStatus.NOT_FOUND);
      }
      const run = res.rows[0];
      if (run.status !== 'draft') {
        throw new DomainException('REVISION_CONFLICT', `Payroll run already in status ${run.status}`, HttpStatus.CONFLICT);
      }
      if (run.prepared_by === actor.userId) {
        throw new DomainException('APPROVAL_REQUIRED', 'Separation of duties: payroll preparer cannot approve own payroll run', HttpStatus.FORBIDDEN);
      }

      const journal = await this.posting.postJournalInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: run.legal_entity_id,
        postingDate,
        currency: run.currency,
        description: `Payroll run posted (${run.period_label})`,
        sourceType: 'payroll_run',
        sourceId: run.id,
        postingPurpose: 'payroll_accrual',
        actorId: actor.userId,
        lines: [
          { accountCode: '5100', debit: run.total_gross, description: 'Payroll Expense' },
          { accountCode: '2200', credit: run.total_gross, description: 'Payroll Payable' },
        ],
      });

      await tc.query(
        "UPDATE erp.payroll_runs SET status = 'posted', approved_by = $1, posted_journal_id = $2 WHERE id = $3",
        [actor.userId, journal.id, run.id],
      );

      return { id: run.id, status: 'posted', journalId: journal.id, totalGross: run.total_gross };
    });
  }

  // ============================================================
  // M09 MANUFACTURING (BOM, WIP, OUTPUT/SCRAP) + M11 QUALITY HOLDS (FLOW 005)
  // ============================================================

  async createBom(
    actor: TenantActorContext,
    input: { finishedItemId: string; bomCode: string; components: Array<{ componentItemId: string; qtyPerUnit: string }> },
  ) {
    if (!UUID_REGEX.test(input.finishedItemId || '') || !input.bomCode?.trim() || !input.components?.length) {
      throw new DomainException('VALIDATION_ERROR', 'finishedItemId, bomCode, and components are required', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const bomId = crypto.randomUUID();
      await tc.query(
        `INSERT INTO erp.boms (id, tenant_id, finished_item_id, bom_code, version, status)
         VALUES ($1, $2, $3, $4, 1, 'approved')`,
        [bomId, actor.tenantId, input.finishedItemId, input.bomCode.trim()],
      );
      for (const comp of input.components) {
        if (!UUID_REGEX.test(comp.componentItemId || '')) {
          throw new DomainException('VALIDATION_ERROR', 'Invalid componentItemId', HttpStatus.BAD_REQUEST);
        }
        const qty = parseDecimalToMicros(comp.qtyPerUnit);
        if (qty <= 0n) throw new DomainException('VALIDATION_ERROR', 'Component qtyPerUnit must be > 0', HttpStatus.BAD_REQUEST);
        await tc.query(
          `INSERT INTO erp.bom_components (id, tenant_id, bom_id, component_item_id, qty_per_unit)
           VALUES ($1, $2, $3, $4, $5)`,
          [crypto.randomUUID(), actor.tenantId, bomId, comp.componentItemId, formatMicrosToDecimal(qty)],
        );
      }
      return { id: bomId, bomCode: input.bomCode.trim(), status: 'approved' };
    });
  }

  async createProductionOrder(
    actor: TenantActorContext,
    input: { legalEntityId: string; warehouseId: string; bomId: string; plannedQty: string },
  ) {
    if (!UUID_REGEX.test(input.bomId || '') || !UUID_REGEX.test(input.legalEntityId || '') || !UUID_REGEX.test(input.warehouseId || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Valid legalEntityId, warehouseId, and bomId are required', HttpStatus.BAD_REQUEST);
    }
    const planned = parseDecimalToMicros(input.plannedQty);
    if (planned <= 0n) throw new DomainException('VALIDATION_ERROR', 'plannedQty must be > 0', HttpStatus.BAD_REQUEST);

    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const bomRes = await tc.query<{ finished_item_id: string; status: string }>(
        'SELECT finished_item_id, status FROM erp.boms WHERE id = $1',
        [input.bomId],
      );
      if (bomRes.rows.length === 0 || bomRes.rows[0].status !== 'approved') {
        throw new DomainException('VALIDATION_ERROR', 'Approved BOM not found', HttpStatus.BAD_REQUEST);
      }
      const id = crypto.randomUUID();
      const orderNumber = `PROD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      await tc.query(
        `INSERT INTO erp.production_orders (id, tenant_id, legal_entity_id, warehouse_id, bom_id, finished_item_id, order_number, planned_qty, status, quality_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'planned', 'pending_qc')`,
        [id, actor.tenantId, input.legalEntityId, input.warehouseId, input.bomId, bomRes.rows[0].finished_item_id, orderNumber, formatMicrosToDecimal(planned)],
      );
      return { id, orderNumber, status: 'planned', qualityStatus: 'pending_qc' };
    });
  }

  async issueProductionMaterials(actor: TenantActorContext, prodOrderId: string, postingDate: string) {
    if (!UUID_REGEX.test(prodOrderId) || !/^\d{4}-\d{2}-\d{2}$/.test(postingDate || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Valid prodOrderId and postingDate (YYYY-MM-DD) are required', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const poRes = await tc.query<{ id: string; legal_entity_id: string; warehouse_id: string; bom_id: string; planned_qty: string; status: string }>(
        'SELECT id, legal_entity_id, warehouse_id, bom_id, planned_qty, status FROM erp.production_orders WHERE id = $1 FOR UPDATE',
        [prodOrderId],
      );
      if (poRes.rows.length === 0) throw new DomainException('NOT_FOUND', 'Production order not found', HttpStatus.NOT_FOUND);
      const po = poRes.rows[0];
      if (po.status !== 'planned') {
        throw new DomainException('REVISION_CONFLICT', `Materials already issued (status: ${po.status})`, HttpStatus.CONFLICT);
      }

      const comps = await tc.query<{ component_item_id: string; qty_per_unit: string }>(
        'SELECT component_item_id, qty_per_unit FROM erp.bom_components WHERE bom_id = $1',
        [po.bom_id],
      );
      const plannedMicros = parseDecimalToMicros(po.planned_qty);
      let totalWipMicros = 0n;

      for (const comp of comps.rows) {
        const reqQty = (plannedMicros * parseDecimalToMicros(comp.qty_per_unit)) / SCALE;
        const issue = await this.inventory.issueStockInTx(tc, {
          tenantId: actor.tenantId,
          legalEntityId: po.legal_entity_id,
          warehouseId: po.warehouse_id,
          itemId: comp.component_item_id,
          quantity: formatMicrosToDecimal(reqQty),
          currency: 'AED',
          postingDate,
          sourceType: 'production_issue',
          sourceId: crypto.randomUUID(),
          consumeReservation: false,
          actorId: actor.userId,
        });
        totalWipMicros += parseDecimalToMicros(issue.cogsAmount);
      }

      await tc.query("UPDATE erp.production_orders SET status = 'in_progress', wip_cost = $1 WHERE id = $2", [
        formatMicrosToDecimal(totalWipMicros),
        po.id,
      ]);
      return { id: po.id, status: 'in_progress', wipCost: formatMicrosToDecimal(totalWipMicros) };
    });
  }

  async completeProductionOrder(actor: TenantActorContext, prodOrderId: string, input: { outputQty: string; scrapQty: string }) {
    if (!UUID_REGEX.test(prodOrderId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid prodOrderId', HttpStatus.BAD_REQUEST);
    }
    const outMicros = parseDecimalToMicros(input.outputQty);
    const scrapMicros = parseDecimalToMicros(input.scrapQty || '0');
    if (outMicros <= 0n || scrapMicros < 0n) {
      throw new DomainException('VALIDATION_ERROR', 'outputQty must be > 0 and scrapQty >= 0', HttpStatus.BAD_REQUEST);
    }

    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const poRes = await tc.query<{ id: string; planned_qty: string; wip_cost: string; status: string }>(
        'SELECT id, planned_qty, wip_cost, status FROM erp.production_orders WHERE id = $1 FOR UPDATE',
        [prodOrderId],
      );
      if (poRes.rows.length === 0) throw new DomainException('NOT_FOUND', 'Production order not found', HttpStatus.NOT_FOUND);
      const po = poRes.rows[0];
      if (po.status !== 'in_progress') {
        throw new DomainException('REVISION_CONFLICT', `Production order must be in_progress to complete (current: ${po.status})`, HttpStatus.CONFLICT);
      }
      if (outMicros + scrapMicros > parseDecimalToMicros(po.planned_qty)) {
        throw new DomainException('VALIDATION_ERROR', 'outputQty + scrapQty exceeds plannedQty', HttpStatus.CONFLICT);
      }

      const wipMicros = parseDecimalToMicros(po.wip_cost);
      const unitCostMicros = (wipMicros * SCALE) / outMicros;

      await tc.query(
        `UPDATE erp.production_orders
         SET status = 'completed', output_qty = $1, scrap_qty = $2, unit_production_cost = $3, quality_status = 'hold'
         WHERE id = $4`,
        [formatMicrosToDecimal(outMicros), formatMicrosToDecimal(scrapMicros), formatMicrosToDecimal(unitCostMicros), po.id],
      );
      return {
        id: po.id,
        status: 'completed',
        qualityStatus: 'hold',
        outputQty: formatMicrosToDecimal(outMicros),
        scrapQty: formatMicrosToDecimal(scrapMicros),
        unitProductionCost: formatMicrosToDecimal(unitCostMicros),
      };
    });
  }

  async recordQualityCheck(
    actor: TenantActorContext,
    prodOrderId: string,
    input: { status: 'hold' | 'passed' | 'rejected'; findings: string },
  ) {
    if (!UUID_REGEX.test(prodOrderId) || !['hold', 'passed', 'rejected'].includes(input.status)) {
      throw new DomainException('VALIDATION_ERROR', 'Valid prodOrderId and status (hold|passed|rejected) are required', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const poRes = await tc.query<{ id: string; status: string }>(
        'SELECT id, status FROM erp.production_orders WHERE id = $1 FOR UPDATE',
        [prodOrderId],
      );
      if (poRes.rows.length === 0) throw new DomainException('NOT_FOUND', 'Production order not found', HttpStatus.NOT_FOUND);
      if (poRes.rows[0].status !== 'completed') {
        throw new DomainException(
          'REVISION_CONFLICT',
          `Quality check only allowed on completed production orders (current: ${poRes.rows[0].status})`,
          HttpStatus.CONFLICT,
        );
      }

      const qcId = crypto.randomUUID();
      const checkNumber = `QC-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      await tc.query(
        `INSERT INTO erp.quality_checks (id, tenant_id, production_order_id, check_number, status, inspector_id, findings)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [qcId, actor.tenantId, prodOrderId, checkNumber, input.status, actor.userId, input.findings || 'Inspection recorded'],
      );

      const nextQualityStatus = input.status === 'passed' ? 'passed' : 'hold';
      await tc.query('UPDATE erp.production_orders SET quality_status = $1 WHERE id = $2', [nextQualityStatus, prodOrderId]);
      return { id: qcId, checkNumber, status: input.status, qualityStatus: nextQualityStatus };
    });
  }

  /**
   * Release finished production batch to sellable stock — strictly blocked while Quality Hold is active (M11).
   */
  async releaseProductionToStock(actor: TenantActorContext, prodOrderId: string, postingDate: string) {
    if (!UUID_REGEX.test(prodOrderId) || !/^\d{4}-\d{2}-\d{2}$/.test(postingDate || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Valid prodOrderId and postingDate (YYYY-MM-DD) are required', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const poRes = await tc.query<{
        id: string;
        legal_entity_id: string;
        warehouse_id: string;
        finished_item_id: string;
        output_qty: string;
        unit_production_cost: string;
        status: string;
        quality_status: string;
      }>(
        'SELECT id, legal_entity_id, warehouse_id, finished_item_id, output_qty, unit_production_cost, status, quality_status FROM erp.production_orders WHERE id = $1 FOR UPDATE',
        [prodOrderId],
      );
      if (poRes.rows.length === 0) throw new DomainException('NOT_FOUND', 'Production order not found', HttpStatus.NOT_FOUND);
      const po = poRes.rows[0];
      if (po.status === 'released') {
        throw new DomainException('REVISION_CONFLICT', 'Production batch already released to stock', HttpStatus.CONFLICT);
      }
      if (po.status !== 'completed') {
        throw new DomainException('VALIDATION_ERROR', 'Production order must be completed before stock release', HttpStatus.CONFLICT);
      }
      if (po.quality_status !== 'passed') {
        throw new DomainException(
          'APPROVAL_REQUIRED',
          `Quality hold (${po.quality_status}) blocks unauthorised stock release`,
          HttpStatus.CONFLICT,
        );
      }

      const stock = await this.inventory.receiveStockInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: po.legal_entity_id,
        warehouseId: po.warehouse_id,
        itemId: po.finished_item_id,
        quantity: po.output_qty,
        unitCost: po.unit_production_cost,
        currency: 'AED',
        postingDate,
        sourceType: 'production_release',
        sourceId: po.id,
        creditAccountCode: '5000', // Clears WIP/COGS into Finished Goods Inventory
        actorId: actor.userId,
      });

      await tc.query("UPDATE erp.production_orders SET status = 'released' WHERE id = $1", [po.id]);
      return { id: po.id, status: 'released', stock };
    });
  }

  // ============================================================
  // M08 RETAIL & POS (ONLINE TRANSACTIONAL BASELINE)
  // ============================================================

  async openPosSession(actor: TenantActorContext, input: { legalEntityId: string; warehouseId: string; openingFloat: string }) {
    if (!UUID_REGEX.test(input.legalEntityId || '') || !UUID_REGEX.test(input.warehouseId || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Valid legalEntityId and warehouseId are required', HttpStatus.BAD_REQUEST);
    }
    const floatMicros = parseDecimalToMicros(input.openingFloat || '0');
    if (floatMicros < 0n) {
      throw new DomainException('VALIDATION_ERROR', 'openingFloat cannot be negative', HttpStatus.BAD_REQUEST);
    }
    const id = crypto.randomUUID();
    await this.db.withTenantTx(actor.tenantId, async (tc) => {
      await tc.query(
        `INSERT INTO erp.pos_sessions (id, tenant_id, legal_entity_id, warehouse_id, cashier_user_id, opening_float, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'open')`,
        [id, actor.tenantId, input.legalEntityId, input.warehouseId, actor.userId, formatMicrosToDecimal(floatMicros)],
      );
    });
    return { id, status: 'open', openingFloat: formatMicrosToDecimal(floatMicros) };
  }

  async recordPosSale(
    actor: TenantActorContext,
    sessionId: string,
    input: { itemId: string; quantity: string; unitPrice: string; postingDate: string },
  ) {
    if (!UUID_REGEX.test(sessionId) || !UUID_REGEX.test(input.itemId || '') || !/^\d{4}-\d{2}-\d{2}$/.test(input.postingDate || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Valid sessionId, itemId, and postingDate (YYYY-MM-DD) are required', HttpStatus.BAD_REQUEST);
    }
    const qtyMicros = parseDecimalToMicros(input.quantity);
    const priceMicros = parseDecimalToMicros(input.unitPrice);
    if (qtyMicros <= 0n || priceMicros < 0n) {
      throw new DomainException('VALIDATION_ERROR', 'POS sale quantity must be > 0 and unitPrice >= 0', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const sRes = await tc.query<{ id: string; legal_entity_id: string; warehouse_id: string; status: string; total_sales: string }>(
        'SELECT id, legal_entity_id, warehouse_id, status, total_sales FROM erp.pos_sessions WHERE id = $1 FOR UPDATE',
        [sessionId],
      );
      if (sRes.rows.length === 0 || sRes.rows[0].status !== 'open') {
        throw new DomainException('REVISION_CONFLICT', 'Open POS session not found', HttpStatus.CONFLICT);
      }
      const sess = sRes.rows[0];
      const totalMicros = (qtyMicros * priceMicros) / SCALE;
      const saleId = crypto.randomUUID();

      await this.inventory.issueStockInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: sess.legal_entity_id,
        warehouseId: sess.warehouse_id,
        itemId: input.itemId,
        quantity: input.quantity,
        currency: 'AED',
        postingDate: input.postingDate,
        sourceType: 'pos_sale',
        sourceId: saleId,
        consumeReservation: false,
        actorId: actor.userId,
      });

      const journal = await this.posting.postJournalInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: sess.legal_entity_id,
        postingDate: input.postingDate,
        currency: 'AED',
        description: `POS cash sale (${saleId})`,
        sourceType: 'pos_sale',
        sourceId: saleId,
        postingPurpose: 'pos_revenue',
        actorId: actor.userId,
        lines: [
          { accountCode: '1000', debit: formatMicrosToDecimal(totalMicros), description: 'POS Cash' },
          { accountCode: '4000', credit: formatMicrosToDecimal(totalMicros), description: 'POS Sales Revenue' },
        ],
      });

      await tc.query(
        `INSERT INTO erp.pos_sales (id, tenant_id, session_id, item_id, sale_type, quantity, unit_price, total_amount, journal_id)
         VALUES ($1, $2, $3, $4, 'sale', $5, $6, $7, $8)`,
        [saleId, actor.tenantId, sess.id, input.itemId, formatMicrosToDecimal(qtyMicros), formatMicrosToDecimal(priceMicros), formatMicrosToDecimal(totalMicros), journal.id],
      );

      const nextSales = parseDecimalToMicros(sess.total_sales) + totalMicros;
      await tc.query('UPDATE erp.pos_sessions SET total_sales = $1 WHERE id = $2', [formatMicrosToDecimal(nextSales), sess.id]);
      return { id: saleId, totalAmount: formatMicrosToDecimal(totalMicros), journalId: journal.id };
    });
  }

  /**
   * Controlled POS Return linked to original sale (Stage 5 Gate: POS returns).
   */
  async recordPosReturn(
    actor: TenantActorContext,
    sessionId: string,
    input: { originalSaleId: string; quantity: string; postingDate: string },
  ) {
    if (!UUID_REGEX.test(sessionId) || !UUID_REGEX.test(input.originalSaleId || '') || !/^\d{4}-\d{2}-\d{2}$/.test(input.postingDate || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Valid sessionId, originalSaleId, and postingDate are required', HttpStatus.BAD_REQUEST);
    }
    const retQty = parseDecimalToMicros(input.quantity);
    if (retQty <= 0n) {
      throw new DomainException('VALIDATION_ERROR', 'Return quantity must be > 0', HttpStatus.BAD_REQUEST);
    }

    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const sRes = await tc.query<{ id: string; legal_entity_id: string; warehouse_id: string; status: string; total_returns: string }>(
        'SELECT id, legal_entity_id, warehouse_id, status, total_returns FROM erp.pos_sessions WHERE id = $1 FOR UPDATE',
        [sessionId],
      );
      if (sRes.rows.length === 0 || sRes.rows[0].status !== 'open') {
        throw new DomainException('REVISION_CONFLICT', 'Open POS session not found', HttpStatus.CONFLICT);
      }
      const sess = sRes.rows[0];

      const origRes = await tc.query<{ id: string; item_id: string; quantity: string; unit_price: string }>(
        "SELECT id, item_id, quantity, unit_price FROM erp.pos_sales WHERE id = $1 AND sale_type = 'sale' FOR UPDATE",
        [input.originalSaleId],
      );
      if (origRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Original POS sale not found', HttpStatus.NOT_FOUND);
      }
      const orig = origRes.rows[0];

      const prevRet = await tc.query<{ total: string }>(
        "SELECT COALESCE(SUM(quantity), 0)::text AS total FROM erp.pos_sales WHERE original_sale_id = $1 AND sale_type = 'return'",
        [orig.id],
      );
      const returnable = parseDecimalToMicros(orig.quantity) - parseDecimalToMicros(prevRet.rows[0].total);
      if (retQty > returnable) {
        throw new DomainException('VALIDATION_ERROR', 'POS return quantity exceeds remaining sold quantity', HttpStatus.CONFLICT);
      }

      const balRes = await tc.query<{ avg_unit_cost: string }>(
        'SELECT avg_unit_cost FROM erp.stock_balances WHERE warehouse_id = $1 AND item_id = $2',
        [sess.warehouse_id, orig.item_id],
      );
      const unitCost = balRes.rows[0]?.avg_unit_cost || '0';
      const returnId = crypto.randomUUID();
      const refundMicros = (retQty * parseDecimalToMicros(orig.unit_price)) / SCALE;

      await this.inventory.receiveStockInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: sess.legal_entity_id,
        warehouseId: sess.warehouse_id,
        itemId: orig.item_id,
        quantity: formatMicrosToDecimal(retQty),
        unitCost,
        currency: 'AED',
        postingDate: input.postingDate,
        sourceType: 'pos_return',
        sourceId: returnId,
        creditAccountCode: '5000',
        actorId: actor.userId,
      });

      const journal = await this.posting.postJournalInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: sess.legal_entity_id,
        postingDate: input.postingDate,
        currency: 'AED',
        description: `POS cash return (${returnId})`,
        sourceType: 'pos_return',
        sourceId: returnId,
        postingPurpose: 'pos_return_refund',
        actorId: actor.userId,
        lines: [
          { accountCode: '4000', debit: formatMicrosToDecimal(refundMicros), description: 'POS Sales Return' },
          { accountCode: '1000', credit: formatMicrosToDecimal(refundMicros), description: 'POS Cash Refund' },
        ],
      });

      await tc.query(
        `INSERT INTO erp.pos_sales (id, tenant_id, session_id, item_id, sale_type, original_sale_id, quantity, unit_price, total_amount, journal_id)
         VALUES ($1, $2, $3, $4, 'return', $5, $6, $7, $8, $9)`,
        [returnId, actor.tenantId, sess.id, orig.item_id, orig.id, formatMicrosToDecimal(retQty), orig.unit_price, formatMicrosToDecimal(refundMicros), journal.id],
      );

      const nextReturns = parseDecimalToMicros(sess.total_returns) + refundMicros;
      await tc.query('UPDATE erp.pos_sessions SET total_returns = $1 WHERE id = $2', [formatMicrosToDecimal(nextReturns), sess.id]);
      return { id: returnId, refundAmount: formatMicrosToDecimal(refundMicros), journalId: journal.id };
    });
  }

  async closePosSession(actor: TenantActorContext, sessionId: string, countedCash: string) {
    if (!UUID_REGEX.test(sessionId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid sessionId', HttpStatus.BAD_REQUEST);
    }
    const countedMicros = parseDecimalToMicros(countedCash);
    if (countedMicros < 0n) {
      throw new DomainException('VALIDATION_ERROR', 'countedCash cannot be negative', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const sRes = await tc.query<{ id: string; opening_float: string; total_sales: string; total_returns: string; status: string }>(
        'SELECT id, opening_float, total_sales, total_returns, status FROM erp.pos_sessions WHERE id = $1 FOR UPDATE',
        [sessionId],
      );
      if (sRes.rows.length === 0 || sRes.rows[0].status !== 'open') {
        throw new DomainException('REVISION_CONFLICT', 'Open POS session not found', HttpStatus.CONFLICT);
      }
      const sess = sRes.rows[0];
      const expectedMicros =
        parseDecimalToMicros(sess.opening_float) + parseDecimalToMicros(sess.total_sales) - parseDecimalToMicros(sess.total_returns);
      const varianceMicros = countedMicros - expectedMicros;

      await tc.query(
        "UPDATE erp.pos_sessions SET status = 'closed', counted_cash = $1, cash_variance = $2, closed_at = NOW() WHERE id = $3",
        [formatMicrosToDecimal(countedMicros), formatMicrosToDecimal(varianceMicros), sess.id],
      );
      return {
        id: sess.id,
        status: 'closed',
        expectedCash: formatMicrosToDecimal(expectedMicros),
        countedCash: formatMicrosToDecimal(countedMicros),
        cashVariance: formatMicrosToDecimal(varianceMicros),
      };
    });
  }
}
