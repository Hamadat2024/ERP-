import { Inject, Injectable, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService, DbClient } from '../../db/database.service';
import { DomainException } from '../../common/errors';
import { formatMicrosToDecimal, parseDecimalToMicros } from '../billing/billing.service';
import { PostingService } from '../finance/posting.service';
import { TenantActorContext } from '../policy/policy.service';

const SCALE = 1_000_000n;

@Injectable()
export class InventoryService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(PostingService) private readonly posting: PostingService,
  ) {}

  /**
   * Weighted Average Costing receipt + atomic GL journal posting (FLOW 003 / TECH FIN 001).
   */
  async receiveStockInTx(
    tc: DbClient,
    params: {
      tenantId: string;
      legalEntityId: string;
      warehouseId: string;
      itemId: string;
      quantity: string;
      unitCost: string;
      currency: string;
      postingDate: string;
      sourceType: string;
      sourceId: string;
      creditAccountCode: string; // '2100' GRNI or '1000' Cash
      actorId: string;
    },
  ) {
    const qtyMicros = parseDecimalToMicros(params.quantity);
    const unitCostMicros = parseDecimalToMicros(params.unitCost);
    if (qtyMicros <= 0n || unitCostMicros < 0n) {
      throw new DomainException('VALIDATION_ERROR', 'Receipt quantity must be > 0 and unitCost >= 0', HttpStatus.BAD_REQUEST);
    }
    const receiptValueMicros = (qtyMicros * unitCostMicros) / SCALE;

    // Ensure balance row exists, then lock FOR UPDATE
    await tc.query(
      `INSERT INTO erp.stock_balances (id, tenant_id, warehouse_id, item_id, on_hand_qty, reserved_qty, avg_unit_cost, total_value)
       VALUES ($1, $2, $3, $4, 0, 0, 0, 0)
       ON CONFLICT (tenant_id, warehouse_id, item_id) DO NOTHING`,
      [crypto.randomUUID(), params.tenantId, params.warehouseId, params.itemId],
    );

    const balRes = await tc.query<{
      id: string;
      on_hand_qty: string;
      total_value: string;
    }>(
      `SELECT id, on_hand_qty, total_value FROM erp.stock_balances
       WHERE tenant_id = $1 AND warehouse_id = $2 AND item_id = $3 FOR UPDATE`,
      [params.tenantId, params.warehouseId, params.itemId],
    );

    const curQty = parseDecimalToMicros(balRes.rows[0].on_hand_qty);
    const curVal = parseDecimalToMicros(balRes.rows[0].total_value);
    const newQty = curQty + qtyMicros;
    const newVal = curVal + receiptValueMicros;
    const newAvg = newQty > 0n ? (newVal * SCALE) / newQty : 0n;

    await tc.query(
      `UPDATE erp.stock_balances
       SET on_hand_qty = $1, avg_unit_cost = $2, total_value = $3, updated_at = NOW()
       WHERE id = $4`,
      [formatMicrosToDecimal(newQty), formatMicrosToDecimal(newAvg), formatMicrosToDecimal(newVal), balRes.rows[0].id],
    );

    const moveId = crypto.randomUUID();
    await tc.query(
      `INSERT INTO erp.stock_moves (id, tenant_id, warehouse_id, item_id, move_type, quantity, unit_cost, total_cost, source_type, source_id)
       VALUES ($1, $2, $3, $4, 'receipt', $5, $6, $7, $8, $9)`,
      [
        moveId,
        params.tenantId,
        params.warehouseId,
        params.itemId,
        formatMicrosToDecimal(qtyMicros),
        formatMicrosToDecimal(unitCostMicros),
        formatMicrosToDecimal(receiptValueMicros),
        params.sourceType,
        params.sourceId,
      ],
    );

    const journal =
      receiptValueMicros > 0n
        ? await this.posting.postJournalInTx(tc, {
            tenantId: params.tenantId,
            legalEntityId: params.legalEntityId,
            postingDate: params.postingDate,
            currency: params.currency,
            description: `Inventory receipt (${params.sourceType})`,
            sourceType: params.sourceType,
            sourceId: params.sourceId,
            postingPurpose: 'inventory_receipt',
            actorId: params.actorId,
            lines: [
              { accountCode: '1200', debit: formatMicrosToDecimal(receiptValueMicros), description: 'Inventory Asset' },
              { accountCode: params.creditAccountCode, credit: formatMicrosToDecimal(receiptValueMicros), description: 'Receipt Offset' },
            ],
          })
        : null;

    return {
      moveId,
      onHandQty: formatMicrosToDecimal(newQty),
      avgUnitCost: formatMicrosToDecimal(newAvg),
      totalValue: formatMicrosToDecimal(newVal),
      journal,
    };
  }

  /**
   * Atomic stock reservation (FLOW 003): prevents concurrent over-reservation or negative stock.
   */
  async reserveStockInTx(
    tc: DbClient,
    params: {
      tenantId: string;
      warehouseId: string;
      itemId: string;
      quantity: string;
      sourceType: string;
      sourceId: string;
    },
  ) {
    const qtyMicros = parseDecimalToMicros(params.quantity);
    if (qtyMicros <= 0n) {
      throw new DomainException('VALIDATION_ERROR', 'Reservation quantity must be > 0', HttpStatus.BAD_REQUEST);
    }

    const updated = await tc.query<{ on_hand_qty: string; reserved_qty: string }>(
      `UPDATE erp.stock_balances
       SET reserved_qty = reserved_qty + $1, updated_at = NOW()
       WHERE tenant_id = $2 AND warehouse_id = $3 AND item_id = $4 AND (on_hand_qty - reserved_qty) >= $1
       RETURNING on_hand_qty, reserved_qty`,
      [formatMicrosToDecimal(qtyMicros), params.tenantId, params.warehouseId, params.itemId],
    );

    if (updated.rows.length === 0) {
      throw new DomainException('REVISION_CONFLICT', 'Insufficient available stock for reservation', HttpStatus.CONFLICT);
    }

    const resId = crypto.randomUUID();
    await tc.query(
      `INSERT INTO erp.stock_reservations (id, tenant_id, warehouse_id, item_id, source_type, source_id, quantity, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'active')`,
      [resId, params.tenantId, params.warehouseId, params.itemId, params.sourceType, params.sourceId, formatMicrosToDecimal(qtyMicros)],
    );

    return {
      reservationId: resId,
      onHandQty: updated.rows[0].on_hand_qty,
      reservedQty: updated.rows[0].reserved_qty,
    };
  }

  /**
   * Atomic stock issue/pick at weighted average cost + COGS/Inventory GL posting in one transaction.
   */
  async issueStockInTx(
    tc: DbClient,
    params: {
      tenantId: string;
      legalEntityId: string;
      warehouseId: string;
      itemId: string;
      quantity: string;
      currency: string;
      postingDate: string;
      sourceType: string;
      sourceId: string;
      consumeReservation: boolean;
      actorId: string;
    },
  ) {
    const qtyMicros = parseDecimalToMicros(params.quantity);
    if (qtyMicros <= 0n) {
      throw new DomainException('VALIDATION_ERROR', 'Issue quantity must be > 0', HttpStatus.BAD_REQUEST);
    }

    const balRes = await tc.query<{
      id: string;
      on_hand_qty: string;
      reserved_qty: string;
      avg_unit_cost: string;
      total_value: string;
    }>(
      `SELECT id, on_hand_qty, reserved_qty, avg_unit_cost, total_value FROM erp.stock_balances
       WHERE tenant_id = $1 AND warehouse_id = $2 AND item_id = $3 FOR UPDATE`,
      [params.tenantId, params.warehouseId, params.itemId],
    );
    if (balRes.rows.length === 0) {
      throw new DomainException('REVISION_CONFLICT', 'Insufficient stock: item not in warehouse', HttpStatus.CONFLICT);
    }

    const curOnHand = parseDecimalToMicros(balRes.rows[0].on_hand_qty);
    const curReserved = parseDecimalToMicros(balRes.rows[0].reserved_qty);
    const avgCost = parseDecimalToMicros(balRes.rows[0].avg_unit_cost);
    const curVal = parseDecimalToMicros(balRes.rows[0].total_value);

    const available = params.consumeReservation ? curOnHand : curOnHand - curReserved;
    if (available < qtyMicros || curOnHand < qtyMicros) {
      throw new DomainException('REVISION_CONFLICT', 'Insufficient stock for pick/issue; negative stock blocked', HttpStatus.CONFLICT);
    }

    const newOnHand = curOnHand - qtyMicros;
    const newReserved = params.consumeReservation
      ? curReserved >= qtyMicros
        ? curReserved - qtyMicros
        : 0n
      : curReserved;
    const cogsMicros = newOnHand === 0n ? curVal : (qtyMicros * avgCost) / SCALE;
    const newVal = curVal - cogsMicros;

    await tc.query(
      `UPDATE erp.stock_balances
       SET on_hand_qty = $1, reserved_qty = $2, total_value = $3, updated_at = NOW()
       WHERE id = $4`,
      [formatMicrosToDecimal(newOnHand), formatMicrosToDecimal(newReserved), formatMicrosToDecimal(newVal), balRes.rows[0].id],
    );

    const moveId = crypto.randomUUID();
    await tc.query(
      `INSERT INTO erp.stock_moves (id, tenant_id, warehouse_id, item_id, move_type, quantity, unit_cost, total_cost, source_type, source_id)
       VALUES ($1, $2, $3, $4, 'issue', $5, $6, $7, $8, $9)`,
      [
        moveId,
        params.tenantId,
        params.warehouseId,
        params.itemId,
        formatMicrosToDecimal(qtyMicros),
        formatMicrosToDecimal(avgCost),
        formatMicrosToDecimal(cogsMicros),
        params.sourceType,
        params.sourceId,
      ],
    );

    const journal =
      cogsMicros > 0n
        ? await this.posting.postJournalInTx(tc, {
            tenantId: params.tenantId,
            legalEntityId: params.legalEntityId,
            postingDate: params.postingDate,
            currency: params.currency,
            description: `COGS issue (${params.sourceType})`,
            sourceType: params.sourceType,
            sourceId: params.sourceId,
            postingPurpose: 'inventory_cogs',
            actorId: params.actorId,
            lines: [
              { accountCode: '5000', debit: formatMicrosToDecimal(cogsMicros), description: 'Cost of Goods Sold' },
              { accountCode: '1200', credit: formatMicrosToDecimal(cogsMicros), description: 'Inventory Asset' },
            ],
          })
        : null;

    return {
      moveId,
      cogsAmount: formatMicrosToDecimal(cogsMicros),
      onHandQty: formatMicrosToDecimal(newOnHand),
      totalValue: formatMicrosToDecimal(newVal),
      journal,
    };
  }

  async receiveDirect(
    actor: TenantActorContext,
    input: {
      legalEntityId: string;
      warehouseId: string;
      itemId: string;
      quantity: string;
      unitCost: string;
      currency: string;
      postingDate: string;
    },
  ) {
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      return this.receiveStockInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: input.legalEntityId,
        warehouseId: input.warehouseId,
        itemId: input.itemId,
        quantity: input.quantity,
        unitCost: input.unitCost,
        currency: input.currency || 'SAR',
        postingDate: input.postingDate,
        sourceType: 'direct_receipt',
        sourceId: crypto.randomUUID(),
        creditAccountCode: '1000',
        actorId: actor.userId,
      });
    });
  }

  async reserveDirect(
    actor: TenantActorContext,
    input: { warehouseId: string; itemId: string; quantity: string; sourceId?: string },
  ) {
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      return this.reserveStockInTx(tc, {
        tenantId: actor.tenantId,
        warehouseId: input.warehouseId,
        itemId: input.itemId,
        quantity: input.quantity,
        sourceType: 'manual_reservation',
        sourceId: input.sourceId || crypto.randomUUID(),
      });
    });
  }

  async getBalances(actor: TenantActorContext) {
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const res = await tc.query(
        `SELECT sb.warehouse_id, w.code AS warehouse_code, sb.item_id, i.sku, i.name_en,
                sb.on_hand_qty, sb.reserved_qty, (sb.on_hand_qty - sb.reserved_qty)::text AS available_qty,
                sb.avg_unit_cost, sb.total_value
         FROM erp.stock_balances sb
         JOIN erp.warehouses w ON w.tenant_id = sb.tenant_id AND w.id = sb.warehouse_id
         JOIN erp.items i ON i.tenant_id = sb.tenant_id AND i.id = sb.item_id
         ORDER BY w.code ASC, i.sku ASC`,
      );
      return { balances: res.rows };
    });
  }
}
