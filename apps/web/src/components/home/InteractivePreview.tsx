'use client';

import React, { useState } from 'react';
import { Locale } from '@erp-plus/shared';
import { UI_COPY } from '@/content/homepage';

type PreviewTabKey = 'executive' | 'finance' | 'sales' | 'inventory' | 'people';

interface TabSampleData {
  summary: { en: string; ar: string };
  kpis: Array<{ label: { en: string; ar: string }; value: string; delta: { en: string; ar: string } }>;
  chartTitle: { en: string; ar: string };
  bars: Array<{ label: { en: string; ar: string }; pct: number; color: string }>;
  tableTitle: { en: string; ar: string };
  rows: Array<{ ref: string; detail: { en: string; ar: string }; amount: string; status: { en: string; ar: string }; tone: 'ok' | 'warn' | 'violet' }>;
}

const PREVIEW_DATA: Record<PreviewTabKey, TabSampleData> = {
  executive: {
    summary: {
      en: 'Unified executive snapshot for fictional Al-Noor Trading Co. across two branches and core finance, sales, and inventory ledgers.',
      ar: 'نظرة تنفيذية موحدة لشركة النور للتجارة (بيانات افتراضية) عبر فرعين ودفاتر المالية والمبيعات والمخزون.',
    },
    kpis: [
      { label: { en: 'Monthly Revenue (Sample)', ar: 'إيرادات الشهر (عينة)' }, value: '$148,400', delta: { en: 'Balanced GL · Period Open', ar: 'أستاذ متوازن · الفترة مفتوحة' } },
      { label: { en: 'Cash & Bank Balance', ar: 'رصيد النقد والبنوك' }, value: '$92,150', delta: { en: '2 Reconciled Accounts', ar: 'حسابان مسوّيان' } },
      { label: { en: 'Pending Approvals', ar: 'موافقات بانتظار الاعتماد' }, value: '4', delta: { en: 'POs · Leave · Payroll', ar: 'شراء · إجازات · رواتب' } },
    ],
    chartTitle: { en: 'Department Activity Index (Illustrative)', ar: 'مؤشر نشاط الأقسام (توضيحي)' },
    bars: [
      { label: { en: 'Finance', ar: 'المالية' }, pct: 86, color: '#142B45' },
      { label: { en: 'Sales', ar: 'المبيعات' }, pct: 74, color: '#16B8A6' },
      { label: { en: 'Inventory', ar: 'المخزون' }, pct: 68, color: '#7565D8' },
      { label: { en: 'Operations', ar: 'العمليات' }, pct: 62, color: '#0D7A6E' },
    ],
    tableTitle: { en: 'Cross-Department Approval Queue', ar: 'قائمة الموافقات بين الأقسام' },
    rows: [
      { ref: 'PO-2026-0194', detail: { en: 'Warehouse Stock Replenishment', ar: 'توريد مخزون المستودع الرئيسي' }, amount: '$14,200', status: { en: 'Awaiting Approval', ar: 'بانتظار الاعتماد' }, tone: 'warn' },
      { ref: 'JRN-2026-0881', detail: { en: 'Sales Invoice Batch Posting', ar: 'ترحيل دفعة فواتير مبيعات' }, amount: '$28,650', status: { en: 'Posted & Balanced', ar: 'مرحّل ومتوازن' }, tone: 'ok' },
      { ref: 'PR-2026-12', detail: { en: 'December Payroll Run (Prepared)', ar: 'مسير رواتب ديسمبر (مُعد)' }, amount: '$34,900', status: { en: 'Dual Approval', ar: 'يتطلب معتمداً آخر' }, tone: 'violet' },
    ],
  },
  finance: {
    summary: {
      en: 'Immutable double-entry journals, fiscal period locks, and reconciled financial statements with exact fixed-point decimal math.',
      ar: 'قيود يومية مزدوجة غير قابلة للتعديل، إقفال فترات مالية، وقوائم متطابقة بحسابات عشرية دقيقة.',
    },
    kpis: [
      { label: { en: 'Trial Balance Variance', ar: 'فرق ميزان المراجعة' }, value: '$0.00', delta: { en: 'Debits = Credits Verified', ar: 'توازن المدين والدائن مؤكد' } },
      { label: { en: 'Open Receivables', ar: 'الذمم المدينة المفتوحة' }, value: '$31,420', delta: { en: '6 Invoices · 2 Due Soon', ar: '6 فواتير · 2 تستحق قريباً' } },
      { label: { en: 'Payables On Hold', ar: 'فواتير موردين قيد المراجعة' }, value: '1', delta: { en: '3-Way Match Tolerance', ar: 'فرق مطابقة ثلاثية' } },
    ],
    chartTitle: { en: 'Account Class Composition (Illustrative)', ar: 'توزيع فئات الحسابات (توضيحي)' },
    bars: [
      { label: { en: 'Assets', ar: 'الأصول' }, pct: 90, color: '#142B45' },
      { label: { en: 'Revenue', ar: 'الإيرادات' }, pct: 72, color: '#16B8A6' },
      { label: { en: 'Expenses', ar: 'المصروفات' }, pct: 54, color: '#7565D8' },
      { label: { en: 'Liabilities', ar: 'الالتزامات' }, pct: 41, color: '#52657A' },
    ],
    tableTitle: { en: 'Recent Posted General Ledger Journals', ar: 'أحدث قيود الأستاذ العام المرحّلة' },
    rows: [
      { ref: 'GL-9041', detail: { en: 'Customer Receipt Allocation · SO-418', ar: 'تخصيص سند قبض · أمر بيع 418' }, amount: '$12,500', status: { en: 'Immutable', ar: 'غير قابل للتعديل' }, tone: 'ok' },
      { ref: 'GL-9040', detail: { en: 'COGS Weighted Average Dispatch', ar: 'تكلفة البضاعة بالمتوسط المرجح' }, amount: '$7,840', status: { en: 'Auto-Linked', ar: 'مرتبط تلقائياً' }, tone: 'ok' },
      { ref: 'GL-9039', detail: { en: 'Linked Reversal · Credit Memo', ar: 'قيد عكسي مرتبط · إشعار دائن' }, amount: '$1,120', status: { en: 'Audited', ar: 'مدقق' }, tone: 'violet' },
    ],
  },
  sales: {
    summary: {
      en: 'Track quotations through approved sales orders, partial deliveries, linked customer invoices, and controlled returns.',
      ar: 'متابعة عروض الأسعار وأوامر البيع المعتمدة والتسليم الجزئي والفواتير والمرتجعات المضبوطة.',
    },
    kpis: [
      { label: { en: 'Open Quotations', ar: 'عروض أسعار مفتوحة' }, value: '18', delta: { en: '$64,800 Pipeline (Sample)', ar: '64,800$ قيمة تقديرية' } },
      { label: { en: 'Confirmed Sales Orders', ar: 'أوامر بيع معتمدة' }, value: '11', delta: { en: 'Stock Reserved Atomically', ar: 'حجز مخزني فوري' } },
      { label: { en: 'Customer Portal Claims', ar: 'مطالبات بوابة العملاء' }, value: '2', delta: { en: 'Internal Notes Hidden', ar: 'الملاحظات الداخلية مخفية' } },
    ],
    chartTitle: { en: 'Order Fulfilment Funnel (Illustrative)', ar: 'مراحل تنفيذ المبيعات (توضيحي)' },
    bars: [
      { label: { en: 'Quoted', ar: 'عروض أسعار' }, pct: 95, color: '#7565D8' },
      { label: { en: 'Ordered', ar: 'أوامر بيع' }, pct: 76, color: '#142B45' },
      { label: { en: 'Delivered', ar: 'تم التسليم' }, pct: 69, color: '#16B8A6' },
      { label: { en: 'Collected', ar: 'تم التحصيل' }, pct: 61, color: '#0D7A6E' },
    ],
    tableTitle: { en: 'Active Sales Orders', ar: 'أوامر البيع النشطة' },
    rows: [
      { ref: 'SO-2026-0418', detail: { en: 'Horizon Retail LLC · Partial 2/2', ar: 'شركة الأفق للتجزئة · تسليم 2/2' }, amount: '$12,500', status: { en: 'Invoiced', ar: 'مفوتر' }, tone: 'ok' },
      { ref: 'SO-2026-0419', detail: { en: 'Gulf Distribution · Warehouse A', ar: 'توزيع الخليج · المستودع أ' }, amount: '$19,800', status: { en: 'Reserved', ar: 'محجوز' }, tone: 'violet' },
      { ref: 'RTN-2026-014', detail: { en: 'Controlled Return · Restocked', ar: 'مرتجع مضبوط · أعيد للمخزون' }, amount: '$640', status: { en: 'Credit Linked', ar: 'إشعار مرتبط' }, tone: 'warn' },
    ],
  },
  inventory: {
    summary: {
      en: 'Append-only stock ledger preventing negative balances, tracking weighted average costs, and enforcing quality holds.',
      ar: 'سجل حركات مخزنية تراكمي يمنع الرصيد السالب ويحسب المتوسط المرجح ويفرض حجز الجودة.',
    },
    kpis: [
      { label: { en: 'On-Hand Valuation', ar: 'قيمة المخزون المتاح' }, value: '$112,600', delta: { en: 'Weighted Average Cost', ar: 'تقييم بالمتوسط المرجح' } },
      { label: { en: 'Reserved Quantities', ar: 'كميات محجوزة' }, value: '340 units', delta: { en: 'Zero Negative Stock', ar: 'منع الرصيد السالب مفعل' } },
      { label: { en: 'Quality Hold Batches', ar: 'دفعات قيد حجز الجودة' }, value: '1', delta: { en: 'Blocked Until QC Pass', ar: 'محجوزة حتى الفحص' } },
    ],
    chartTitle: { en: 'Warehouse Utilisation (Illustrative)', ar: 'توزيع المخزون بالمستودعات (توضيحي)' },
    bars: [
      { label: { en: 'Main Hub', ar: 'المستودع الرئيسي' }, pct: 82, color: '#142B45' },
      { label: { en: 'Branch North', ar: 'فرع الشمال' }, pct: 58, color: '#16B8A6' },
      { label: { en: 'Production WIP', ar: 'تحت التشغيل' }, pct: 39, color: '#7565D8' },
      { label: { en: 'QC Quarantine', ar: 'حجز الجودة' }, pct: 18, color: '#B54708' },
    ],
    tableTitle: { en: 'Latest Append-Only Stock Moves', ar: 'أحدث حركات المخزون التراكمية' },
    rows: [
      { ref: 'MOV-7712', detail: { en: 'PO Receipt · Industrial Valves (120)', ar: 'استلام شراء · صمامات صناعية (120)' }, amount: '+120', status: { en: 'Valued', ar: 'مقيّم' }, tone: 'ok' },
      { ref: 'MOV-7711', detail: { en: 'Sales Dispatch · SO-2026-0418', ar: 'صرف مبيعات · أمر بيع 418' }, amount: '-45', status: { en: 'Posted to GL', ar: 'مرحّل للمالية' }, tone: 'ok' },
      { ref: 'QC-BATCH-09', detail: { en: 'Finished Batch · Awaiting Inspection', ar: 'دفعة إنتاج · بانتظار فحص الجودة' }, amount: '60', status: { en: 'Quality Hold', ar: 'حجز جودة' }, tone: 'warn' },
    ],
  },
  people: {
    summary: {
      en: 'Role-governed HR records with field-level salary/IBAN masking, leave workflows, project timesheets, and maintenance orders.',
      ar: 'سجلات موارد بشرية محكومة بحجب الرواتب والحسابات، موافقات الإجازات، ساعات المشاريع، وأوامر الصيانة.',
    },
    kpis: [
      { label: { en: 'Active Employees (Sample)', ar: 'الموظفون النشطون (عينة)' }, value: '42', delta: { en: 'Field Masking Active', ar: 'حجب الحقول الحساسة مفعل' } },
      { label: { en: 'Approved Project Hours', ar: 'ساعات مشاريع معتمدة' }, value: '312 h', delta: { en: 'Duplicate Billing Blocked', ar: 'منع الفوترة المكررة' } },
      { label: { en: 'Maintenance Orders', ar: 'أوامر الصيانة' }, value: '5', delta: { en: '3 Completed · 2 Open', ar: '3 مكتملة · 2 مفتوحة' } },
    ],
    chartTitle: { en: 'Operational Readiness (Illustrative)', ar: 'جاهزية العمليات (توضيحي)' },
    bars: [
      { label: { en: 'HR & Leave', ar: 'الموارد البشرية' }, pct: 88, color: '#16B8A6' },
      { label: { en: 'Projects', ar: 'المشاريع' }, pct: 79, color: '#7565D8' },
      { label: { en: 'Maintenance', ar: 'الصيانة' }, pct: 71, color: '#142B45' },
      { label: { en: 'ESS Portal', ar: 'بوابة الموظفين' }, pct: 84, color: '#0D7A6E' },
    ],
    tableTitle: { en: 'People & Operations Activity', ar: 'أنشطة الموارد البشرية والعمليات' },
    rows: [
      { ref: 'LV-2026-084', detail: { en: 'Annual Leave · Manager Routed', ar: 'إجازة سنوية · محالة للمدير' }, amount: '5 days', status: { en: 'Approved', ar: 'معتمدة' }, tone: 'ok' },
      { ref: 'PRJ-BILL-19', detail: { en: 'Implementation Milestone · Billed', ar: 'مرحلة مشروع · تمت الفوترة' }, amount: '$8,400', status: { en: 'Posted to AR', ar: 'مرحّلة للذمم' }, tone: 'ok' },
      { ref: 'EMP-SALARY', detail: { en: 'HR Officer View · Salary & IBAN', ar: 'عرض موظف الموارد · الراتب وIBAN' }, amount: '••••••', status: { en: 'Server Masked', ar: 'محجوب خادمياً' }, tone: 'violet' },
    ],
  },
};

