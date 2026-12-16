'use client';

import React, { useState } from 'react';
import { Locale } from '@erp-plus/shared';
import { ModuleGroupKey, UI_COPY } from '@/content/homepage';

type PreviewTabKey = 'overview' | 'finance' | 'sales' | 'inventory' | 'people';

interface TabSampleData {
  summary: { en: string; ar: string };
  capabilities: Array<{ en: string; ar: string }>;
  targetGroup: ModuleGroupKey;
  actionLabel: { en: string; ar: string };
  kpis: Array<{ label: { en: string; ar: string }; value: string; delta: { en: string; ar: string } }>;
  rows: Array<{ ref: string; detail: { en: string; ar: string }; amount: string; status: { en: string; ar: string }; tone: 'ok' | 'warn' | 'violet' }>;
}

const PREVIEW_DATA: Record<PreviewTabKey, TabSampleData> = {
  overview: {
    summary: {
      en: 'Executive snapshot across finance, sales, inventory, and approvals—all sourced from one balanced ERP+ ledger.',
      ar: 'نظرة تنفيذية موحدة عبر المالية والمبيعات والمخزون والموافقات من أستاذ ERP+ متوازن واحد.',
    },
    capabilities: [
      { en: 'Live cash position, receivables, and payables across branches', ar: 'متابعة النقد والذمم المدينة والدائنة عبر الفروع لحظياً' },
      { en: 'Cross-department approval queue with separation of duties', ar: 'قائمة موافقات موحدة بين الأقسام مع فصل الصلاحيات' },
      { en: 'Role-governed visibility respecting entity and branch scope', ar: 'رؤية محكومة بالأدوار تحترم نطاق الكيان والفرع' },
    ],
    targetGroup: 'enterprise',
    actionLabel: { en: 'Explore Enterprise & BI Modules', ar: 'استكشف وحدات ذكاء الأعمال والحوكمة' },
    kpis: [
      { label: { en: 'Cash Position (Sample)', ar: 'الموقف النقدي (عينة)' }, value: '$92,150', delta: { en: '2 Reconciled Accounts', ar: 'حسابان مسوّيان' } },
      { label: { en: 'Monthly Revenue', ar: 'إيرادات الشهر' }, value: '$148,400', delta: { en: 'Balanced GL · Period Open', ar: 'أستاذ متوازن · فترة مفتوحة' } },
      { label: { en: 'Pending Approvals', ar: 'موافقات معلقة' }, value: '4', delta: { en: 'PO · Leave · Payroll', ar: 'شراء · إجازات · رواتب' } },
    ],
    rows: [
      { ref: 'PO-2026-0194', detail: { en: 'Warehouse Replenishment', ar: 'توريد مخزون المستودع' }, amount: '$14,200', status: { en: 'Awaiting Approval', ar: 'بانتظار الاعتماد' }, tone: 'warn' },
      { ref: 'SO-2026-0418', detail: { en: 'Horizon Retail · Delivered', ar: 'الأفق للتجزئة · تم التسليم' }, amount: '$12,500', status: { en: 'Posted & Balanced', ar: 'مرحّل ومتوازن' }, tone: 'ok' },
      { ref: 'PR-2026-12', detail: { en: 'December Payroll Run', ar: 'مسير رواتب ديسمبر' }, amount: '$34,900', status: { en: 'Dual Approval', ar: 'اعتماد مزدوج' }, tone: 'violet' },
    ],
  },
  finance: {
    summary: {
      en: 'Immutable double-entry journals, fiscal period locks, multi-currency FX snapshots, and zero-variance statements.',
      ar: 'قيود يومية مزدوجة غير قابلة للتعديل، إقفال فترات، لقطات صرف متعددة العملات، وقوائم متطابقة.',
    },
    capabilities: [
      { en: 'Immutable posted journals with linked reversals and audit trails', ar: 'قيود مرحّلة غير قابلة للتعديل مع قيود عكسية مرتبطة' },
      { en: 'Automated 3-way match holds on supplier bill variances', ar: 'حجز تلقائي لفواتير الموردين عند فروقات المطابقة الثلاثية' },
      { en: 'Reconciled trial balance, P&L, balance sheet, and cash flow', ar: 'ميزان مراجعة وقائمة دخل وميزانية وتدفقات نقدية متطابقة' },
    ],
    targetGroup: 'finance',
    actionLabel: { en: 'Explore Finance Modules', ar: 'استكشف وحدات المالية' },
    kpis: [
      { label: { en: 'Trial Balance Variance', ar: 'فرق ميزان المراجعة' }, value: '$0.00', delta: { en: 'Debits = Credits', ar: 'المدين = الدائن' } },
      { label: { en: 'Open Receivables', ar: 'الذمم المدينة' }, value: '$31,420', delta: { en: '6 Open Invoices', ar: '6 فواتير مفتوحة' } },
      { label: { en: 'Bills On Match Hold', ar: 'فواتير قيد المراجعة' }, value: '1', delta: { en: 'Tolerance Review', ar: 'فحص حد السماح' } },
    ],
    rows: [
      { ref: 'GL-9041', detail: { en: 'Receipt Allocation · SO-418', ar: 'تخصيص سند قبض · 418' }, amount: '$12,500', status: { en: 'Immutable', ar: 'محمي من التعديل' }, tone: 'ok' },
      { ref: 'GL-9040', detail: { en: 'Weighted Avg COGS Post', ar: 'ترحيل تكلفة البضاعة' }, amount: '$7,840', status: { en: 'Auto-Linked', ar: 'مرتبط تلقائياً' }, tone: 'ok' },
      { ref: 'GL-9039', detail: { en: 'Linked Credit Reversal', ar: 'قيد عكسي لإشعار دائن' }, amount: '$1,120', status: { en: 'Audited', ar: 'مدقق' }, tone: 'violet' },
    ],
  },
  sales: {
    summary: {
      en: 'Manage quotations, confirmed sales orders, partial deliveries, linked invoices, and customer portal claims.',
      ar: 'إدارة عروض الأسعار وأوامر البيع المعتمدة والتسليم الجزئي والفواتير ومطالبات بوابة العملاء.',
    },
    capabilities: [
      { en: 'Atomic stock reservation the moment an order is confirmed', ar: 'حجز مخزني فوري لحظة اعتماد أمر البيع' },
      { en: 'Partial deliveries linked cleanly to invoices and receipts', ar: 'ربط التسليم الجزئي بالفواتير وسندات القبض تلقائياً' },
      { en: 'Controlled returns that restore stock and post credit reversals', ar: 'مرتجعات مضبوطة تعيد المخزون وترحّل إشعاراً دائناً' },
    ],
    targetGroup: 'customers',
    actionLabel: { en: 'Explore Customer & Sales Modules', ar: 'استكشف وحدات العملاء والمبيعات' },
    kpis: [
      { label: { en: 'Open Quotations', ar: 'عروض أسعار مفتوحة' }, value: '18', delta: { en: '$64,800 Pipeline', ar: '64,800$ قيمة تقديرية' } },
      { label: { en: 'Confirmed Orders', ar: 'أوامر بيع معتمدة' }, value: '11', delta: { en: 'Stock Reserved', ar: 'المخزون محجوز' } },
      { label: { en: 'Customer Portal Claims', ar: 'مطالبات البوابة' }, value: '2', delta: { en: 'Scoped Access', ar: 'وصول معزول' } },
    ],
    rows: [
      { ref: 'SO-2026-0418', detail: { en: 'Horizon Retail · 2/2 Delivered', ar: 'الأفق للتجزئة · تسليم كامل' }, amount: '$12,500', status: { en: 'Invoiced', ar: 'مفوترة' }, tone: 'ok' },
      { ref: 'SO-2026-0419', detail: { en: 'Gulf Distribution · Hub A', ar: 'توزيع الخليج · المستودع أ' }, amount: '$19,800', status: { en: 'Reserved', ar: 'محجوز' }, tone: 'violet' },
      { ref: 'RTN-2026-014', detail: { en: 'Controlled Return · Restocked', ar: 'مرتجع مضبوط · أعيد للمخزون' }, amount: '$640', status: { en: 'Credit Linked', ar: 'إشعار مرتبط' }, tone: 'warn' },
    ],
  },
  inventory: {
    summary: {
      en: 'Append-only warehouse ledger with weighted average valuation, negative-stock protection, and quality holds.',
      ar: 'سجل حركات مستودعات تراكمي بتقييم المتوسط المرجح ومنع الرصيد السالب وحجز الجودة.',
    },
    capabilities: [
      { en: 'Append-only stock moves preventing silent historical edits', ar: 'سجل حركات تراكمي يمنع التعديل الصامت على السجلات السابقة' },
      { en: 'Weighted average inventory valuation synced with general ledger', ar: 'تقييم بالمتوسط المرجح متطابق مع الأستاذ العام' },
      { en: 'Quality holds blocking stock release until inspection passes', ar: 'حجز الجودة يمنع صرف الدفعات قبل اجتياز الفحص' },
    ],
    targetGroup: 'operations',
    actionLabel: { en: 'Explore Operations Modules', ar: 'استكشف وحدات العمليات والمخزون' },
    kpis: [
      { label: { en: 'On-Hand Valuation', ar: 'قيمة المخزون' }, value: '$112,600', delta: { en: 'Weighted Average', ar: 'متوسط مرجح' } },
      { label: { en: 'Reserved Stock', ar: 'كميات محجوزة' }, value: '340', delta: { en: 'Negative Stock Blocked', ar: 'منع الرصيد السالب' } },
      { label: { en: 'Quality Hold Batches', ar: 'دفعات قيد الفحص' }, value: '1', delta: { en: 'Awaiting QC Pass', ar: 'بانتظار الجودة' } },
    ],
    rows: [
      { ref: 'MOV-7712', detail: { en: 'PO Receipt · Industrial Valves', ar: 'استلام شراء · صمامات صناعية' }, amount: '+120', status: { en: 'Valued', ar: 'مقيّم' }, tone: 'ok' },
      { ref: 'MOV-7711', detail: { en: 'Sales Dispatch · SO-0418', ar: 'صرف مبيعات · أمر 0418' }, amount: '-45', status: { en: 'Posted to GL', ar: 'مرحّل للمالية' }, tone: 'ok' },
      { ref: 'QC-BATCH-09', detail: { en: 'Production Batch · Hold', ar: 'دفعة إنتاج · حجز جودة' }, amount: '60', status: { en: 'Quality Hold', ar: 'حجز جودة' }, tone: 'warn' },
    ],
  },
  people: {
    summary: {
      en: 'Governed HR records with server-side salary/IBAN masking, leave workflows, project timesheets, and validated payroll.',
      ar: 'سجلات موارد بشرية محكومة بحجب الرواتب والحسابات، موافقات الإجازات، ساعات المشاريع، والرواتب المعتمدة.',
    },
    capabilities: [
      { en: 'Server-side masking of salary, IBAN, and national IDs by role', ar: 'حجب خادمي للرواتب والحسابات البنكية والهويات حسب الدور' },
      { en: 'Preparer-vs-approver separation on payroll runs & leave approvals', ar: 'فصل مهام المُعد والمُعتمد في مسيرات الرواتب والإجازات' },
      { en: 'Employee self-service seats separated from internal ERP access', ar: 'مقاعد خدمة ذاتية للموظفين معزولة عن صلاحيات ERP الداخلية' },
    ],
    targetGroup: 'people_projects',
    actionLabel: { en: 'Explore People & Projects Modules', ar: 'استكشف وحدات الموارد والمشاريع' },
    kpis: [
      { label: { en: 'Active Employees (Sample)', ar: 'الموظفون النشطون' }, value: '42', delta: { en: 'Field Masking Active', ar: 'الحجب الخادمي مفعل' } },
      { label: { en: 'Approved Project Hours', ar: 'ساعات مشاريع معتمدة' }, value: '312 h', delta: { en: 'Duplicate Billing Guarded', ar: 'منع تكرار الفوترة' } },
      { label: { en: 'Payroll Country Pack', ar: 'حزمة دولة الرواتب' }, value: 'Validated', delta: { en: 'Country-Specific', ar: 'معتمدة حسب الدولة' } },
    ],
    rows: [
      { ref: 'LV-2026-084', detail: { en: 'Annual Leave · Manager Routed', ar: 'إجازة سنوية · محالة للمدير' }, amount: '5 days', status: { en: 'Approved', ar: 'معتمدة' }, tone: 'ok' },
      { ref: 'PRJ-BILL-19', detail: { en: 'Milestone Billing · Posted', ar: 'فوترة مرحلة مشروع' }, amount: '$8,400', status: { en: 'Invoiced', ar: 'مفوترة' }, tone: 'ok' },
      { ref: 'EMP-SALARY', detail: { en: 'HR Officer View · Salary & IBAN', ar: 'عرض الموارد · الراتب وIBAN' }, amount: '••••••', status: { en: 'Server Masked', ar: 'محجوب خادمياً' }, tone: 'violet' },
    ],
  },
};

