import { Inject, Injectable, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService, DbClient } from '../../db/database.service';
import { DomainException } from '../../common/errors';
import { formatMicrosToDecimal, parseDecimalToMicros } from '../billing/billing.service';
import { PolicyService, TenantActorContext } from '../policy/policy.service';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface JournalLineInput {
  accountCode: string;
  description?: string;
  debit?: string;
  credit?: string;
}

export interface PostJournalParams {
  tenantId: string;
  legalEntityId: string;
  postingDate: string; // YYYY-MM-DD
  currency: string;
  description: string;
  sourceType: string;
  sourceId: string;
  postingPurpose?: string;
  reversedJournalId?: string | null;
  actorId: string;
  lines: JournalLineInput[];
}

@Injectable()
export class PostingService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(PolicyService) private readonly policy: PolicyService,
  ) {}

  /**
   * Shared transactional double-entry posting engine (FIN 001–003 / AT05).
   * Must be invoked inside an RLS-pinned `withTenantTx` transaction.
   */
  async postJournalInTx(tc: DbClient, params: PostJournalParams) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(params.postingDate || '')) {
      throw new DomainException('VALIDATION_ERROR', 'postingDate must be YYYY-MM-DD', HttpStatus.BAD_REQUEST);
    }
    if (!params.lines || params.lines.length < 2) {
      throw new DomainException('VALIDATION_ERROR', 'Journal requires at least 2 balanced lines', HttpStatus.BAD_REQUEST);
    }

    // 1. Lock fiscal period covering postingDate (FIN 002 / AT05)
    const periodRes = await tc.query<{ id: string; status: string; period_code: string }>(
      `SELECT id, status, period_code FROM erp.fiscal_periods
       WHERE tenant_id = $1 AND legal_entity_id = $2 AND $3::date BETWEEN start_date AND end_date
       FOR UPDATE`,
      [params.tenantId, params.legalEntityId, params.postingDate],
    );
    if (periodRes.rows.length === 0) {
      throw new DomainException(
        'PERIOD_CLOSED',
        `No fiscal period configured for date ${params.postingDate}`,
        HttpStatus.CONFLICT,
      );
    }
    if (periodRes.rows[0].status !== 'open') {
      throw new DomainException(
        'PERIOD_CLOSED',
        `Fiscal period ${periodRes.rows[0].period_code} is closed; posting blocked`,
        HttpStatus.CONFLICT,
      );
    }

    // 2. Validate accounts and exact decimal debit/credit balance (FIN 001)
    let totalDebit = 0n;
    let totalCredit = 0n;
    const resolvedLines: Array<{
      id: string;
      accountId: string;
      description: string;
      debit: string;
      credit: string;
    }> = [];

    for (const line of params.lines) {
      const dr = parseDecimalToMicros(line.debit || '0');
      const cr = parseDecimalToMicros(line.credit || '0');
      if ((dr <= 0n && cr <= 0n) || (dr > 0n && cr > 0n) || dr < 0n || cr < 0n) {
        throw new DomainException(
          'VALIDATION_ERROR',
          'Each journal line must have either a positive debit or a positive credit (not both)',
          HttpStatus.BAD_REQUEST,
        );
      }

      const accRes = await tc.query<{ id: string; is_active: boolean }>(
        'SELECT id, is_active FROM erp.accounts WHERE tenant_id = $1 AND legal_entity_id = $2 AND code = $3',
        [params.tenantId, params.legalEntityId, line.accountCode],
      );
      if (accRes.rows.length === 0 || !accRes.rows[0].is_active) {
        throw new DomainException('VALIDATION_ERROR', `Invalid or inactive account code: ${line.accountCode}`, HttpStatus.BAD_REQUEST);
      }

      totalDebit += dr;
      totalCredit += cr;
      resolvedLines.push({
        id: crypto.randomUUID(),
        accountId: accRes.rows[0].id,
        description: line.description || params.description,
        debit: formatMicrosToDecimal(dr),
        credit: formatMicrosToDecimal(cr),
      });
    }

    if (totalDebit === 0n || totalDebit !== totalCredit) {
      throw new DomainException(
        'VALIDATION_ERROR',
        `Unbalanced journal blocked: totalDebit=${formatMicrosToDecimal(totalDebit)} != totalCredit=${formatMicrosToDecimal(totalCredit)}`,
        HttpStatus.BAD_REQUEST,
      );
    }

    // 3. Enforce unique source posting reference (FIN 003 / AT05)
    const purpose = params.postingPurpose || 'standard';
    const dupCheck = await tc.query<{ id: string }>(
      `SELECT id FROM erp.journals
       WHERE tenant_id = $1 AND legal_entity_id = $2 AND source_type = $3 AND source_id = $4 AND posting_purpose = $5`,
      [params.tenantId, params.legalEntityId, params.sourceType, params.sourceId, purpose],
    );
    if (dupCheck.rows.length > 0) {
      throw new DomainException(
        'REVISION_CONFLICT',
        `Duplicate source posting blocked for ${params.sourceType}:${params.sourceId} (${purpose})`,
        HttpStatus.CONFLICT,
      );
    }

    const journalId = crypto.randomUUID();
    const journalNumber = `JE-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    await tc.query(
      `INSERT INTO erp.journals
       (id, tenant_id, legal_entity_id, journal_number, posting_date, currency, description, source_type, source_id, posting_purpose, reversed_journal_id, status, total_debit, total_credit, posted_by, posted_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'posted', $12, $13, $14, NOW())`,
      [
        journalId,
        params.tenantId,
        params.legalEntityId,
        journalNumber,
        params.postingDate,
        params.currency,
        params.description,
        params.sourceType,
        params.sourceId,
        purpose,
        params.reversedJournalId ?? null,
        formatMicrosToDecimal(totalDebit),
        formatMicrosToDecimal(totalCredit),
        params.actorId,
      ],
    );

    for (const rl of resolvedLines) {
      await tc.query(
        `INSERT INTO erp.journal_lines (id, tenant_id, journal_id, account_id, description, debit, credit)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [rl.id, params.tenantId, journalId, rl.accountId, rl.description, rl.debit, rl.credit],
      );
    }

    return {
      id: journalId,
      journalNumber,
      status: 'posted',
      totalDebit: formatMicrosToDecimal(totalDebit),
      totalCredit: formatMicrosToDecimal(totalCredit),
      lineCount: resolvedLines.length,
    };
  }

  async postDirectJournal(
    actor: TenantActorContext,
    input: {
      legalEntityId: string;
      postingDate: string;
      currency: string;
      description: string;
      sourceType?: string;
      sourceId?: string;
      postingPurpose?: string;
      lines: JournalLineInput[];
    },
  ) {
    if (!UUID_REGEX.test(input.legalEntityId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid legalEntityId', HttpStatus.BAD_REQUEST);
    }
    const sourceId = input.sourceId || crypto.randomUUID();
    const res = await this.db.withTenantTx(actor.tenantId, async (tc) => {
      return this.postJournalInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: input.legalEntityId,
        postingDate: input.postingDate,
        currency: input.currency || 'SAR',
        description: input.description,
        sourceType: input.sourceType || 'manual_journal',
        sourceId,
        postingPurpose: input.postingPurpose || 'standard',
        actorId: actor.userId,
        lines: input.lines,
      });
    });

    await this.policy.recordTenantAudit(actor.tenantId, {
      actualActorId: actor.userId,
      action: 'finance.journal.posted',
      resourceType: 'journal',
      resourceId: res.id,
      summary: { journalNumber: res.journalNumber, totalDebit: res.totalDebit },
      correlationId: actor.correlationId,
    });

    return res;
  }

  async reverseJournal(actor: TenantActorContext, journalId: string, postingDate: string, reason: string) {
    if (!UUID_REGEX.test(journalId) || !reason?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'Valid journalId and reason are required', HttpStatus.BAD_REQUEST);
    }

    const reversal = await this.db.withTenantTx(actor.tenantId, async (tc) => {
      const origRes = await tc.query<{
        id: string;
        legal_entity_id: string;
        journal_number: string;
        currency: string;
        description: string;
        status: string;
      }>('SELECT id, legal_entity_id, journal_number, currency, description, status FROM erp.journals WHERE id = $1', [journalId]);
      if (origRes.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Journal not found', HttpStatus.NOT_FOUND);
      }
      const orig = origRes.rows[0];
      const linesRes = await tc.query<{ code: string; debit: string; credit: string; description: string }>(
        `SELECT a.code, jl.debit, jl.credit, jl.description
         FROM erp.journal_lines jl
         JOIN erp.accounts a ON a.tenant_id = jl.tenant_id AND a.id = jl.account_id
         WHERE jl.journal_id = $1`,
        [journalId],
      );

      const counterLines: JournalLineInput[] = linesRes.rows.map((l) => ({
        accountCode: l.code,
        description: `Reversal of ${orig.journal_number}: ${reason}`,
        debit: parseDecimalToMicros(l.credit) > 0n ? l.credit : '0',
        credit: parseDecimalToMicros(l.debit) > 0n ? l.debit : '0',
      }));

      return this.postJournalInTx(tc, {
        tenantId: actor.tenantId,
        legalEntityId: orig.legal_entity_id,
        postingDate,
        currency: orig.currency,
        description: `Reversal of ${orig.journal_number} (${reason})`,
        sourceType: 'journal_reversal',
        sourceId: orig.id,
        postingPurpose: 'reversal',
        reversedJournalId: orig.id,
        actorId: actor.userId,
        lines: counterLines,
      });
    });

    await this.policy.recordTenantAudit(actor.tenantId, {
      actualActorId: actor.userId,
      action: 'finance.journal.reversed',
      resourceType: 'journal',
      resourceId: reversal.id,
      summary: { originalJournalId: journalId, reason },
      correlationId: actor.correlationId,
    });

    return reversal;
  }

  async closePeriod(actor: TenantActorContext, periodId: string) {
    if (!UUID_REGEX.test(periodId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid periodId', HttpStatus.BAD_REQUEST);
    }
    const res = await this.db.withTenantTx(actor.tenantId, async (tc) => {
      const r = await tc.query<{ id: string; period_code: string }>(
        `UPDATE erp.fiscal_periods SET status = 'closed', closed_at = NOW(), closed_by = $1
         WHERE id = $2 RETURNING id, period_code`,
        [actor.userId, periodId],
      );
      if (r.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Fiscal period not found', HttpStatus.NOT_FOUND);
      }
      return r.rows[0];
    });
    await this.policy.recordTenantAudit(actor.tenantId, {
      actualActorId: actor.userId,
      action: 'finance.period.closed',
      resourceType: 'fiscal_period',
      resourceId: periodId,
      summary: { periodCode: res.period_code },
      correlationId: actor.correlationId,
    });
    return { id: res.id, periodCode: res.period_code, status: 'closed' };
  }

  async reopenPeriod(actor: TenantActorContext, periodId: string, reason: string) {
    if (!UUID_REGEX.test(periodId) || !reason?.trim()) {
      throw new DomainException('VALIDATION_ERROR', 'Valid periodId and reason are required to reopen a closed period', HttpStatus.BAD_REQUEST);
    }
    const res = await this.db.withTenantTx(actor.tenantId, async (tc) => {
      const r = await tc.query<{ id: string; period_code: string }>(
        `UPDATE erp.fiscal_periods SET status = 'open', reopen_reason = $1
         WHERE id = $2 RETURNING id, period_code`,
        [reason.trim(), periodId],
      );
      if (r.rows.length === 0) {
        throw new DomainException('NOT_FOUND', 'Fiscal period not found', HttpStatus.NOT_FOUND);
      }
      return r.rows[0];
    });
    await this.policy.recordTenantAudit(actor.tenantId, {
      actualActorId: actor.userId,
      action: 'finance.period.reopened',
      resourceType: 'fiscal_period',
      resourceId: periodId,
      summary: { periodCode: res.period_code, reason },
      correlationId: actor.correlationId,
    });
    return { id: res.id, periodCode: res.period_code, status: 'open', reason };
  }

  /**
   * Reconciled Trial Balance & Financial Statements (FIN 005).
   */
  async getFinancialStatements(actor: TenantActorContext, legalEntityId: string) {
    if (!UUID_REGEX.test(legalEntityId)) {
      throw new DomainException('VALIDATION_ERROR', 'Invalid legalEntityId', HttpStatus.BAD_REQUEST);
    }

    return this.db.withTenantTx(actor.tenantId, async (tc) => {
      const rows = await tc.query<{
        code: string;
        name_en: string;
        name_ar: string;
        account_type: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
        debit_sum: string;
        credit_sum: string;
      }>(
        `SELECT a.code, a.name_en, a.name_ar, a.account_type,
                COALESCE(SUM(jl.debit), 0)::text AS debit_sum,
                COALESCE(SUM(jl.credit), 0)::text AS credit_sum
         FROM erp.accounts a
         LEFT JOIN erp.journal_lines jl ON jl.tenant_id = a.tenant_id AND jl.account_id = a.id
         LEFT JOIN erp.journals j ON j.tenant_id = jl.tenant_id AND j.id = jl.journal_id AND j.status = 'posted'
         WHERE a.legal_entity_id = $1
         GROUP BY a.code, a.name_en, a.name_ar, a.account_type
         ORDER BY a.code ASC`,
        [legalEntityId],
      );

      let tbDebit = 0n;
      let tbCredit = 0n;
      let totalAssets = 0n;
      let totalLiabilities = 0n;
      let totalEquity = 0n;
      let totalRevenue = 0n;
      let totalExpenses = 0n;

      const trialBalance = rows.rows.map((r) => {
        const dr = parseDecimalToMicros(r.debit_sum);
        const cr = parseDecimalToMicros(r.credit_sum);
        tbDebit += dr;
        tbCredit += cr;

        if (r.account_type === 'asset') totalAssets += dr - cr;
        else if (r.account_type === 'liability') totalLiabilities += cr - dr;
        else if (r.account_type === 'equity') totalEquity += cr - dr;
        else if (r.account_type === 'revenue') totalRevenue += cr - dr;
        else if (r.account_type === 'expense') totalExpenses += dr - cr;

        return {
          code: r.code,
          nameEn: r.name_en,
          nameAr: r.name_ar,
          accountType: r.account_type,
          debit: formatMicrosToDecimal(dr),
          credit: formatMicrosToDecimal(cr),
          netBalance: formatMicrosToDecimal(
            r.account_type === 'asset' || r.account_type === 'expense' ? dr - cr : cr - dr,
          ),
        };
      });

      const netIncome = totalRevenue - totalExpenses;
      const liabilitiesPlusEquity = totalLiabilities + totalEquity + netIncome;

      return {
        legalEntityId,
        trialBalance: {
          rows: trialBalance,
          totalDebit: formatMicrosToDecimal(tbDebit),
          totalCredit: formatMicrosToDecimal(tbCredit),
          balanced: tbDebit === tbCredit,
        },
        incomeStatement: {
          revenue: formatMicrosToDecimal(totalRevenue),
          expenses: formatMicrosToDecimal(totalExpenses),
          netIncome: formatMicrosToDecimal(netIncome),
        },
        balanceSheet: {
          assets: formatMicrosToDecimal(totalAssets),
          liabilities: formatMicrosToDecimal(totalLiabilities),
          equity: formatMicrosToDecimal(totalEquity),
          currentEarnings: formatMicrosToDecimal(netIncome),
          liabilitiesAndEquity: formatMicrosToDecimal(liabilitiesPlusEquity),
          reconciled: totalAssets === liabilitiesPlusEquity,
        },
      };
    });
  }
}