export function InteractivePreview({ locale }: { locale: Locale }) {
  const t = UI_COPY[locale].preview;
  const [activeTab, setActiveTab] = useState<PreviewTabKey>('executive');
  const data = PREVIEW_DATA[activeTab];
  const tabs: PreviewTabKey[] = ['executive', 'finance', 'sales', 'inventory', 'people'];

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
        <p style={{ margin: '0 0 18px', color: 'var(--hp-muted)', fontSize: '0.96rem' }}>
          {locale === 'ar' ? data.summary.ar : data.summary.en}
        </p>

        <div className="hp-kpi-strip">
          {data.kpis.map((kpi, idx) => (
            <div key={idx} className="hp-kpi-box">
              <div className="hp-kpi-label">{locale === 'ar' ? kpi.label.ar : kpi.label.en}</div>
              <div className="hp-kpi-value">{kpi.value}</div>
              <div className="hp-kpi-meta">{locale === 'ar' ? kpi.delta.ar : kpi.delta.en}</div>
            </div>
          ))}
        </div>

        <div className="hp-preview-grid">
          <div className="hp-mini-panel">
            <div className="hp-mini-panel-title">
              <span>{locale === 'ar' ? data.chartTitle.ar : data.chartTitle.en}</span>
              <span className="hp-badge hp-badge-neutral">{locale === 'ar' ? 'بيانات عينة' : 'Sample Data'}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {data.bars.map((bar, idx) => (
                <div key={idx}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', fontWeight: 600, marginBottom: 4 }}>
                    <span>{locale === 'ar' ? bar.label.ar : bar.label.en}</span>
                    <span>{bar.pct}%</span>
                  </div>
                  <div style={{ height: 10, borderRadius: 999, background: 'var(--hp-surface-alt)', overflow: 'hidden' }}>
                    <div style={{ width: `${bar.pct}%`, height: '100%', background: bar.color, borderRadius: 999 }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="hp-mini-panel">
            <div className="hp-mini-panel-title">
              <span>{locale === 'ar' ? data.tableTitle.ar : data.tableTitle.en}</span>
            </div>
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
                      <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{row.ref}</td>
                      <td>{locale === 'ar' ? row.detail.ar : row.detail.en}</td>
                      <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{row.amount}</td>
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
  );
}