export function InteractivePreview({
  locale,
  onExploreGroup,
}: {
  locale: Locale;
  onExploreGroup: (group: ModuleGroupKey) => void;
}) {
  const t = UI_COPY[locale].preview;
  const [activeTab, setActiveTab] = useState<PreviewTabKey>('overview');
  const data = PREVIEW_DATA[activeTab];
  const tabs: PreviewTabKey[] = ['overview', 'finance', 'sales', 'inventory', 'people'];

  return (
    <div>
      <div className="hp-tablist" role="tablist" aria-label={t.eyebrow}>
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            id={`preview-tab-${tab}`}
            aria-selected={activeTab === tab}
            aria-controls={`preview-panel-${tab}`}
            className="hp-tab"
            onClick={() => setActiveTab(tab)}
          >
            {t.tabs[tab]}
          </button>
        ))}
      </div>

      <div
        id={`preview-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`preview-tab-${activeTab}`}
        className="hp-preview-card"
      >
        <div className="hp-preview-grid" style={{ marginTop: 0, alignItems: 'start' }}>
          {/* Left: Explanation + 3 capabilities + contextual action */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ margin: 0, fontSize: '1.02rem', color: 'var(--hp-navy)', fontWeight: 600, lineHeight: 1.6 }}>
              {locale === 'ar' ? data.summary.ar : data.summary.en}
            </p>
            <ul className="hp-list-clean">
              {data.capabilities.map((cap, idx) => (
                <li key={idx}>{locale === 'ar' ? cap.ar : cap.en}</li>
              ))}
            </ul>
            <div>
              <a
                href="#modules"
                className="hp-btn hp-btn-sm hp-btn-outline"
                onClick={() => onExploreGroup(data.targetGroup)}
              >
                {locale === 'ar' ? data.actionLabel.ar : data.actionLabel.en}
              </a>
            </div>
          </div>

          {/* Right: Live illustrative KPIs + transactions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="hp-kpi-strip">
              {data.kpis.map((kpi, idx) => (
                <div key={idx} className="hp-kpi-box">
                  <div className="hp-kpi-label">{locale === 'ar' ? kpi.label.ar : kpi.label.en}</div>
                  <div className="hp-kpi-value hp-num ltr-inline">{kpi.value}</div>
                  <div className="hp-kpi-meta">{locale === 'ar' ? kpi.delta.ar : kpi.delta.en}</div>
                </div>
              ))}
            </div>

            <div className="hp-mini-panel">
              <div className="hp-table-wrap">
                <table className="hp-table">
                  <thead>
                    <tr>
                      <th>{locale === 'ar' ? 'المرجع' : 'Ref'}</th>
                      <th>{locale === 'ar' ? 'التفاصيل' : 'Detail'}</th>
                      <th>{locale === 'ar' ? 'القيمة' : 'Value'}</th>
                      <th>{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row) => (
                      <tr key={row.ref}>
                        <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          <span className="ltr-inline">{row.ref}</span>
                        </td>
                        <td>{locale === 'ar' ? row.detail.ar : row.detail.en}</td>
                        <td className="hp-num" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          <span className="ltr-inline">{row.amount}</span>
                        </td>
                        <td>
                          <span
                            className={`hp-badge ${
                              row.tone === 'ok'
                                ? 'hp-badge-ok'
                                : row.tone === 'warn'
                                ? 'hp-badge-warn'
                                : 'hp-badge-violet'
                            }`}
                          >
                            {locale === 'ar' ? row.status.ar : row.status.en}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
