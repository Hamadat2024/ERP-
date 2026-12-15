import { Inject, Injectable, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../../db/database.service';
import { DomainException } from '../../common/errors';
import { formatMicrosToDecimal, parseDecimalToMicros } from '../billing/billing.service';
import { PostingService } from '../finance/posting.service';
import { TenantActorContext } from '../policy/policy.service';

const SCALE = 1_000_000n;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseRateToScaled(rateStr: string): bigint {
  // Scale 10^6 for exact translation math
  const num = Number(rateStr);
  if (!Number.isFinite(num) || num <= 0) {
    throw new DomainException('VALIDATION_ERROR', `Invalid FX rate: ${rateStr}`, HttpStatus.BAD_REQUEST);
  }
  return BigInt(Math.round(num * 1_000_000));
}

@Injectable()
export class EnterpriseService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(PostingService) private readonly posting: PostingService,
  ) {}

  // ============================================================
  // M15 GROUP CONSOLIDATION & INTERCOMPANY ELIMINATIONS
  // ============================================================

  async recordIntercompanyElimination(
    actor: TenantActorContext,
    input: {
      fromEntityId: string;
      toEntityId: string;
      eliminationType: 'ar_ap_balance' | 'revenue_expense';
      groupCurrency: string;
      amount: string;
      periodCode: string;
      description: string;
    },
  ) {
    if (!UUID_REGEX.test(input.fromEntityId || '') || !UUID_REGEX.test(input.toEntityId || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Valid fromEntityId and toEntityId are required', HttpStatus.BAD_REQUEST);
    }
    if (input.fromEntityId === input.toEntityId) {
      throw new DomainException('VALIDATION_ERROR', 'Intercompany elimination requires two distinct legal entities', HttpStatus.BAD_REQUEST);
    }
    if (!['ar_ap_balance', 'revenue_expense'].includes(input.eliminationType)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid eliminationType', HttpStatus.BAD_REQUEST);
    }
    if (!input.periodCode?.trim() || !input.description?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'periodCode and description are required', HttpStatus.BAD_REQUEST);
    }
    const amtMicros = parseDecimalToMicros(input.amount);
    if (amtMicros <= 0n) {
      throw new DomainException('VALIDATION_ERROR', 'Elimination amount must be > 0', HttpStatus.BAD_REQUEST);
    }

    const id = crypto.randomUUID();
    await this.db.withTenantTx(actor.tenantId, async (tc) => {
      const entCheck = await tc.query<{ id: string }>(
        'SELECT id FROM erp.legal_entities WHERE id IN ($1, $2)',
        [input.fromEntityId, input.toEntityId],
      );
      if (entCheck.rows.length !== 2) {
        throw new DomainException('NOT_FOUND', 'One or both legal entities not found in tenant', HttpStatus.NOT_FOUND);
      }
      await tc.query(
        `INSERT INTO erp.intercompany_eliminations (id, tenant_id, from_entity_id, to_entity_id, elimination_type, group_currency, amount, period_code, description, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [id, actor.tenantId, input.fromEntityId, input.toEntityId, input.eliminationType, input.groupCurrency || 'USD', formatMicrosToDecimal(amtMicros), input.periodCode.trim(), input.description.trim(), actor.userId],
      );
    });
    return { id, eliminationType: input.eliminationType, amount: formatMicrosToDecimal(amtMicros), groupCurrency: input.groupCurrency || 'USD' };
  }

  /**
   * Multi-Entity Currency Translation & Consolidation with Intercompany Eliminations (M15).
   * Summing mixed currencies without approved FX rates is strictly blocked.
   */
  async runGroupConsolidation(
    actor: TenantActorContext,
    input: { groupCurrency: string; rateDate: string; periodCode: string },
  ) {
    if (!input.groupCurrency?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(input.rateDate || '')) {
      throw new DomainException('VALIDATION_ERROR', 'groupCurrency and rateDate (YYYY-MM-DD) are required', HttpStatus.BAD_REQUEST);
    }
    const groupCurrency = input.groupCurrency.trim().toUpperCase();

    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const entities = await tc.query<{ id: string; code: string; name_en: string; functional_currency: string }>(
        "SELECT id, code, name_en, functional_currency FROM erp.legal_entities WHERE status = 'active' ORDER BY code ASC",
      );

      let groupAssets = 0n;
      let groupLiabilities = 0n;
      let groupEquity = 0n;
      let groupRevenue = 0n;
      let groupExpenses = 0n;

      const entitySummaries: Array<Record<string, unknown>> = [];

      for (const ent of entities.rows) {
        let rateScaled = SCALE; // 1.000000 if same currency
        let rateDisplay = '1.000000';
        if (ent.functional_currency !== groupCurrency) {
          const fx = await tc.query<{ rate: string }>(
            'SELECT rate FROM erp.exchange_rates WHERE from_currency = $1 AND to_currency = $2 AND rate_date = $3',
            [ent.functional_currency, groupCurrency, input.rateDate],
          );
          if (fx.rows.length === 0) {
            throw new DomainException(
              'VALIDATION_ERROR',
              `Missing approved FX rate ${ent.functional_currency}->${groupCurrency} for ${input.rateDate}; mixed-currency summation is prohibited`,
              HttpStatus.BAD_REQUEST,
            );
          }
          rateScaled = parseRateToScaled(fx.rows[0].rate);
          rateDisplay = fx.rows[0].rate;
        }

        const rows = await tc.query<{ account_type: string; debit_sum: string; credit_sum: string }>(
          `SELECT a.account_type,
                  COALESCE(SUM(jl.debit), 0)::text AS debit_sum,
                  COALESCE(SUM(jl.credit), 0)::text AS credit_sum
           FROM erp.accounts a
           LEFT JOIN erp.journal_lines jl ON jl.tenant_id = a.tenant_id AND jl.account_id = a.id
           LEFT JOIN erp.journals j ON j.tenant_id = jl.tenant_id AND j.id = jl.journal_id AND j.status = 'posted'
           WHERE a.legal_entity_id = $1
           GROUP BY a.account_type`,
          [ent.id],
        );

        let a = 0n, l = 0n, e = 0n, r = 0n, x = 0n;
        for (const row of rows.rows) {
          const dr = parseDecimalToMicros(row.debit_sum);
          const cr = parseDecimalToMicros(row.credit_sum);
          if (row.account_type === 'asset') a += dr - cr;
          else if (row.account_type === 'liability') l += cr - dr;
          else if (row.account_type === 'equity') e += cr - dr;
          else if (row.account_type === 'revenue') r += cr - dr;
          else if (row.account_type === 'expense') x += dr - cr;
        }

        const tA = (a * rateScaled) / SCALE;
        const tL = (l * rateScaled) / SCALE;
        const tE = (e * rateScaled) / SCALE;
        const tR = (r * rateScaled) / SCALE;
        const tX = (x * rateScaled) / SCALE;

        // Translation residual (CTA) keeps translated Balance Sheet exact to the micro-unit
        const tNet = tR - tX;
        const cta = tA - (tL + tE + tNet);

        groupAssets += tA;
        groupLiabilities += tL;
        groupEquity += tE + cta;
        groupRevenue += tR;
        groupExpenses += tX;

        entitySummaries.push({
          entityId: ent.id,
          code: ent.code,
          functionalCurrency: ent.functional_currency,
          fxRateApplied: rateDisplay,
          entityBalanced: a === l + e + (r - x),
          translatedAssets: formatMicrosToDecimal(tA),
          translatedLiabilities: formatMicrosToDecimal(tL),
          translatedRevenue: formatMicrosToDecimal(tR),
          translatedExpenses: formatMicrosToDecimal(tX),
        });
      }

      // Apply intercompany eliminations
      const elims = await tc.query<{ id: string; elimination_type: string; amount: string; description: string }>(
        'SELECT id, elimination_type, amount, description FROM erp.intercompany_eliminations WHERE period_code = $1 AND group_currency = $2',
        [input.periodCode, groupCurrency],
      );

      let elimArAp = 0n;
      let elimRevExp = 0n;
      for (const el of elims.rows) {
        const amt = parseDecimalToMicros(el.amount);
        if (el.elimination_type === 'ar_ap_balance') {
          groupAssets -= amt;
          groupLiabilities -= amt;
          elimArAp += amt;
        } else if (el.elimination_type === 'revenue_expense') {
          groupRevenue -= amt;
          groupExpenses -= amt;
          elimRevExp += amt;
        }
      }

      const groupNetIncome = groupRevenue - groupExpenses;
      const groupLiabAndEq = groupLiabilities + groupEquity + groupNetIncome;

      return {
        groupCurrency,
        rateDate: input.rateDate,
        periodCode: input.periodCode,
        entities: entitySummaries,
        eliminations: {
          count: elims.rows.length,
          arApEliminated: formatMicrosToDecimal(elimArAp),
          revenueExpenseEliminated: formatMicrosToDecimal(elimRevExp),
        },
        consolidated: {
          assets: formatMicrosToDecimal(groupAssets),
          liabilities: formatMicrosToDecimal(groupLiabilities),
          equityAndCta: formatMicrosToDecimal(groupEquity),
          revenue: formatMicrosToDecimal(groupRevenue),
          expenses: formatMicrosToDecimal(groupExpenses),
          netIncome: formatMicrosToDecimal(groupNetIncome),
          liabilitiesAndEquity: formatMicrosToDecimal(groupLiabAndEq),
          reconciled: groupAssets === groupLiabAndEq,
        },
      };
    });
  }

  // ============================================================
  // ENTERPRISE SSO CONFIGURATION (M15)
  // ============================================================

  async configureSsoProvider(
    actor: TenantActorContext,
    input: { providerName: string; protocol: 'oidc' | 'saml'; issuerUrl: string; clientId: string; allowedDomains: string[]; enforceSso?: boolean },
  ) {
    if (!input.providerName?.trim() || !input.issuerUrl?.startsWith('https://') || !input.clientId?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'providerName, HTTPS issuerUrl, and clientId are required', HttpStatus.BAD_REQUEST);
    }
    if (!['oidc', 'saml'].includes(input.protocol)) {
      throw new DomainException('VALIDATION_ERROR', `Invalid SSO protocol: ${input.protocol}`, HttpStatus.BAD_REQUEST);
    }
    if (!Array.isArray(input.allowedDomains) || input.allowedDomains.length === 0 || input.allowedDomains.some((d) => !d || d.includes('*'))) {
      throw new DomainException('VALIDATION_ERROR', 'allowedDomains must be a non-empty list of explicit domains (wildcards forbidden)', HttpStatus.BAD_REQUEST);
    }
    const id = crypto.randomUUID();
    await this.db.withTenantTx(actor.tenantId, async (tc) => {
      const dup = await tc.query<{ id: string }>(
        'SELECT id FROM erp.sso_providers WHERE provider_name = $1',
        [input.providerName.trim()],
      );
      if (dup.rows.length > 0) {
        throw new DomainException('REVISION_CONFLICT', `SSO provider ${input.providerName} already exists`, HttpStatus.CONFLICT);
      }
      await tc.query(
        `INSERT INTO erp.sso_providers (id, tenant_id, provider_name, protocol, issuer_url, client_id, allowed_domains, enforce_sso, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, TRUE)`,
        [id, actor.tenantId, input.providerName.trim(), input.protocol, input.issuerUrl.trim(), input.clientId.trim(), JSON.stringify(input.allowedDomains), Boolean(input.enforceSso)],
      );
    });
    return { id, providerName: input.providerName.trim(), protocol: input.protocol, enforceSso: Boolean(input.enforceSso) };
  }

  // ============================================================
  // STAGE 7 DATA MIGRATION DRY-RUN & RECONCILIATION (MIG 001 / AT11)
  // ============================================================

  async dryRunOpeningBalances(
    actor: TenantActorContext,
    input: {
      legalEntityId: string;
      batchKey: string;
      rows: Array<{ accountCode: string; debit?: string; credit?: string }>;
    },
  ) {
    if (!UUID_REGEX.test(input.legalEntityId || '') || !input.batchKey?.trim() || !Array.isArray(input.rows) || input.rows.length < 2) {
      throw new DomainException('VALIDATION_ERROR', 'legalEntityId, batchKey, and at least 2 rows are required', HttpStatus.BAD_REQUEST);
    }

    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const existingBatch = await tc.query<{ id: string }>(
        'SELECT id FROM erp.migration_batches WHERE batch_key = $1',
        [input.batchKey.trim()],
      );
      if (existingBatch.rows.length > 0) {
        throw new DomainException('REVISION_CONFLICT', `Migration batchKey ${input.batchKey} already exists`, HttpStatus.CONFLICT);
      }

      const errors: string[] = [];
      const seenAccounts = new Set<string>();
      let totalDebit = 0n;
      let totalCredit = 0n;

      for (let i = 0; i < input.rows.length; i++) {
        const row = input.rows[i];
        if (seenAccounts.has(row.accountCode)) {
          errors.push(`Row ${i + 1}: Duplicate accountCode ${row.accountCode}`);
        }
        seenAccounts.add(row.accountCode);

        const acc = await tc.query<{ id: string }>(
          'SELECT id FROM erp.accounts WHERE legal_entity_id = $1 AND code = $2',
          [input.legalEntityId, row.accountCode],
        );
        if (acc.rows.length === 0) {
          errors.push(`Row ${i + 1}: Unknown accountCode ${row.accountCode}`);
        }
        const dr = parseDecimalToMicros(row.debit || '0');
        const cr = parseDecimalToMicros(row.credit || '0');
        if (dr < 0n || cr < 0n) {
          errors.push(`Row ${i + 1}: Negative debit or credit is not allowed`);
        }
        totalDebit += dr;
        totalCredit += cr;
      }

      if (totalDebit !== totalCredit) {
        errors.push(`Unbalanced opening trial balance: debit=${formatMicrosToDecimal(totalDebit)} != credit=${formatMicrosToDecimal(totalCredit)}`);
      }

      const status = errors.length === 0 ? 'dry_run_passed' : 'dry_run_failed';
      const batchId = crypto.randomUUID();
      await tc.query(
        `INSERT INTO erp.migration_batches (id, tenant_id, legal_entity_id, batch_key, dataset_type, status, row_count, total_debit, total_credit, errors, created_by)
         VALUES ($1, $2, $3, $4, 'opening_balances', $5, $6, $7, $8, $9::jsonb, $10)`,
        [
          batchId,
          actor.tenantId,
          input.legalEntityId,
          input.batchKey.trim(),
          status,
          input.rows.length,
          formatMicrosToDecimal(totalDebit),
          formatMicrosToDecimal(totalCredit),
          JSON.stringify(errors),
          actor.userId,
        ],
      );

      return {
        batchId,
        batchKey: input.batchKey.trim(),
        status,
        rowCount: input.rows.length,
        totalDebit: formatMicrosToDecimal(totalDebit),
        totalCredit: formatMicrosToDecimal(totalCredit),
        balanced: totalDebit === totalCredit,
        errors,
      };
    });
  }

  async commitOpeningBalances(
    actor: TenantActorContext,
    batchId: string,
    input: { postingDate: string; currency: string; rows: Array<{ accountCode: string; debit?: string; credit?: string }> },
  ) {
    if (!UUID_REGEX.test(batchId) || !/^\d{4}-\d{2}-\d{2}$/.test(input.postingDate || '')) {
      throw new DomainException('VALIDATION_ERROR', 'Valid batchId and postingDate (YYYY-MM-DD) are required', HttpStatus.BAD_REQUEST);
    }
    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const bRes = await tc.query<{ id: string; legal_entity_id: string; batch_key: string; status: string; total_debit: string; total_credit: string }>(
        'SELECT id, legal_entity_id, batch_key, status, total_debit, total_credit FROM erp.migration_batches WHERE id = $1 FOR UPDATE',
        [batchId],
      );
      if (bRes.rows.length === 0) throw new DomainException('NOT_FOUND', 'Migration batch not found', HttpStatus.NOT_FOUND);
      const batch = bRes.rows[0];
      if (batch.status !== 'dry_run_passed') {
        throw new DomainException('REVISION_CONFLICT', `Batch cannot be committed from status ${batch.status}`, HttpStatus.CONFLICT);
      }

      // Guard against commit payload tampering after dry-run approval (AT11)
      let commitDebit = 0n;
      let commitCredit = 0n;
      for (const r of input.rows || []) {
        commitDebit += parseDecimalToMicros(r.debit || '0');
        commitCredit += parseDecimalToMicros(r.credit || '0');
      }
      if (
        commitDebit !== parseDecimalToMicros(batch.total_debit) ||
        commitCredit !== parseDecimalToMicros(batch.total_credit)
      ) {
        throw new DomainException(
          'REVISION_CONFLICT',
          'Commit payload totals do not match approved dry-run batch totals',
          HttpStatus.CONFLICT,
        );
      }

      const journal = await this.posting.postJournalInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: batch.legal_entity_id,
        postingDate: input.postingDate,
        currency: input.currency || 'SAR',
        description: `Opening balances migration (${batch.batch_key})`,
        sourceType: 'opening_balance_migration',
        sourceId: batch.id,
        postingPurpose: 'opening_balances',
        actorId: actor.userId,
        lines: input.rows.map((r) => ({
          accountCode: r.accountCode,
          debit: r.debit,
          credit: r.credit,
          description: `Opening balance ${r.accountCode}`,
        })),
      });

      await tc.query("UPDATE erp.migration_batches SET status = 'committed', posted_journal_id = $1 WHERE id = $2", [journal.id, batch.id]);
      return {
        batchId: batch.id,
        status: 'committed',
        postedJournalId: journal.id,
        reconciledTotals: {
          sourceDebit: batch.total_debit,
          postedDebit: journal.totalDebit,
          sourceCredit: batch.total_credit,
          postedCredit: journal.totalCredit,
          exactMatch: batch.total_debit === journal.totalDebit && batch.total_credit === journal.totalCredit,
        },
      };
    });
  }
}
