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
export class ErpCoreService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(PostingService) private readonly posting: PostingService,
    @Inject(InventoryService) private readonly inventory: InventoryService,
  ) {}

  // ============================================================
  // M02 CRM & SALES — QUOTE TO CASH (FLOW 001)
  // ============================================================

  async createSalesOrder(
    actor: TenantActorContext,
    input: {
      legalEntityId: string;
      partyId: string;
      warehouseId: string;
      currency: string;
      reserveStock?: boolean;
      lines: Array<{ itemId: string; quantity: string; unitPrice: string }>;
    },
  ) {
    if (!input.lines || input.lines.length === 0) {
      throw new DomainException('VALIDATION_ERROR', 'Sales order requires at least one line', HttpStatus.BAD_REQUEST);
    }

    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const orderId = crypto.randomUUID();
      const orderNumber = `SO-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      let totalMicros = 0n;

      const computed = input.lines.map((l) => {
        const qty = parseDecimalToMicros(l.quantity);
        const price = parseDecimalToMicros(l.unitPrice);
        if (qty <= 0n || price < 0n) {
          throw new DomainException('VALIDATION_ERROR', 'Invalid line quantity or unit price', HttpStatus.BAD_REQUEST);
        }
        const lt = (qty * price) / SCALE;
        totalMicros += lt;
        return { id: crypto.randomUUID(), itemId: l.itemId, qty, price, lineTotal: lt };
      });

      await tc.query(
        `INSERT INTO erp.sales_orders (id, tenant_id, legal_entity_id, party_id, warehouse_id, order_number, currency, status, total_amount, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'approved', $8, $9)`,
        [orderId, actor.tenantId, input.legalEntityId, input.partyId, input.warehouseId, orderNumber, input.currency || 'SAR', formatMicrosToDecimal(totalMicros), actor.userId],
      );

      for (const l of computed) {
        await tc.query(
          `INSERT INTO erp.sales_order_lines (id, tenant_id, sales_order_id, item_id, ordered_qty, unit_price, line_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [l.id, actor.tenantId, orderId, l.itemId, formatMicrosToDecimal(l.qty), formatMicrosToDecimal(l.price), formatMicrosToDecimal(l.lineTotal)],
        );
        if (input.reserveStock) {
          await this.inventory.reserveStockInTx(tc, {
            tenantId: actor.tenantId,
            warehouseId: input.warehouseId,
            itemId: l.itemId,
            quantity: formatMicrosToDecimal(l.qty),
            sourceType: 'sales_order',
            sourceId: orderId,
          });
        }
      }

      return {
        id: orderId,
        orderNumber,
        status: 'approved',
        totalAmount: formatMicrosToDecimal(totalMicros),
        reserved: Boolean(input.reserveStock),
      };
    });
  }

  /**
   * Partial or full sales delivery + invoice posting (FLOW 001):
   * Atomically updates delivered_qty, issues stock (COGS/Inventory), and posts AR/Revenue in one DB transaction.
   */
  async deliverSalesOrder(
    actor: TenantActorContext,
    salesOrderId: string,
    input: { itemId: string; quantity: string; postingDate: string; consumeReservation?: boolean },
  ) {
    if (!UUID_REGEX.test(salesOrderId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid salesOrderId', HttpStatus.BAD_REQUEST);
    }

    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const soRes = await tc.query<{ id: string; legal_entity_id: string; warehouse_id: string; currency: string }>(
        'SELECT id, legal_entity_id, warehouse_id, currency FROM erp.sales_orders WHERE id = $1 FOR UPDATE',
        [salesOrderId],
      );
      if (soRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Sales order not found', HttpStatus.NOT_FOUND);
      }
      const so = soRes.rows[0];

      const lineRes = await tc.query<{ id: string; ordered_qty: string; delivered_qty: string; unit_price: string }>(
        'SELECT id, ordered_qty, delivered_qty, unit_price FROM erp.sales_order_lines WHERE sales_order_id = $1 AND item_id = $2 FOR UPDATE',
        [salesOrderId, input.itemId],
      );
      if (lineRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Sales order line not found', HttpStatus.NOT_FOUND);
      }
      const line = lineRes.rows[0];
      const deliverQty = parseDecimalToMicros(input.quantity);
      const remaining = parseDecimalToMicros(line.ordered_qty) - parseDecimalToMicros(line.delivered_qty);
      if (deliverQty <= 0n || deliverQty > remaining) {
        throw new DomainException('VALIDATION_ERROR', 'Delivery quantity exceeds remaining open order quantity', HttpStatus.CONFLICT);
      }

      const newDelivered = parseDecimalToMicros(line.delivered_qty) + deliverQty;
      await tc.query('UPDATE erp.sales_order_lines SET delivered_qty = $1 WHERE id = $2', [
        formatMicrosToDecimal(newDelivered),
        line.id,
      ]);

      const nextStatus = newDelivered === parseDecimalToMicros(line.ordered_qty) ? 'delivered' : 'partially_delivered';
      await tc.query('UPDATE erp.sales_orders SET status = $1 WHERE id = $2', [nextStatus, so.id]);

      const deliveryId = crypto.randomUUID();
      const stockResult = await this.inventory.issueStockInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: so.legal_entity_id,
        warehouseId: so.warehouse_id,
        itemId: input.itemId,
        quantity: input.quantity,
        currency: so.currency,
        postingDate: input.postingDate,
        sourceType: 'sales_delivery',
        sourceId: deliveryId,
        consumeReservation: input.consumeReservation ?? true,
        actorId: actor.userId,
      });

      const revenueMicros = (deliverQty * parseDecimalToMicros(line.unit_price)) / SCALE;
      const revenueJournal = await this.posting.postJournalInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: so.legal_entity_id,
        postingDate: input.postingDate,
        currency: so.currency,
        description: `Sales delivery & invoice (${so.id})`,
        sourceType: 'sales_delivery',
        sourceId: deliveryId,
        postingPurpose: 'sales_revenue',
        actorId: actor.userId,
        lines: [
          { accountCode: '1100', debit: formatMicrosToDecimal(revenueMicros), description: 'Accounts Receivable' },
          { accountCode: '4000', credit: formatMicrosToDecimal(revenueMicros), description: 'Sales Revenue' },
        ],
      });

      return {
        deliveryId,
        orderStatus: nextStatus,
        deliveredQty: formatMicrosToDecimal(newDelivered),
        remainingQty: formatMicrosToDecimal(parseDecimalToMicros(line.ordered_qty) - newDelivered),
        revenueAmount: formatMicrosToDecimal(revenueMicros),
        cogsAmount: stockResult.cogsAmount,
        revenueJournalId: revenueJournal.id,
        cogsJournalId: stockResult.journal?.id,
      };
    });
  }

  /**
   * Customer return referencing delivered quantities (FLOW 001):
   * Restores stock and posts Revenue/AR reversal atomically.
   */
  async returnSalesDelivery(
    actor: TenantActorContext,
    salesOrderId: string,
    input: { itemId: string; quantity: string; postingDate: string },
  ) {
    if (!UUID_REGEX.test(salesOrderId) || !UUID_REGEX.test(input.itemId || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid salesOrderId or itemId', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const soRes = await tc.query<{ id: string; legal_entity_id: string; warehouse_id: string; currency: string }>(
        'SELECT id, legal_entity_id, warehouse_id, currency FROM erp.sales_orders WHERE id = $1 FOR UPDATE',
        [salesOrderId],
      );
      if (soRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Sales order not found', HttpStatus.NOT_FOUND);
      }
      const so = soRes.rows[0];
      const lineRes = await tc.query<{ id: string; delivered_qty: string; returned_qty: string; unit_price: string }>(
        'SELECT id, delivered_qty, returned_qty, unit_price FROM erp.sales_order_lines WHERE sales_order_id = $1 AND item_id = $2 FOR UPDATE',
        [salesOrderId, input.itemId],
      );
      if (lineRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Sales order line not found', HttpStatus.NOT_FOUND);
      }
      const line = lineRes.rows[0];
      const retQty = parseDecimalToMicros(input.quantity);
      const returnable = parseDecimalToMicros(line.delivered_qty) - parseDecimalToMicros(line.returned_qty);
      if (retQty <= 0n || retQty > returnable) {
        throw new DomainException('VALIDATION_ERROR', 'Return quantity exceeds delivered quantity', HttpStatus.CONFLICT);
      }

      const newReturned = parseDecimalToMicros(line.returned_qty) + retQty;
      await tc.query('UPDATE erp.sales_order_lines SET returned_qty = $1 WHERE id = $2', [
        formatMicrosToDecimal(newReturned),
        line.id,
      ]);

      const balRes = await tc.query<{ avg_unit_cost: string }>(
        'SELECT avg_unit_cost FROM erp.stock_balances WHERE warehouse_id = $1 AND item_id = $2',
        [so.warehouse_id, input.itemId],
      );
      const unitCost = balRes.rows[0]?.avg_unit_cost || '0';
      const returnId = crypto.randomUUID();

      await this.inventory.receiveStockInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: so.legal_entity_id,
        warehouseId: so.warehouse_id,
        itemId: input.itemId,
        quantity: input.quantity,
        unitCost,
        currency: so.currency,
        postingDate: input.postingDate,
        sourceType: 'sales_return',
        sourceId: returnId,
        creditAccountCode: '5000', // Reverses COGS
        actorId: actor.userId,
      });

      const creditMicros = (retQty * parseDecimalToMicros(line.unit_price)) / SCALE;
      const revJournal = await this.posting.postJournalInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: so.legal_entity_id,
        postingDate: input.postingDate,
        currency: so.currency,
        description: `Customer return credit (${so.id})`,
        sourceType: 'sales_return',
        sourceId: returnId,
        postingPurpose: 'sales_return_credit',
        actorId: actor.userId,
        lines: [
          { accountCode: '4000', debit: formatMicrosToDecimal(creditMicros), description: 'Sales Return Reversal' },
          { accountCode: '1100', credit: formatMicrosToDecimal(creditMicros), description: 'AR Credit' },
        ],
      });

      return {
        returnId,
        returnedQty: formatMicrosToDecimal(newReturned),
        creditAmount: formatMicrosToDecimal(creditMicros),
        journalId: revJournal.id,
      };
    });
  }

  // ============================================================
  // M03 PROCUREMENT — PROCURE TO PAY & 3-WAY MATCH (FLOW 002 / AT06)
  // ============================================================

  async createPurchaseOrder(
    actor: TenantActorContext,
    input: {
      legalEntityId: string;
      partyId: string;
      warehouseId: string;
      currency: string;
      priceTolerancePct?: string;
      lines: Array<{ itemId: string; quantity: string; unitPrice: string }>;
    },
  ) {
    if (!input.lines || input.lines.length === 0) {
      throw new DomainException('VALIDATION_ERROR', 'Purchase order requires at least one line', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const poId = crypto.randomUUID();
      const poNumber = `PO-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      let totalMicros = 0n;

      const computed = input.lines.map((l) => {
        const qty = parseDecimalToMicros(l.quantity);
        const price = parseDecimalToMicros(l.unitPrice);
        if (qty <= 0n || price < 0n) {
          throw new DomainException('VALIDATION_ERROR', 'PO line quantity must be > 0 and unitPrice >= 0', HttpStatus.BAD_REQUEST);
        }
        const lt = (qty * price) / SCALE;
        totalMicros += lt;
        return { id: crypto.randomUUID(), itemId: l.itemId, qty, price, lt };
      });

      await tc.query(
        `INSERT INTO erp.purchase_orders (id, tenant_id, legal_entity_id, party_id, warehouse_id, po_number, currency, status, total_amount, price_tolerance_pct, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'approved', $8, $9, $10)`,
        [poId, actor.tenantId, input.legalEntityId, input.partyId, input.warehouseId, poNumber, input.currency || 'SAR', formatMicrosToDecimal(totalMicros), input.priceTolerancePct || '2.0000', actor.userId],
      );

      for (const l of computed) {
        await tc.query(
          `INSERT INTO erp.purchase_order_lines (id, tenant_id, purchase_order_id, item_id, ordered_qty, unit_price, line_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [l.id, actor.tenantId, poId, l.itemId, formatMicrosToDecimal(l.qty), formatMicrosToDecimal(l.price), formatMicrosToDecimal(l.lt)],
        );
      }

      return { id: poId, poNumber, status: 'approved', totalAmount: formatMicrosToDecimal(totalMicros) };
    });
  }

  /**
   * Partial or full goods receipt (FLOW 002 / AT06):
   * Receives stock with weighted average cost & posts DR Inventory / CR GRNI atomically.
   */
  async receivePurchaseOrder(
    actor: TenantActorContext,
    poId: string,
    input: { itemId: string; quantity: string; postingDate: string },
  ) {
    if (!UUID_REGEX.test(poId) || !UUID_REGEX.test(input.itemId || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid poId or itemId', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const poRes = await tc.query<{ id: string; legal_entity_id: string; warehouse_id: string; currency: string }>(
        'SELECT id, legal_entity_id, warehouse_id, currency FROM erp.purchase_orders WHERE id = $1 FOR UPDATE',
        [poId],
      );
      if (poRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Purchase order not found', HttpStatus.NOT_FOUND);
      }
      const po = poRes.rows[0];
      const lineRes = await tc.query<{ id: string; ordered_qty: string; received_qty: string; unit_price: string }>(
        'SELECT id, ordered_qty, received_qty, unit_price FROM erp.purchase_order_lines WHERE purchase_order_id = $1 AND item_id = $2 FOR UPDATE',
        [poId, input.itemId],
      );
      if (lineRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Purchase order line not found', HttpStatus.NOT_FOUND);
      }
      const line = lineRes.rows[0];
      const recvQty = parseDecimalToMicros(input.quantity);
      const openQty = parseDecimalToMicros(line.ordered_qty) - parseDecimalToMicros(line.received_qty);
      if (recvQty <= 0n || recvQty > openQty) {
        throw new DomainException('VALIDATION_ERROR', 'Receipt quantity exceeds open PO quantity', HttpStatus.CONFLICT);
      }

      const newReceived = parseDecimalToMicros(line.received_qty) + recvQty;
      await tc.query('UPDATE erp.purchase_order_lines SET received_qty = $1 WHERE id = $2', [
        formatMicrosToDecimal(newReceived),
        line.id,
      ]);
      const nextStatus = newReceived === parseDecimalToMicros(line.ordered_qty) ? 'received' : 'partially_received';
      await tc.query('UPDATE erp.purchase_orders SET status = $1 WHERE id = $2', [nextStatus, po.id]);

      const receiptId = crypto.randomUUID();
      const stockRes = await this.inventory.receiveStockInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: po.legal_entity_id,
        warehouseId: po.warehouse_id,
        itemId: input.itemId,
        quantity: input.quantity,
        unitCost: line.unit_price,
        currency: po.currency,
        postingDate: input.postingDate,
        sourceType: 'goods_receipt',
        sourceId: receiptId,
        creditAccountCode: '2100', // GRNI
        actorId: actor.userId,
      });

      return {
        receiptId,
        poStatus: nextStatus,
        receivedQty: formatMicrosToDecimal(newReceived),
        openQty: formatMicrosToDecimal(parseDecimalToMicros(line.ordered_qty) - newReceived),
        stock: stockRes,
      };
    });
  }

  /**
   * Supplier Bill with 3-Way Match Tolerance Check (FLOW 002 / AT06).
   * Differences beyond quantity or price tolerance hold payment pending explicit resolution.
   */
  async recordSupplierBill(
    actor: TenantActorContext,
    poId: string,
    input: { itemId: string; billedQty: string; billedUnitPrice: string; postingDate: string; billNumber?: string },
  ) {
    if (!UUID_REGEX.test(poId) || !UUID_REGEX.test(input.itemId || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid poId or itemId', HttpStatus.BAD_REQUEST);
    }
    const billedQtyCheck = parseDecimalToMicros(input.billedQty);
    const billedPriceCheck = parseDecimalToMicros(input.billedUnitPrice);
    if (billedQtyCheck <= 0n || billedPriceCheck < 0n) {
      throw new DomainException('VALIDATION_ERROR', 'billedQty must be > 0 and billedUnitPrice >= 0', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const poRes = await tc.query<{ id: string; legal_entity_id: string; party_id: string; currency: string; price_tolerance_pct: string }>(
        'SELECT id, legal_entity_id, party_id, currency, price_tolerance_pct FROM erp.purchase_orders WHERE id = $1 FOR UPDATE',
        [poId],
      );
      if (poRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Purchase order not found', HttpStatus.NOT_FOUND);
      }
      const po = poRes.rows[0];
      const lineRes = await tc.query<{ id: string; received_qty: string; billed_qty: string; unit_price: string }>(
        'SELECT id, received_qty, billed_qty, unit_price FROM erp.purchase_order_lines WHERE purchase_order_id = $1 AND item_id = $2 FOR UPDATE',
        [poId, input.itemId],
      );
      if (lineRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Purchase order line not found', HttpStatus.NOT_FOUND);
      }
      const line = lineRes.rows[0];

      const billedQty = parseDecimalToMicros(input.billedQty);
      const billedPrice = parseDecimalToMicros(input.billedUnitPrice);
      const poPrice = parseDecimalToMicros(line.unit_price);
      const unbilledReceived = parseDecimalToMicros(line.received_qty) - parseDecimalToMicros(line.billed_qty);

      const tolerancePct = Number(po.price_tolerance_pct || 2);
      const diffMicros = billedPrice > poPrice ? billedPrice - poPrice : poPrice - billedPrice;
      const variancePct = poPrice > 0n ? (Number(diffMicros) / Number(poPrice)) * 100 : 0;

      const reasons: string[] = [];
      if (billedQty > unbilledReceived) {
        reasons.push(`Billed quantity (${input.billedQty}) exceeds unbilled received quantity (${formatMicrosToDecimal(unbilledReceived)})`);
      }
      if (variancePct > tolerancePct) {
        reasons.push(`Price variance (${variancePct.toFixed(2)}%) exceeds tolerance (${tolerancePct}%)`);
      }

      const isException = reasons.length > 0;
      const billId = crypto.randomUUID();
      const billNumber = input.billNumber || `BILL-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const totalMicros = (billedQty * billedPrice) / SCALE;

      await tc.query(
        `INSERT INTO erp.supplier_bills
         (id, tenant_id, legal_entity_id, purchase_order_id, party_id, bill_number, currency, billed_qty, billed_unit_price, total_amount, match_status, payment_status, exception_reason)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [
          billId,
          actor.tenantId,
          po.legal_entity_id,
          po.id,
          po.party_id,
          billNumber,
          po.currency,
          formatMicrosToDecimal(billedQty),
          formatMicrosToDecimal(billedPrice),
          formatMicrosToDecimal(totalMicros),
          isException ? 'match_exception' : 'matched',
          isException ? 'held_pending_resolution' : 'ready_for_payment',
          isException ? reasons.join('; ') : null,
        ],
      );

      let journalId: string | null = null;
      if (!isException) {
        await tc.query('UPDATE erp.purchase_order_lines SET billed_qty = $1 WHERE id = $2', [
          formatMicrosToDecimal(parseDecimalToMicros(line.billed_qty) + billedQty),
          line.id,
        ]);
        const j = await this.posting.postJournalInTx(tc, {
          tenantId: actor.tenantId,
          legalEntityId: po.legal_entity_id,
          postingDate: input.postingDate,
          currency: po.currency,
          description: `Supplier bill matched (${billNumber})`,
          sourceType: 'supplier_bill',
          sourceId: billId,
          postingPurpose: 'ap_bill',
          actorId: actor.userId,
          lines: [
            { accountCode: '2100', debit: formatMicrosToDecimal(totalMicros), description: 'GRNI Clearance' },
            { accountCode: '2000', credit: formatMicrosToDecimal(totalMicros), description: 'Accounts Payable' },
          ],
        });
        journalId = j.id;
      }

      return {
        id: billId,
        billNumber,
        matchStatus: isException ? 'match_exception' : 'matched',
        paymentStatus: isException ? 'held_pending_resolution' : 'ready_for_payment',
        exceptionReason: isException ? reasons.join('; ') : null,
        journalId,
      };
    });
  }

  /**
   * Authorised 3-way match exception resolution (FLOW 002 / AT06).
   */
  async resolveSupplierBillException(
    actor: TenantActorContext,
    billId: string,
    input: { reason: string; postingDate: string },
  ) {
    if (!UUID_REGEX.test(billId) || !input.reason?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'Valid billId and resolution reason are required', HttpStatus.BAD_REQUEST);
    }

    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const bRes = await tc.query<{
        id: string;
        legal_entity_id: string;
        bill_number: string;
        currency: string;
        total_amount: string;
        match_status: string;
      }>(
        'SELECT id, legal_entity_id, bill_number, currency, total_amount, match_status FROM erp.supplier_bills WHERE id = $1 FOR UPDATE',
        [billId],
      );
      if (bRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Supplier bill not found', HttpStatus.NOT_FOUND);
      }
      const bill = bRes.rows[0];
      if (bill.match_status !== 'match_exception') {
        throw new DomainException('REVISION_CONFLICT', `Bill is already in status ${bill.match_status}`, HttpStatus.CONFLICT);
      }

      await tc.query(
        `UPDATE erp.supplier_bills
         SET match_status = 'exception_resolved', payment_status = 'ready_for_payment',
             exception_reason = COALESCE(exception_reason, '') || ' | Resolved: ' || $1, resolved_by = $2
         WHERE id = $3`,
        [input.reason.trim(), actor.userId, bill.id],
      );

      const j = await this.posting.postJournalInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: bill.legal_entity_id,
        postingDate: input.postingDate,
        currency: bill.currency,
        description: `Supplier bill exception resolved (${bill.bill_number})`,
        sourceType: 'supplier_bill',
        sourceId: bill.id,
        postingPurpose: 'ap_bill',
        actorId: actor.userId,
        lines: [
          { accountCode: '2100', debit: bill.total_amount, description: 'GRNI Clearance (Resolved)' },
          { accountCode: '2000', credit: bill.total_amount, description: 'Accounts Payable' },
        ],
      });

      return {
        id: bill.id,
        matchStatus: 'exception_resolved',
        paymentStatus: 'ready_for_payment',
        journalId: j.id,
      };
    });
  }
}
