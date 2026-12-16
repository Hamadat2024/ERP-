import { Locale } from '@erp-plus/shared';

export interface BilingualText {
  en: string;
  ar: string;
}

export type ModuleGroupKey =
  | 'finance'
  | 'customers'
  | 'operations'
  | 'people_projects'
  | 'enterprise';

export type AvailabilityStatus = 'available' | 'country_config' | 'enterprise';

export interface HomepageModule {
  key: string;
  catalogueCode: string;
  group: ModuleGroupKey;
  icon: string;
  name: BilingualText;
  description: BilingualText;
  capabilities: [BilingualText, BilingualText, BilingualText];
  packageEligibility: BilingualText;
  availability: AvailabilityStatus;
  requiresCountryConfig?: boolean;
  dependencies: string[];
}

export interface HomepagePackage {
  code: 'starter' | 'business' | 'enterprise';
  name: BilingualText;
  audience: BilingualText;
  summary: BilingualText;
  highlighted?: boolean;
  quotas: {
    internalUsers: number;
    essSeats: number;
    portalSeats: number;
    legalEntities: number;
    branches: number;
    storageGb: number;
  };
  trialDays: number;
  graceDays: number;
  includedModules: string[];
  addons: BilingualText;
  support: BilingualText;
  billingPeriods: BilingualText;
  ctaLabel: BilingualText;
  ctaAction: 'trial' | 'demo';
}

export interface WorkflowStepDetail {
  label: BilingualText;
  moduleCode: string;
  explanation: BilingualText;
  uiSnippetTitle: BilingualText;
  uiSnippetValue: string;
  uiSnippetStatus: BilingualText;
}

export interface HomepageWorkflow {
  id: string;
  title: BilingualText;
  summary: BilingualText;
  steps: WorkflowStepDetail[];
  modules: string[];
  outcome: BilingualText;
}

export interface FaqItem {
  id: string;
  question: BilingualText;
  answer: BilingualText;
  isOperatorFaq?: boolean;
}

export const SITE_CONFIG = {
  productName: 'ERP+',
  operatorName: 'Value Plus Ltd',
  operatorStatementEn: 'ERP+ is operated by Value Plus Ltd.',
  operatorStatementAr: 'تتولى شركة Value Plus Ltd تشغيل منصة ERP+.',
  heroOperatorEn: 'Operated by Value Plus Ltd.',
  heroOperatorAr: 'بإدارة وتشغيل شركة Value Plus Ltd.',
  corporateUrl: 'https://www.valueplus-sd.com',
  corporateDisplay: 'www.valueplus-sd.com',
  contactEmail: 'info@valueplus-sd.com',
  contactMailto: 'mailto:info@valueplus-sd.com',
  productionUrl: process.env.NEXT_PUBLIC_SITE_URL || 'https://erp-plus-git-main-mohamed-el-kheir.vercel.app',
  commercialPricingApproved: process.env.NEXT_PUBLIC_COMMERCIAL_PRICING_APPROVED === 'true',
  termsVersion: '2026-12',
} as const;

export const MODULE_GROUPS: Array<{ key: ModuleGroupKey; label: BilingualText; summary: BilingualText }> = [
  {
    key: 'finance',
    label: { en: 'Finance', ar: 'المالية' },
    summary: { en: 'Accounting, budgets, fixed assets & financial reporting', ar: 'المحاسبة والموازنات والأصول الثابتة والتقارير المالية' },
  },
  {
    key: 'customers',
    label: { en: 'Customers', ar: 'العملاء' },
    summary: { en: 'CRM, sales, commerce & customer portals', ar: 'إدارة العملاء والمبيعات والتجارة وبوابات العملاء' },
  },
  {
    key: 'operations',
    label: { en: 'Operations', ar: 'العمليات' },
    summary: { en: 'Procurement, inventory, POS, manufacturing, quality & maintenance', ar: 'المشتريات والمخزون ونقاط البيع والتصنيع والجودة والصيانة' },
  },
  {
    key: 'people_projects',
    label: { en: 'People & Projects', ar: 'الموارد البشرية والمشاريع' },
    summary: { en: 'Human resources, payroll, projects & employee self-service', ar: 'الموارد البشرية والرواتب والمشاريع والخدمة الذاتية للموظفين' },
  },
  {
    key: 'enterprise',
    label: { en: 'Enterprise', ar: 'المؤسسات' },
    summary: { en: 'Approvals, documents, BI & group management', ar: 'الموافقات والمستندات وذكاء الأعمال وإدارة المجموعة' },
  },
];

export const HOMEPAGE_MODULES: HomepageModule[] = [
  // FINANCE
  {
    key: 'M01-ACC',
    catalogueCode: 'M01',
    group: 'finance',
    icon: 'ledger',
    name: { en: 'Accounting & General Ledger', ar: 'المحاسبة والأستاذ العام' },
    description: {
      en: 'Balanced double-entry journals, receivables, payables, cash management, and locked fiscal periods.',
      ar: 'قيود يومية مزدوجة متوازنة، ذمم مدينة ودائنة، إدارة النقد، وإقفال الفترات المالية.',
    },
    capabilities: [
      { en: 'Immutable posted journals with linked reversals', ar: 'قيود مرحّلة غير قابلة للتعديل مع قيود عكسية مرتبطة' },
      { en: 'Multi-currency FX snapshots and bank reconciliation', ar: 'لقطات أسعار الصرف متعددة العملات وتسوية البنوك' },
      { en: 'Automatic source-document posting without duplicates', ar: 'ترحيل آلي من المستندات التشغيلية دون تكرار' },
    ],
    packageEligibility: { en: 'Starter (Core) · Business & Enterprise (Full)', ar: 'الأساسية (أساسي) · الأعمال والمؤسسات (كامل)' },
    availability: 'available',
    requiresCountryConfig: true,
    dependencies: ['M16'],
  },
  {
    key: 'M01-BUD',
    catalogueCode: 'M01',
    group: 'finance',
    icon: 'reporting',
    name: { en: 'Budgets & Cost Control', ar: 'الموازنات وضبط التكاليف' },
    description: {
      en: 'Track departmental budgets against actual posted revenue and expenditure across branches.',
      ar: 'مقارنة الموازنات التقديرية للأقسام والفروع بالأداء الفعلي المرحّل في الأستاذ العام.',
    },
    capabilities: [
      { en: 'Entity and department budget allocation periods', ar: 'توزيع الموازنات على الكيانات والأقسام والفترات' },
      { en: 'Live variance tracking against posted journals', ar: 'متابعة الانحرافات لحظياً مقارنة بالقيود المرحّلة' },
      { en: 'Approval visibility for spend over budget', ar: 'وضوح لموافقات المصروفات المتجاوزة للموازنة' },
    ],
    packageEligibility: { en: 'Business & Enterprise', ar: 'الأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M01', 'M16'],
  },
  {
    key: 'M01-AST',
    catalogueCode: 'M01',
    group: 'finance',
    icon: 'maintenance',
    name: { en: 'Fixed Assets', ar: 'الأصول الثابتة' },
    description: {
      en: 'Manage fixed asset registers, acquisition links, depreciation schedules, and disposals.',
      ar: 'إدارة سجل الأصول الثابتة وربطها بالمشتريات وجداول الإهلاك والاستبعاد.',
    },
    capabilities: [
      { en: 'Asset register tied to legal entities and branches', ar: 'سجل أصول مرتبط بالكيانات القانونية والفروع' },
      { en: 'Structured depreciation posting to GL accounts', ar: 'ترحيل منظم لقيود الإهلاك إلى حسابات الأستاذ العام' },
      { en: 'Lifecycle linkage with Maintenance (M10)', ar: 'تكامل دورة حياة الأصل مع وحدة الصيانة (M10)' },
    ],
    packageEligibility: { en: 'Business & Enterprise', ar: 'الأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M01', 'M16'],
  },
  {
    key: 'M14-FIN',
    catalogueCode: 'M14',
    group: 'finance',
    icon: 'ledger',
    name: { en: 'Financial Reporting', ar: 'التقارير المالية' },
    description: {
      en: 'Generate reconciled trial balances, income statements, balance sheets, and cash flow reports.',
      ar: 'إصدار ميزان المراجعة وقائمة الدخل والميزانية العمومية والتدفقات النقدية بتطابق كامل.',
    },
    capabilities: [
      { en: 'Zero-variance reconciliation with live operational ledgers', ar: 'تطابق تام دون فروقات مع الدفاتر التشغيلية الحية' },
      { en: 'Entity, branch, and date-range comparative views', ar: 'عرض مقارن حسب الكيان والفرع والنطاق الزمني' },
      { en: 'Role-governed export permissions and audit trails', ar: 'تصدير محكوم بالصلاحيات وموثق في سجل التدقيق' },
    ],
    packageEligibility: { en: 'Included in Starter, Business & Enterprise', ar: 'مشمولة في الأساسية والأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M01', 'M16'],
  },

  // CUSTOMERS
  {
    key: 'M02-CRM',
    catalogueCode: 'M02',
    group: 'customers',
    icon: 'people',
    name: { en: 'CRM & Customer Accounts', ar: 'إدارة علاقات العملاء' },
    description: {
      en: 'Organise customer accounts, contacts, commercial terms, and sales opportunities in one view.',
      ar: 'تنظيم حسابات العملاء وجهات الاتصال والشروط التجارية والفرص البيعية في مكان واحد.',
    },
    capabilities: [
      { en: 'Unified customer profiles shared across sales and finance', ar: 'ملفات عملاء موحدة مشتركة بين المبيعات والمالية' },
      { en: 'Lead-to-quotation pipeline visibility', ar: 'متابعة الفرص وتحويلها إلى عروض أسعار' },
      { en: 'Scoped access for sales teams without exposing HR or payroll', ar: 'وصول مضبوط لفرق المبيعات دون كشف بيانات الأقسام الأخرى' },
    ],
    packageEligibility: { en: 'Starter, Business & Enterprise', ar: 'الأساسية والأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M01'],
  },
  {
    key: 'M02-SAL',
    catalogueCode: 'M02',
    group: 'customers',
    icon: 'sales',
    name: { en: 'Sales & Invoicing', ar: 'المبيعات والفوترة' },
    description: {
      en: 'Convert quotations into approved sales orders, partial deliveries, linked invoices, and returns.',
      ar: 'تحويل عروض الأسعار إلى أوامر بيع معتمدة وتسليم جزئي وفواتير مرتبطة ومرتجعات مضبوطة.',
    },
    capabilities: [
      { en: 'Atomic stock reservation on sales order confirmation', ar: 'حجز مخزني فوري عند اعتماد أمر البيع' },
      { en: 'Linked customer invoices and controlled return reversals', ar: 'فواتير مرتبطة ومرتجعات بقيود عكسية مضبوطة' },
      { en: 'Automatic receivable and revenue journal posting', ar: 'ترحيل تلقائي للذمم المدينة والإيرادات' },
    ],
    packageEligibility: { en: 'Starter, Business & Enterprise', ar: 'الأساسية والأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M01', 'M04'],
  },
  {
    key: 'M12-COM',
    catalogueCode: 'M12',
    group: 'customers',
    icon: 'portals',
    name: { en: 'Commerce & Offers', ar: 'التجارة والعروض' },
    description: {
      en: 'Publish approved commercial catalogues and customer-specific order workflows linked to live stock.',
      ar: 'إتاحة كتالوجات وعروض تجارية معتمدة مرتبطة مباشرة بالمخزون وأوامر البيع.',
    },
    capabilities: [
      { en: 'Live catalogue availability tied to warehouse stock', ar: 'توفر أصناف حي مرتبط بأرصدة المستودعات' },
      { en: 'Controlled promotional offers where enabled', ar: 'عروض تجارية مضبوطة حسب الصلاحيات المفعلة' },
      { en: 'External storefront connectors planned via M16 APIs', ar: 'ربط المتاجر الخارجية مخطط له عبر واجهات M16' },
    ],
    packageEligibility: { en: 'Business & Enterprise', ar: 'الأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M02'],
  },
  {
    key: 'M12-PRT',
    catalogueCode: 'M12',
    group: 'customers',
    icon: 'portals',
    name: { en: 'Customer Portals', ar: 'بوابات العملاء' },
    description: {
      en: 'Give verified customer contacts scoped self-service access to orders, deliveries, invoices, and claims.',
      ar: 'منح العملاء الموثقين خدمة ذاتية معزولة لمتابعة الطلبات والتسليم والفواتير والمطالبات.',
    },
    capabilities: [
      { en: 'Order delivery milestones, invoice history, and refund status', ar: 'مراحل التسليم وسجل الفواتير وحالة الاسترداد المعتمد' },
      { en: 'Claims and return requests with distinct review workflows', ar: 'تقديم الشكاوى وطلبات الإرجاع بمسار مراجعة منظم' },
      { en: 'Strict party isolation hiding internal notes and ERP screens', ar: 'عزل تام يخفي الملاحظات الداخلية ويمنع الوصول للشاشات الداخلية' },
    ],
    packageEligibility: { en: 'Business & Enterprise', ar: 'الأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M02'],
  },

  // OPERATIONS
  {
    key: 'M03',
    catalogueCode: 'M03',
    group: 'operations',
    icon: 'procurement',
    name: { en: 'Procurement & Supplier Portal', ar: 'المشتريات وبوابة الموردين' },
    description: {
      en: 'Control requisitions, purchase orders, goods receipts, and 3-way matched supplier bills.',
      ar: 'ضبط طلبات الشراء وأوامر الموردين وإيصالات الاستلام والمطابقة الثلاثية للفواتير.',
    },
    capabilities: [
      { en: '3-way matching across PO, goods receipt, and supplier bill', ar: 'مطابقة ثلاثية بين أمر الشراء والاستلام وفاتورة المورد' },
      { en: 'Automatic tolerance holds requiring authorised release', ar: 'إيقاف تلقائي للفروقات خارج حد السماح حتى الاعتماد' },
      { en: 'Scoped supplier portal for RFQs, POs, and payment status', ar: 'بوابة موردين معزولة لطلبات التسعير وأوامر الشراء والسداد' },
    ],
    packageEligibility: { en: 'Starter (Core) · Business & Enterprise (Full)', ar: 'الأساسية (أساسي) · الأعمال والمؤسسات (كامل)' },
    availability: 'available',
    dependencies: ['M16', 'M01', 'M04'],
  },
  {
    key: 'M04',
    catalogueCode: 'M04',
    group: 'operations',
    icon: 'warehouse',
    name: { en: 'Inventory & Warehouse', ar: 'المخزون والمستودعات' },
    description: {
      en: 'Track warehouse balances, reservations, transfers, and weighted average valuation in real time.',
      ar: 'متابعة أرصدة المستودعات والحجوزات والتحويلات وتقييم المخزون بالمتوسط المرجح لحظياً.',
    },
    capabilities: [
      { en: 'Append-only stock ledger blocking negative inventory by default', ar: 'سجل حركات مخزون تراكمي يمنع الرصيد السالب افتراضياً' },
      { en: 'Atomic concurrent reservation and dispatch protection', ar: 'حماية ذرية ضد تعارض الحجز والصرف المتزامن' },
      { en: 'Weighted average valuation linked directly to GL accounts', ar: 'تقييم بالمتوسط المرجح مرتبط مباشرة بالأستاذ العام' },
    ],
    packageEligibility: { en: 'Starter (Core) · Business & Enterprise (Advanced)', ar: 'الأساسية (أساسي) · الأعمال والمؤسسات (متقدم)' },
    availability: 'available',
    dependencies: ['M16', 'M01'],
  },
  {
    key: 'M08',
    catalogueCode: 'M08',
    group: 'operations',
    icon: 'pos',
    name: { en: 'Retail & POS', ar: 'نقاط البيع والتجزئة' },
    description: {
      en: 'Run cashier shifts with stock-integrated checkout, controlled returns, and cash count reconciliation.',
      ar: 'تشغيل ورديات الكاشير مع خصم فوري للمخزون ومرتجعات مضبوطة وتسوية نقدية دقيقة.',
    },
    capabilities: [
      { en: 'Shift open/close with expected-vs-counted cash verification', ar: 'فتح وإغلاق الورديات مع مطابقة النقد الفعلي والمتوقع' },
      { en: 'Immediate inventory deduction and balanced GL posting', ar: 'خصم فوري للمخزون وترحيل قيد متوازن تلقائياً' },
      { en: 'Controlled returns that restore stock and post reversals', ar: 'مرتجعات مضبوطة تعيد المخزون وترحّل قيوداً عكسية' },
    ],
    packageEligibility: { en: 'Specialist Add-on (Business & Enterprise)', ar: 'إضافة متخصصة (الأعمال والمؤسسات)' },
    availability: 'available',
    dependencies: ['M16', 'M04', 'M02', 'M01'],
  },
  {
    key: 'M09',
    catalogueCode: 'M09',
    group: 'operations',
    icon: 'manufacturing',
    name: { en: 'Manufacturing', ar: 'التصنيع' },
    description: {
      en: 'Manage bills of materials, production orders, raw material issues, WIP costing, and scrap.',
      ar: 'إدارة قوائم المواد وأوامر التصنيع وصرف الخامات وتكاليف تحت التشغيل والهالك.',
    },
    capabilities: [
      { en: 'Approved BOMs and multi-stage production order execution', ar: 'قوائم مواد معتمدة وتنفيذ أوامر تصنيع منظمة' },
      { en: 'Raw material consumption, output valuation, and scrap tracking', ar: 'صرف الخامات وتقييم المنتج النهائي وتتبع الهالك' },
      { en: 'Quality release gates prior to finished stock availability', ar: 'بوابات فحص جودة قبل إتاحة المنتج النهائي للبيع' },
    ],
    packageEligibility: { en: 'Specialist Add-on · Included in Enterprise', ar: 'إضافة متخصصة · ضمن باقة المؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M04', 'M03', 'M01'],
  },
  {
    key: 'M11',
    catalogueCode: 'M11',
    group: 'operations',
    icon: 'quality',
    name: { en: 'Quality Management', ar: 'إدارة الجودة' },
    description: {
      en: 'Apply inspection plans and quality holds to incoming or manufactured batches before release.',
      ar: 'تطبيق خطط الفحص وحجز الجودة على الدفعات المستلمة أو المصنّعة قبل الإفراج عنها.',
    },
    capabilities: [
      { en: 'Inspection checklists linked to stock receipts and batches', ar: 'خطط فحص مرتبطة بالاستلام المخزني ودفعات الإنتاج' },
      { en: 'Quality holds block stock release until authorised pass', ar: 'حجز الجودة يمنع صرف المخزون حتى اجتياز الفحص' },
      { en: 'Complete inspection history for internal traceability', ar: 'سجل فحص كامل لدعم التتبع والتدقيق الداخلي' },
    ],
    packageEligibility: { en: 'Specialist Add-on (Business & Enterprise)', ar: 'إضافة متخصصة (الأعمال والمؤسسات)' },
    availability: 'available',
    dependencies: ['M16', 'M04'],
  },
  {
    key: 'M10',
    catalogueCode: 'M10',
    group: 'operations',
    icon: 'maintenance',
    name: { en: 'Assets & Maintenance', ar: 'الأصول والصيانة' },
    description: {
      en: 'Register operational equipment, schedule preventive maintenance, and close audited work orders.',
      ar: 'تسجيل المعدات التشغيلية وجدولة الصيانة الوقائية وإغلاق أوامر الصيانة الموثقة.',
    },
    capabilities: [
      { en: 'Equipment register linked to branches and cost centres', ar: 'سجل معدات مرتبط بالفروع ومراكز التكلفة' },
      { en: 'Immutable completed work orders for operational audit', ar: 'حفظ أوامر الصيانة المكتملة دون تعديل للتدقيق' },
      { en: 'Spare-parts and maintenance cost visibility', ar: 'متابعة تكاليف قطع الغيار وأعمال الصيانة' },
    ],
    packageEligibility: { en: 'Business & Enterprise', ar: 'الأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M01', 'M04'],
  },

  // PEOPLE & PROJECTS
  {
    key: 'M05',
    catalogueCode: 'M05',
    group: 'people_projects',
    icon: 'people',
    name: { en: 'Human Resources', ar: 'الموارد البشرية' },
    description: {
      en: 'Centralise employee directories, contracts, leave workflows, and server-side sensitive field masking.',
      ar: 'توحيد ملفات الموظفين والعقود ومسارات الإجازات مع حجب خادمي للبيانات الحساسة.',
    },
    capabilities: [
      { en: 'Server-enforced masking of salary, IBAN, and national IDs', ar: 'حجب خادمي للرواتب والحسابات البنكية والهويات حسب الدور' },
      { en: 'Leave requests with self-approval prevention', ar: 'طلبات الإجازات مع منع الموافقة الذاتية' },
      { en: 'Branch, department, and reporting-line alignment', ar: 'ربط الموظفين بالفروع والأقسام والهيكل الإداري' },
    ],
    packageEligibility: { en: 'Business & Enterprise', ar: 'الأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M13'],
  },
  {
    key: 'M06',
    catalogueCode: 'M06',
    group: 'people_projects',
    icon: 'payroll',
    name: { en: 'Payroll', ar: 'الرواتب' },
    description: {
      en: 'Prepare, validate, and approve payroll runs with separation of duties and accounting posting.',
      ar: 'إعداد ومراجعة واعتماد مسيرات الرواتب مع فصل الصلاحيات والترحيل المحاسبي المتوازن.',
    },
    capabilities: [
      { en: 'Requires a validated country configuration pack before run', ar: 'يتطلب حزمة دولة معتمدة ومختبرة قبل التشغيل' },
      { en: 'Preparer-vs-approver separation of duties and GL posting', ar: 'فصل مهام المُعد والمُعتمد مع ترحيل تلقائي للأستاذ العام' },
      { en: 'Employee payslip publishing and structured bank output', ar: 'إصدار قسائم الراتب ودعم مخرجات التحويل البنكي' },
    ],
    packageEligibility: { en: 'Specialist Add-on · Included in Enterprise (Country Pack Required)', ar: 'إضافة متخصصة · ضمن باقة المؤسسات (تتطلب حزمة دولة)' },
    availability: 'country_config',
    requiresCountryConfig: true,
    dependencies: ['M16', 'M05', 'M01'],
  },
  {
    key: 'M07',
    catalogueCode: 'M07',
    group: 'people_projects',
    icon: 'projects',
    name: { en: 'Projects & Services', ar: 'المشاريع والخدمات' },
    description: {
      en: 'Manage project budgets, tasks, approved timesheets, and milestone billing without duplicates.',
      ar: 'إدارة ميزانيات المشاريع والمهام وساعات العمل المعتمدة وفوترة المراحل دون تكرار.',
    },
    capabilities: [
      { en: 'Project budgets, milestones, and team allocations', ar: 'ميزانيات المشاريع والمراحل وتوزيع فرق العمل' },
      { en: 'Approved time and expense billing linked to receivables', ar: 'فوترة ساعات العمل والمصروفات المعتمدة وربطها بالذمم' },
      { en: 'Duplicate billing guard and live profitability view', ar: 'منع الفوترة المكررة ومتابعة ربحية المشروع' },
    ],
    packageEligibility: { en: 'Business & Enterprise', ar: 'الأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M01', 'M05'],
  },
  {
    key: 'M12-ESS',
    catalogueCode: 'M12',
    group: 'people_projects',
    icon: 'people',
    name: { en: 'Employee Self-Service', ar: 'بوابة الخدمة الذاتية للموظفين' },
    description: {
      en: 'Dedicated employee seats for leave, attendance, expenses, profile updates, and payslips.',
      ar: 'مقاعد خدمة ذاتية مخصصة للموظفين للإجازات والحضور والمصروفات وتحديث البيانات وقسائم الراتب.',
    },
    capabilities: [
      { en: 'Submit leave and expense claims routed to line managers', ar: 'تقديم طلبات الإجازة والمصروفات وإحالتها للمدير المباشر' },
      { en: 'Access attendance summaries and authorised payslips', ar: 'استعراض سجلات الحضور وقسائم الراتب المصرح بها' },
      { en: 'Dedicated ESS seat class without internal ERP privileges', ar: 'فئة مقاعد مستقلة لا تمنح صلاحيات إدارية داخلية' },
    ],
    packageEligibility: { en: 'Starter (10) · Business (100) · Enterprise (500)', ar: 'الأساسية (10) · الأعمال (100) · المؤسسات (500)' },
    availability: 'available',
    dependencies: ['M16', 'M05'],
  },

  // ENTERPRISE
  {
    key: 'M13-APP',
    catalogueCode: 'M13',
    group: 'enterprise',
    icon: 'quality',
    name: { en: 'Approvals & Governance', ar: 'الموافقات والحوكمة' },
    description: {
      en: 'Enforce role-based approvals, separation of duties, and immutable decision logs across modules.',
      ar: 'تطبيق مسارات الموافقة وفصل المهام وسجلات القرارات غير القابلة للتغيير عبر جميع الوحدات.',
    },
    capabilities: [
      { en: 'Blocks self-approval on sensitive financial and HR actions', ar: 'منع الموافقة الذاتية على العمليات المالية والموارد البشرية الحساسة' },
      { en: 'Central policy checks on every API and background job', ar: 'تحقق مركزي من الصلاحيات والاشتراك في كل عملية' },
      { en: 'Full immutable audit trail with actor and timestamp', ar: 'سجل تدقيق كامل يوثق المستخدم والوقت والقرار' },
    ],
    packageEligibility: { en: 'Included in Starter, Business & Enterprise', ar: 'مشمولة في الأساسية والأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16'],
  },
  {
    key: 'M13-DOC',
    catalogueCode: 'M13',
    group: 'enterprise',
    icon: 'documents',
    name: { en: 'Documents & Templates', ar: 'المستندات والنماذج' },
    description: {
      en: 'Attach supporting evidence to orders, bills, bank transfers, claims, and employee files.',
      ar: 'إرفاق المستندات المؤيدة بأوامر الشراء والفواتير والتحويلات البنكية والمطالبات وملفات الموظفين.',
    },
    capabilities: [
      { en: 'Structured document storage within package storage quotas', ar: 'تخزين مستندات منظم ضمن سعة الباقة المشترك بها' },
      { en: 'Bilingual print-ready layouts for invoices and statements', ar: 'نماذج طباعة جاهزة ثنائية اللغة للفواتير والكشوف' },
      { en: 'Scoped attachment visibility respecting portal boundaries', ar: 'تحكم في ظهور المرفقات يحترم حدود البوابات الخارجية' },
    ],
    packageEligibility: { en: 'Included in Starter, Business & Enterprise', ar: 'مشمولة في الأساسية والأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16'],
  },
  {
    key: 'M14-BI',
    catalogueCode: 'M14',
    group: 'enterprise',
    icon: 'reporting',
    name: { en: 'Business Intelligence', ar: 'ذكاء الأعمال ولوحات القيادة' },
    description: {
      en: 'Role-scoped executive dashboards, operational KPIs, and governed datasets from live ledgers.',
      ar: 'لوحات قيادة تنفيذية حسب الدور ومؤشرات أداء ومجموعات بيانات محكومة من الدفاتر الحية.',
    },
    capabilities: [
      { en: 'Department dashboards tailored to authorised user roles', ar: 'لوحات متابعة مخصصة لكل إدارة وفق صلاحيات المستخدم' },
      { en: 'Live KPIs across cash, sales, inventory, and operations', ar: 'مؤشرات حية للنقد والمبيعات والمخزون والعمليات' },
      { en: 'Authorised data exports respecting tenant retention policy', ar: 'تصدير بيانات مصرح به وفق سياسة الاحتفاظ بالبيانات' },
    ],
    packageEligibility: { en: 'Starter (Core) · Business & Enterprise (Full)', ar: 'الأساسية (أساسي) · الأعمال والمؤسسات (كامل)' },
    availability: 'available',
    dependencies: ['M16'],
  },
  {
    key: 'M15',
    catalogueCode: 'M15',
    group: 'enterprise',
    icon: 'enterprise',
    name: { en: 'Group & Enterprise Management', ar: 'إدارة المجموعة والمؤسسات' },
    description: {
      en: 'Multi-entity financial consolidation, FX translation, intercompany eliminations, and Enterprise SSO.',
      ar: 'توحيد مالي لعدة شركات قانونية، ترجمة العملات، استبعادات المعاملات البينية، والدخول الموحد SSO.',
    },
    capabilities: [
      { en: 'Automated group consolidation with missing-FX rate guards', ar: 'توحيد مالي للمجموعة مع التحقق من توفر أسعار الصرف' },
      { en: 'Intercompany eliminations and opening-balance migration batches', ar: 'استبعادات المعاملات البينية ودفعات ترحيل الأرصدة الافتتاحية' },
      { en: 'OIDC / SAML Enterprise SSO with domain validation', ar: 'دخول موحد للمؤسسات (OIDC / SAML) مع التحقق من النطاق' },
    ],
    packageEligibility: { en: 'Enterprise Package', ar: 'باقة المؤسسات' },
    availability: 'enterprise',
    dependencies: ['M16', 'M01', 'M14'],
  },
];

export const HOMEPAGE_PACKAGES: HomepagePackage[] = [
  {
    code: 'starter',
    name: { en: 'Starter', ar: 'الباقة الأساسية' },
    audience: { en: 'Small businesses', ar: 'للشركات الصغيرة' },
    summary: {
      en: 'Core accounting, sales, purchasing, and stock control for single-entity teams.',
      ar: 'المحاسبة الأساسية والمبيعات والمشتريات وضبط المخزون للشركات ذات الكيان الواحد.',
    },
    quotas: {
      internalUsers: 5,
      essSeats: 10,
      portalSeats: 20,
      legalEntities: 1,
      branches: 1,
      storageGb: 10,
    },
    trialDays: 14,
    graceDays: 7,
    includedModules: ['M01', 'M02', 'M03', 'M04', 'M13', 'M14', 'M16'],
    addons: { en: 'Upgrade to Business to unlock HR, Projects, Portals & specialist add-ons', ar: 'الترقية إلى الأعمال تفتح الموارد البشرية والمشاريع والبوابات والإضافات' },
    support: { en: 'Guided onboarding & standard ticket support', ar: 'تهيئة موجهة ودعم قياسي عبر التذاكر' },
    billingPeriods: { en: 'Commercial terms confirmed by Value Plus Ltd', ar: 'تُؤكد الشروط التجارية عبر Value Plus Ltd' },
    ctaLabel: { en: 'Start Free Trial', ar: 'ابدأ تجربتك المجانية' },
    ctaAction: 'trial',
  },
  {
    code: 'business',
    name: { en: 'Business', ar: 'باقة الأعمال' },
    audience: { en: 'Growing organisations', ar: 'للشركات والمؤسسات النامية' },
    summary: {
      en: 'Department coordination across advanced finance, HR, projects, maintenance, portals, and multiple branches.',
      ar: 'تنسيق متكامل بين الأقسام يشمل المالية المتقدمة والموارد البشرية والمشاريع والصيانة والبوابات وعدة فروع.',
    },
    highlighted: true,
    quotas: {
      internalUsers: 25,
      essSeats: 100,
      portalSeats: 100,
      legalEntities: 3,
      branches: 5,
      storageGb: 100,
    },
    trialDays: 14,
    graceDays: 7,
    includedModules: ['M01', 'M02', 'M03', 'M04', 'M05', 'M07', 'M10', 'M12', 'M13', 'M14', 'M16'],
    addons: { en: 'Eligible for Payroll (M06*), Retail & POS (M08), Manufacturing (M09), Quality (M11)', ar: 'مؤهلة لإضافات الرواتب (M06*) ونقاط البيع (M08) والتصنيع (M09) والجودة (M11)' },
    support: { en: 'Priority onboarding & business-hours support', ar: 'أولوية في التهيئة ودعم خلال ساعات العمل' },
    billingPeriods: { en: 'Commercial terms confirmed by Value Plus Ltd', ar: 'تُؤكد الشروط التجارية عبر Value Plus Ltd' },
    ctaLabel: { en: 'Start Free Trial', ar: 'ابدأ تجربتك المجانية' },
    ctaAction: 'trial',
  },
  {
    code: 'enterprise',
    name: { en: 'Enterprise', ar: 'باقة المؤسسات' },
    audience: { en: 'Large enterprises', ar: 'للمؤسسات والمجموعات الكبرى' },
    summary: {
      en: 'Multi-entity group consolidation, Enterprise SSO, advanced permissions, specialist operations, and contracted deployment.',
      ar: 'توحيد مالي لعدة شركات، دخول موحد SSO، صلاحيات متقدمة، وحدات متخصصة، وخيارات نشر تعاقدية.',
    },
    quotas: {
      internalUsers: 100,
      essSeats: 500,
      portalSeats: 500,
      legalEntities: 10,
      branches: 30,
      storageGb: 500,
    },
    trialDays: 14,
    graceDays: 7,
    includedModules: ['M01', 'M02', 'M03', 'M04', 'M05', 'M06', 'M07', 'M09', 'M10', 'M12', 'M13', 'M14', 'M15', 'M16'],
    addons: { en: 'Includes Group Consolidation (M15), Payroll (M06*), Manufacturing (M09); POS & Quality available', ar: 'تشمل توحيد المجموعة (M15) والرواتب (M06*) والتصنيع (M09) مع إمكانية إضافة نقاط البيع والجودة' },
    support: { en: 'Dedicated implementation scoping & contracted support', ar: 'تخطيط تنفيذ مخصص ودعم تعاقدي' },
    billingPeriods: { en: 'Contracted enterprise agreement', ar: 'اتفاقية مؤسسات تعاقدية' },
    ctaLabel: { en: 'Contact Sales', ar: 'تواصل مع المبيعات' },
    ctaAction: 'demo',
  },
];

export const CONNECTED_WORKFLOWS: HomepageWorkflow[] = [
  {
    id: 'quote-to-cash',
    title: { en: 'Quote to Cash', ar: 'من عرض السعر إلى التحصيل' },
    summary: {
      en: 'Follow one customer transaction from commercial quotation to warehouse dispatch and reconciled cash receipt.',
      ar: 'تتبع معاملة عميل واحدة من عرض السعر وحتى التجهيز المخزني وسند القبض المسوّى.',
    },
    modules: ['M02', 'M04', 'M01', 'M13'],
    outcome: {
      en: 'No manual re-entry between sales, warehouse, and accounting—every posted journal links directly to the originating order.',
      ar: 'دون إعادة إدخال بين المبيعات والمستودعات والمحاسبة؛ كل قيد مرحّل يرتبط مباشرة بأمر البيع الأصلي.',
    },
    steps: [
      {
        label: { en: 'Quotation', ar: 'عرض السعر' },
        moduleCode: 'M02',
        explanation: {
          en: 'Sales prepares a structured quotation with item pricing, tax rules, and validity dates.',
          ar: 'يُعد فريق المبيعات عرض سعر منظم بأسعار الأصناف والضرائب وتاريخ الصلاحية.',
        },
        uiSnippetTitle: { en: 'QT-2026-0312 · Al-Noor Commercial', ar: 'عرض سعر QT-2026-0312 · شركة النور' },
        uiSnippetValue: '$18,500.00',
        uiSnippetStatus: { en: 'Approved by Customer', ar: 'معتمد من العميل' },
      },
      {
        label: { en: 'Sales Order', ar: 'أمر البيع' },
        moduleCode: 'M02',
        explanation: {
          en: 'Converting the quotation into a confirmed order reserves warehouse stock atomically.',
          ar: 'تحويل عرض السعر إلى أمر بيع معتمد يحجز الكميات المطلوبة في المستودع فوراً.',
        },
        uiSnippetTitle: { en: 'SO-2026-0418 · Stock Reserved', ar: 'أمر بيع SO-2026-0418 · المخزون محجوز' },
        uiSnippetValue: '120 Units',
        uiSnippetStatus: { en: 'Reserved · Zero Negative Stock', ar: 'محجوز · منع الرصيد السالب' },
      },
      {
        label: { en: 'Delivery', ar: 'التسليم' },
        moduleCode: 'M04',
        explanation: {
          en: 'Warehouse dispatches full or partial quantities, recording an append-only stock move and COGS.',
          ar: 'يصرف المستودع الكميات كلياً أو جزئياً مع تسجيل حركة مخزون تراكمية وتكلفة البضاعة.',
        },
        uiSnippetTitle: { en: 'DN-2026-0418 · Main Hub Dispatch', ar: 'إذن تسليم DN-2026-0418 · المستودع الرئيسي' },
        uiSnippetValue: '-120 Units',
        uiSnippetStatus: { en: 'COGS Posted to GL', ar: 'تم ترحيل التكلفة للأستاذ' },
      },
      {
        label: { en: 'Invoice', ar: 'الفاتورة' },
        moduleCode: 'M01',
        explanation: {
          en: 'Customer invoice posts an immutable, balanced receivable journal linked to the delivery.',
          ar: 'ترحّل فاتورة العميل قيد ذمم مدينة متوازن وغير قابل للتعديل ومرتبط بإذن التسليم.',
        },
        uiSnippetTitle: { en: 'INV-2026-4412 · Accounts Receivable', ar: 'فاتورة INV-2026-4412 · الذمم المدينة' },
        uiSnippetValue: '$18,500.00',
        uiSnippetStatus: { en: 'Posted & Balanced', ar: 'مرحّلة ومتوازنة' },
      },
      {
        label: { en: 'Payment', ar: 'التحصيل' },
        moduleCode: 'M01',
        explanation: {
          en: 'Cash or bank receipt allocates against the invoice balance and updates the cash position.',
          ar: 'يُخصص سند القبض النقدي أو البنكي مقابل رصيد الفاتورة ويحدّث الموقف النقدي فوراً.',
        },
        uiSnippetTitle: { en: 'RCP-2026-1908 · Bank Reconciliation', ar: 'سند قبض RCP-2026-1908 · تسوية بنكية' },
        uiSnippetValue: 'Balance $0.00',
        uiSnippetStatus: { en: 'Settled & Reconciled', ar: 'مسددة ومسوّاة' },
      },
    ],
  },
  {
    id: 'procure-to-pay',
    title: { en: 'Procure to Pay', ar: 'من طلب الشراء إلى السداد' },
    summary: {
      en: 'Control supplier spending with approval gates, verified goods receipts, and automated 3-way matching.',
      ar: 'ضبط مشتريات الموردين عبر بوابات الموافقة وإيصالات الاستلام والمطابقة الثلاثية الآلية.',
    },
    modules: ['M03', 'M04', 'M01', 'M13'],
    outcome: {
      en: 'Price or quantity mismatches outside configured tolerances hold supplier bills automatically until authorised review.',
      ar: 'أي فروقات خارج حد السماح توقف فاتورة المورد تلقائياً حتى مراجعتها واعتمادها من صاحب الصلاحية.',
    },
    steps: [
      {
        label: { en: 'Requisition', ar: 'طلب الشراء' },
        moduleCode: 'M03',
        explanation: {
          en: 'Department raises a purchase requisition with items, quantities, and budget context.',
          ar: 'يرفع القسم طلب شراء محدداً بالأصناف والكميات وربط الموازنة.',
        },
        uiSnippetTitle: { en: 'REQ-2026-0144 · Operations', ar: 'طلب شراء REQ-2026-0144 · العمليات' },
        uiSnippetValue: '$14,200.00',
        uiSnippetStatus: { en: 'Manager Approved', ar: 'معتمد من المدير' },
      },
      {
        label: { en: 'Purchase Order', ar: 'أمر الشراء' },
        moduleCode: 'M03',
        explanation: {
          en: 'Approved PO is issued to the supplier and becomes visible in the scoped Supplier Portal.',
          ar: 'يصدر أمر الشراء المعتمد للمورد ويظهر مباشرة في بوابة الموردين المعزولة.',
        },
        uiSnippetTitle: { en: 'PO-2026-0194 · Industrial Supply Co.', ar: 'أمر شراء PO-2026-0194 · شركة التوريدات' },
        uiSnippetValue: '200 Units',
        uiSnippetStatus: { en: 'Issued to Supplier', ar: 'مرسل للمورد' },
      },
      {
        label: { en: 'Goods Receipt', ar: 'استلام البضاعة' },
        moduleCode: 'M04',
        explanation: {
          en: 'Warehouse records received quantities, updating weighted average inventory valuation.',
          ar: 'يسجل المستودع الكميات المستلمة ويحدّث تكلفة المخزون بالمتوسط المرجح.',
        },
        uiSnippetTitle: { en: 'GRN-2026-0884 · Main Warehouse', ar: 'إيصال استلام GRN-2026-0884 · المستودع' },
        uiSnippetValue: '+200 Units',
        uiSnippetStatus: { en: 'Valued & Received', ar: 'مستلم ومقيّم' },
      },
      {
        label: { en: '3-Way Match', ar: 'المطابقة الثلاثية' },
        moduleCode: 'M03',
        explanation: {
          en: 'ERP+ compares PO, Goods Receipt, and Supplier Bill automatically before releasing for payment.',
          ar: 'يطابق النظام تلقائياً بين أمر الشراء وإيصال الاستلام وفاتورة المورد قبل السماح بالسداد.',
        },
        uiSnippetTitle: { en: 'BILL-SUP-882 · Tolerance Check', ar: 'فاتورة BILL-SUP-882 · فحص التطابق' },
        uiSnippetValue: '$14,200.00',
        uiSnippetStatus: { en: '3-Way Match Passed', ar: 'مطابقة ثلاثية ناجحة' },
      },
      {
        label: { en: 'Payment', ar: 'السداد المعتمد' },
        moduleCode: 'M01',
        explanation: {
          en: 'Finance approves disbursement and reconciles the payable ledger with bank statements.',
          ar: 'تعتمد الإدارة المالية السداد وتسوّي حساب المورد مع كشف البنك.',
        },
        uiSnippetTitle: { en: 'PAY-2026-0521 · Wire Transfer', ar: 'دفعة PAY-2026-0521 · تحويل بنكي' },
        uiSnippetValue: '$14,200.00',
        uiSnippetStatus: { en: 'Paid & Audited', ar: 'مسددة ومدققة' },
      },
    ],
  },
  {
    id: 'project-to-invoice',
    title: { en: 'Project to Invoice', ar: 'من المشروع إلى الفاتورة' },
    summary: {
      en: 'Turn budgeted tasks and manager-approved timesheets into accurate client invoices without duplicate billing.',
      ar: 'حوّل المهام المخططة وساعات العمل المعتمدة إلى فواتير عملاء دقيقة دون تكرار.',
    },
    modules: ['M07', 'M05', 'M01', 'M14'],
    outcome: {
      en: 'Every approved hour and expense can only be billed once, keeping project profitability reconciled with entity finance.',
      ar: 'كل ساعة عمل أو مصروف معتمد يُفوتر مرة واحدة فقط، مع ربط ربحية المشروع بالقوائم المالية للكيان.',
    },
    steps: [
      {
        label: { en: 'Budget & Scope', ar: 'الميزانية والنطاق' },
        moduleCode: 'M07',
        explanation: {
          en: 'Define project deliverables, billing rates, milestones, and assigned team members.',
          ar: 'تحديد مخرجات المشروع وأسعار الفوترة والمراحل وأعضاء الفريق المكلفين.',
        },
        uiSnippetTitle: { en: 'PRJ-2026-019 · ERP Rollout', ar: 'مشروع PRJ-2026-019 · تنفيذ أنظمة' },
        uiSnippetValue: '$42,000.00',
        uiSnippetStatus: { en: 'Active Budget', ar: 'ميزانية نشطة' },
      },
      {
        label: { en: 'Time & Expenses', ar: 'الوقت والمصروفات' },
        moduleCode: 'M07',
        explanation: {
          en: 'Consultants submit billable hours and project expenses from their workspace.',
          ar: 'يسجل الفريق ساعات العمل القابلة للفوترة ومصروفات المشروع من مساحة العمل.',
        },
        uiSnippetTitle: { en: 'TS-2026-W50 · 64 Billable Hours', ar: 'سجل وقت TS-2026-W50 · 64 ساعة' },
        uiSnippetValue: '64.0 hrs',
        uiSnippetStatus: { en: 'Submitted for Review', ar: 'مرسل للمراجعة' },
      },
      {
        label: { en: 'Approval', ar: 'الاعتماد' },
        moduleCode: 'M13',
        explanation: {
          en: 'Project manager reviews and approves entries before they become eligible for billing.',
          ar: 'يراجع مدير المشروع السجلات ويعتمدها قبل أن تصبح جاهزة للفوترة.',
        },
        uiSnippetTitle: { en: 'Approval · Manager Sign-Off', ar: 'اعتماد مدير المشروع' },
        uiSnippetValue: '64.0 hrs',
        uiSnippetStatus: { en: 'Approved · Ready to Bill', ar: 'معتمد · جاهز للفوترة' },
      },
      {
        label: { en: 'Client Invoice', ar: 'فاتورة العميل' },
        moduleCode: 'M01',
        explanation: {
          en: 'Generate linked receivable invoice with built-in duplicate-billing protection.',
          ar: 'إصدار فاتورة عميل مرتبطة مع حماية مدمجة تمنع فوترة نفس الساعات مرتين.',
        },
        uiSnippetTitle: { en: 'INV-PRJ-219 · Milestone 2', ar: 'فاتورة INV-PRJ-219 · المرحلة 2' },
        uiSnippetValue: '$8,400.00',
        uiSnippetStatus: { en: 'Posted · Duplicate Guarded', ar: 'مرحّلة · محمية من التكرار' },
      },
      {
        label: { en: 'Profitability', ar: 'تحليل الربحية' },
        moduleCode: 'M14',
        explanation: {
          en: 'Executive dashboards update recognised revenue, project cost, and margin in real time.',
          ar: 'تحدّث لوحات القيادة الإيرادات وتكاليف المشروع وهامش الربح لحظياً.',
        },
        uiSnippetTitle: { en: 'PRJ-2026-019 · Margin View', ar: 'تحليل ربحية المشروع 019' },
        uiSnippetValue: 'Reconciled',
        uiSnippetStatus: { en: 'Synced with GL', ar: 'متطابق مع الأستاذ' },
      },
    ],
  },
];

export const HOMEPAGE_FAQS: FaqItem[] = [
  {
    id: 'what-is',
    question: { en: 'What is ERP+?', ar: 'ما هو ERP+؟' },
    answer: {
      en: 'ERP+ is a modular, multitenant ERP SaaS platform that connects finance, sales, procurement, inventory, HR, payroll, projects, portals, and enterprise consolidation in one bilingual English and Arabic workspace.',
      ar: 'ERP+ هو منصة تخطيط موارد مؤسسات سحابية معيارية متعددة المستأجرين تربط المالية والمبيعات والمشتريات والمخزون والموارد البشرية والرواتب والمشاريع والبوابات وتوحيد المجموعات في مساحة عمل واحدة ثنائية اللغة.',
    },
  },
  {
    id: 'who-operates',
    question: { en: 'Who operates ERP+?', ar: 'من يتولى تشغيل ERP+؟' },
    answer: {
      en: 'ERP+ is operated by Value Plus Ltd. Visit www.valueplus-sd.com or contact info@valueplus-sd.com for more information.',
      ar: 'تتولى شركة Value Plus Ltd تشغيل منصة ERP+. لمزيد من المعلومات، يُرجى زيارة www.valueplus-sd.com أو التواصل عبر البريد الإلكتروني info@valueplus-sd.com.',
    },
    isOperatorFaq: true,
  },
  {
    id: 'which-businesses',
    question: { en: 'Which businesses can use it?', ar: 'ما الشركات التي يمكنها استخدامه؟' },
    answer: {
      en: 'ERP+ is built for small businesses (Starter), growing mid-sized organisations (Business), and large multi-entity enterprises (Enterprise), with clear user, entity, branch, and storage allowances.',
      ar: 'صُمم ERP+ للشركات الصغيرة (الباقة الأساسية)، والمؤسسات النامية (باقة الأعمال)، والمجموعات الكبرى متعددة الكيانات (باقة المؤسسات) مع حصص واضحة للمستخدمين والفروع والكيانات.',
    },
  },
  {
    id: 'select-modules',
    question: { en: 'Can we select specific modules?', ar: 'هل يمكننا اختيار وحدات محددة؟' },
    answer: {
      en: 'Yes. Each package includes a core set of modules, and eligible specialist modules (such as Payroll, Retail & POS, Manufacturing, and Quality) can be added when their required dependencies are active.',
      ar: 'نعم. تتضمن كل باقة مجموعة وحدات أساسية، ويمكن تفعيل الوحدات المتخصصة المؤهلة (مثل الرواتب ونقاط البيع والتصنيع والجودة) عند توفر اعتماداتها.',
    },
  },
  {
    id: 'add-later',
    question: { en: 'Can we add users or modules later?', ar: 'هل يمكننا إضافة مستخدمين أو وحدات لاحقاً؟' },
    answer: {
      en: 'Yes. You can expand user seats, branches, legal entities, or activate additional modules as your organisation grows without migrating to a different system.',
      ar: 'نعم. يمكنك زيادة مقاعد المستخدمين أو الفروع أو الكيانات أو تفعيل وحدات إضافية مع نمو أعمالك دون الحاجة للانتقال إلى نظام آخر.',
    },
  },
  {
    id: 'multi-branch',
    question: { en: 'Does ERP+ support multiple branches and companies?', ar: 'هل يدعم ERP+ عدة فروع وشركات؟' },
    answer: {
      en: 'Yes. Starter includes 1 legal entity and 1 branch; Business supports up to 3 legal entities and 5 branches; Enterprise supports up to 10 legal entities, 30 branches, and Group Consolidation (M15).',
      ar: 'نعم. تدعم الباقة الأساسية كياناً واحداً وفرعاً واحداً، وتدعم باقة الأعمال حتى 3 كيانات و5 فروع، وتدعم باقة المؤسسات حتى 10 كيانات و30 فرعاً مع التوحيد المالي للمجموعة (M15).',
    },
  },
  {
    id: 'arabic-english',
    question: { en: 'Does ERP+ support Arabic and English?', ar: 'هل يدعم ERP+ اللغتين العربية والإنجليزية؟' },
    answer: {
      en: 'Yes. ERP+ provides native English (LTR) and Modern Standard Arabic (RTL) interfaces with mirrored layouts and instant language switching while keeping URLs, emails, codes, and figures properly formatted.',
      ar: 'نعم. يوفر ERP+ واجهة أصيلة باللغتين العربية الفصحى الحديثة (RTL) والإنجليزية (LTR) مع تبديل فوري للغة والحفاظ على اتجاه الروابط والبريد الإلكتروني والرموز والأرقام المالية.',
    },
  },
  {
    id: 'import-data',
    question: { en: 'Can existing data be imported?', ar: 'هل يمكن استيراد البيانات الحالية؟' },
    answer: {
      en: 'Yes. ERP+ includes structured import batches for master data and opening balances with dry-run validation, duplicate checks, and balance reconciliation before committing to the ledger.',
      ar: 'نعم. يتضمن ERP+ دفعات استيراد منظمة للبيانات الأساسية والأرصدة الافتتاحية مع فحص تجريبي واكتشاف التكرار ومطابقة التوازن قبل التثبيت.',
    },
  },
  {
    id: 'countries-currencies',
    question: { en: 'Which countries and currencies are supported?', ar: 'ما الدول والعملات المدعومة؟' },
    answer: {
      en: 'ERP+ supports multi-currency functional accounting, FX rate snapshots, and configurable entity settings. Country-specific statutory packs are enabled only for validated country configurations.',
      ar: 'يدعم ERP+ المحاسبة متعددة العملات ولقطات أسعار الصرف وإعدادات الكيانات المرنة، بينما تُفعّل حزم الامتثال النظامي للدول المعتمدة والمختبرة فقط.',
    },
  },
  {
    id: 'payroll-tax',
    question: { en: 'Are payroll and tax features available in every country?', ar: 'هل تتوفر مزايا الرواتب والضرائب في كل دولة؟' },
    answer: {
      en: 'No. Statutory payroll calculations, local tax rules, and electronic invoicing depend on supported and validated country configurations. ERP+ does not claim automatic compliance for unvalidated jurisdictions.',
      ar: 'لا. تعتمد احتسابات الرواتب النظامية وقواعد الضرائب والفوترة الإلكترونية على توفر حزمة دولة معتمدة ومختبرة، ولا يدّعي النظام امتثالاً تلقائياً لأي دولة غير مفعّلة.',
    },
  },
  {
    id: 'change-packages',
    question: { en: 'What happens when we change packages?', ar: 'ماذا يحدث عند تغيير الباقة؟' },
    answer: {
      en: 'ERP+ previews feature, dependency, and quota impacts before any upgrade or downgrade takes effect. Historical financial and operational records are preserved and never silently deleted when a module is disabled.',
      ar: 'يعرض ERP+ معاينة لأثر التغيير على الوحدات والاعتمادات والحصص قبل التنفيذ، وتُحفظ السجلات المالية والتشغيلية التاريخية ولا تُحذف تلقائياً عند تعطيل أي وحدة.',
    },
  },
  {
    id: 'contact-team',
    question: { en: 'How can we contact the team?', ar: 'كيف يمكننا التواصل مع الفريق؟' },
    answer: {
      en: 'ERP+ is operated by Value Plus Ltd. Submit the contact or demo enquiry form on this page, visit www.valueplus-sd.com, or email info@valueplus-sd.com.',
      ar: 'تتولى شركة Value Plus Ltd تشغيل منصة ERP+. يمكنك إرسال نموذج التواصل أو العرض التوضيحي في هذه الصفحة، أو زيارة www.valueplus-sd.com أو مراسلتنا على info@valueplus-sd.com.',
    },
    isOperatorFaq: true,
  },
];

export const UI_COPY = {
  en: {
    skipToContent: 'Skip to main content',
    nav: {
      product: 'Product',
      modules: 'Modules',
      solutions: 'Solutions',
      pricing: 'Pricing',
      resources: 'Resources',
      contact: 'Contact',
      signIn: 'Sign in',
      startTrial: 'Start Free Trial',
      bookDemo: 'Book a Demo',
      langSwitch: 'العربية',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
    },
    hero: {
      operatorBadge: SITE_CONFIG.heroOperatorEn,
      headline: 'Your entire business. Beautifully connected.',
      supporting:
        'Bring finance, sales, inventory, people and operations together in one flexible platform, built to grow with your business.',
      primaryCta: 'Start Free Trial',
      secondaryCta: 'Explore the Platform',
      benefitsLine: 'Modular subscriptions · Arabic and English · Connected workflows',
      previewNote: 'Illustrative ERP+ workspace · Fictional data (Al-Noor Trading Co.)',
    },
    preview: {
      eyebrow: 'Interactive Platform Exploration',
      title: 'See how everything works together.',
      subtitle:
        'Switch between operational workspaces below. Every view shares the same underlying records, permissions, and balanced accounting core—shown here with isolated fictional demonstration data.',
      tabs: {
        overview: 'Overview',
        finance: 'Finance',
        sales: 'Sales',
        inventory: 'Inventory',
        people: 'People',
      },
    },
    stories: {
      eyebrow: 'Why ERP+',
      items: [
        {
          id: 'clarity',
          tag: 'Financial Clarity',
          title: 'Run your business with clarity',
          body: 'Monitor cash position, receivables, payables, and live financial statements from one reconciled general ledger. Every posted entry is immutable and traceable to its originating transaction.',
          cta: 'Explore Finance Modules',
          targetGroup: 'finance' as ModuleGroupKey,
        },
        {
          id: 'connected',
          tag: 'Shared Records',
          title: 'Keep every department connected',
          body: 'Sales orders reserve warehouse stock atomically, goods receipts drive 3-way invoice matching, and approved project hours flow straight to client billing—eliminating duplicate spreadsheets.',
          cta: 'See Connected Workflows',
          href: '#workflows',
        },
        {
          id: 'grow',
          tag: 'Modular Scale',
          title: 'Grow with your business',
          body: 'Start with core modules for a single branch, then activate HR, Payroll, Projects, Portals, additional users, multiple branches, and Group Consolidation as your organisation expands.',
          cta: 'Compare Packages',
          href: '#pricing',
        },
      ],
    },
    modules: {
      eyebrow: 'Module Explorer',
      title: 'Every core capability, organised by department',
      subtitle:
        'Select a category to inspect module capabilities, package eligibility, and readiness from the ERP+ catalogue.',
      countryNotice:
        'Country-dependent functionality: Payroll statutory calculations, local tax rules, and electronic invoicing require an active, validated country configuration.',
      exploreBtn: 'Explore Details',
      badgeAvailable: 'Available',
      badgeCountry: 'Country Config Required',
      badgeEnterprise: 'Enterprise',
    },
    solutions: {
      eyebrow: 'Solutions by Business Size',
      title: 'A clear pathway for every stage of growth',
      subtitle: 'Credible, well-scoped packages built around real platform capabilities—without unsupported industry promises.',
      items: [
        {
          id: 'small',
          planCode: 'starter' as const,
          title: 'Small Businesses',
          subtitle: 'Starter · 1 Entity · 1 Branch',
          desc: 'Establish disciplined daily accounting, sales invoicing, purchasing, and stock control with guided onboarding.',
          highlights: [
            'Core Finance (M01), Sales (M02), Procurement (M03), Inventory (M04)',
            'Up to 5 internal users, 10 ESS seats, 20 portal seats, 10 GB storage',
            'Guided master-data and opening-balance import templates',
          ],
          cta: 'Start Starter Trial',
          action: 'trial' as const,
        },
        {
          id: 'growing',
          planCode: 'business' as const,
          title: 'Growing Organisations',
          subtitle: 'Business · Up to 3 Entities · 5 Branches',
          desc: 'Coordinate departments across advanced finance, HR, projects, maintenance, and customer/supplier portals.',
          highlights: [
            'Adds HR (M05), Projects (M07), Maintenance (M10), Portals (M12)',
            'Up to 25 internal users, 100 ESS seats, 100 portal seats, 100 GB storage',
            'Eligible for Payroll*, POS, Manufacturing, and Quality add-ons',
          ],
          cta: 'Start Business Trial',
          action: 'trial' as const,
        },
        {
          id: 'enterprise',
          planCode: 'enterprise' as const,
          title: 'Large Enterprises',
          subtitle: 'Enterprise · Up to 10 Entities · 30 Branches',
          desc: 'Unify multi-entity groups with FX consolidation, intercompany eliminations, SSO, and contracted deployment options.',
          highlights: [
            'Includes Group Consolidation & SSO (M15), Manufacturing (M09), Payroll*',
            'Up to 100 internal users, 500 ESS seats, 500 portal seats, 500 GB storage',
            'Dedicated migration scoping & contracted support terms',
          ],
          cta: 'Request Enterprise Consultation',
          action: 'demo' as const,
        },
      ],
    },
    workflows: {
      eyebrow: 'Connected Workflow Demonstration',
      title: 'Inspect every step from first document to posted ledger',
      subtitle: 'Choose a workflow and select any step to see how ERP+ coordinates departments automatically.',
      modulesLabel: 'Modules involved',
      outcomeLabel: 'Operational outcome',
    },
    pricing: {
      eyebrow: 'Packages & Pricing',
      title: 'Clear capacities designed for modular growth',
      subtitle: 'Compare Starter, Business, and Enterprise limits. Commercial pricing is confirmed by Value Plus Ltd.',
      contactSales: 'Contact Sales',
      pricingPolicyNote:
        'Illustrative planning prices remain internal until commercial pricing is approved. Default trial is 14 days with a 7-day post-due grace policy.',
      usersLabel: 'Internal users',
      essLabel: 'Employee self-service',
      portalLabel: 'External portal seats',
      entitiesLabel: 'Legal entities',
      branchesLabel: 'Branches',
      storageLabel: 'Storage',
      trialLabel: 'Default trial',
      daysUnit: 'days',
      modulesLabel: 'Included modules',
      addonsLabel: 'Add-ons',
      supportLabel: 'Support',
      expandTableShow: 'Compare detailed capabilities & limits',
      expandTableHide: 'Hide detailed comparison',
    },
    portals: {
      eyebrow: 'Portals & Responsive Web Experience',
      title: 'Self-service for customers, suppliers, and employees',
      subtitle:
        'A responsive web experience across desktop and phone browsers. Each portal user sees only the records permitted by their role and account.',
      tabs: [
        {
          id: 'customer',
          label: 'Customer Portal',
          badge: 'M12 · Scoped to customer account',
          items: ['Orders & delivery progress', 'Invoices & payment history', 'Claims & controlled returns', 'Approved refund status'],
          desktopTitle: 'Customer Portal — Horizon Retail LLC',
          desktopRows: [
            { ref: 'SO-2026-0418', label: 'Delivery 2 of 2 Complete', val: '$12,500', status: 'Invoiced' },
            { ref: 'INV-2026-4412', label: 'Receipt Allocated', val: '$0.00 Due', status: 'Paid' },
            { ref: 'CLM-2026-019', label: 'Return Inspection Approved', val: '$640', status: 'Refund Approved' },
          ],
          mobileTitle: 'Order #SO-0418',
          mobileSubtitle: 'Delivered · Invoice Settled · Internal notes hidden',
        },
        {
          id: 'supplier',
          label: 'Supplier Portal',
          badge: 'M12 · Verified supplier contact',
          items: ['RFQs & quotation submissions', 'Issued purchase orders', 'Invoice submission & 3-way match', 'Payment & settlement status'],
          desktopTitle: 'Supplier Portal — Industrial Supply Co.',
          desktopRows: [
            { ref: 'RFQ-2026-0081', label: 'Q1 Packaging Materials', val: 'Open', status: 'Quote Sent' },
            { ref: 'PO-2026-0194', label: '200 Units · Main Hub', val: '$14,200', status: 'Approved' },
            { ref: 'BILL-SUP-882', label: '3-Way Match Verified', val: '$14,200', status: 'Scheduled' },
          ],
          mobileTitle: 'PO #0194 Approved',
          mobileSubtitle: '3-Way Match Passed · Payment Scheduled',
        },
        {
          id: 'employee',
          label: 'Employee Portal',
          badge: 'M05 / M06 · Dedicated ESS seat',
          items: ['Leave requests & balances', 'Attendance overview', 'Expense claims', 'Authorised payslips'],
          desktopTitle: 'Employee Self-Service — Tariq Mansour',
          desktopRows: [
            { ref: 'LV-2026-084', label: 'Annual Leave (5 Days)', val: 'Dec 20–24', status: 'Approved' },
            { ref: 'EXP-2026-112', label: 'Client Site Travel', val: '$185.00', status: 'Reviewed' },
            { ref: 'PAY-2026-11', label: 'November Payslip', val: 'Available', status: 'Published' },
          ],
          mobileTitle: 'Leave Approved',
          mobileSubtitle: '5 Days · Latest payslip ready to view',
        },
      ],
    },
    trust: {
      eyebrow: 'Trust & Business Controls',
      title: 'Verified security controls and structured implementation',
      subtitle: 'Only implemented platform controls are listed below—no fabricated logos, certifications, or unverified claims.',
      controls: [
        { title: 'Tenant Data Separation', desc: 'PostgreSQL FORCE Row-Level Security under a non-owner runtime role isolates every tenant at the database layer.' },
        { title: 'Role-Based Permissions', desc: 'Central policy checks enforce membership, subscription status, module entitlement, role permissions, and quotas.' },
        { title: 'Approval Workflows', desc: 'Separation of duties prevents self-approval on payroll, leave, bank transfers, and refunds.' },
        { title: 'Immutable Audit History', desc: 'Posted financial journals, stock moves, and control events are protected by database immutability triggers.' },
        { title: 'Authentication & SSO', desc: 'Per-user salted hashing, hardened JWT verification, session revocation, and Enterprise OIDC/SAML SSO.' },
        { title: 'Backup & Recovery Drills', desc: 'Documented backup procedures verified with isolated restore drills checking RLS and financial data parity.' },
      ],
      onboardingTitle: 'Onboarding & Implementation',
      onboardingSubtitle: 'Complex migrations, custom integrations, and enterprise rollouts are scoped separately with Value Plus Ltd.',
      steps: [
        { num: '01', title: 'Choose a package or consultation', desc: 'Start a 14-day trial or review scope with Value Plus Ltd.' },
        { num: '02', title: 'Configure organisation & modules', desc: 'Set up entities, branches, fiscal periods, currencies, and roles.' },
        { num: '03', title: 'Import validated business data', desc: 'Upload master data and opening balances with dry-run reconciliation.' },
        { num: '04', title: 'Assign roles & train users', desc: 'Onboard staff and portal contacts with least-privilege permissions.' },
        { num: '05', title: 'Launch with agreed support', desc: 'Go live with structured support and phased module expansion.' },
      ],
      onboardingCta: 'Discuss Your Requirements',
    },
    faq: {
      eyebrow: 'Frequently Asked Questions',
      title: 'Straightforward answers about ERP+ and Value Plus Ltd',
    },
    contact: {
      eyebrow: 'Contact & Consultation',
      title: 'Let’s find the right ERP+ solution for your business.',
      subtitle:
        'Tell us about your team size, branches, and required modules. Enquiries are saved directly in our backend and routed to Value Plus Ltd for follow-up.',
      operatorLabel: 'Platform Operator',
      websiteLabel: 'Corporate Website',
      emailLabel: 'Contact Email',
      notice: 'Submitting this form records an enquiry for Value Plus Ltd—it is not an automated calendar booking.',
    },
    finalCta: {
      headline: 'Bring your business together.',
      supporting: 'Discover the ERP+ modules and package that fit your organisation.',
      primary: 'Start Free Trial',
      secondary: 'Book a Demo',
    },
    footer: {
      description:
        'Modular multitenant ERP SaaS platform connecting finance, sales, procurement, inventory, people, projects, portals, and enterprise consolidation.',
      operatorStatement: SITE_CONFIG.operatorStatementEn,
      colProduct: 'Product',
      colModules: 'Modules',
      colResources: 'Resources & Legal',
      colOperator: 'Operator',
      privacy: 'Privacy Policy',
      terms: 'Terms of Service',
      workspace: 'Sign in to Workspace',
      copyright: '© {year} Value Plus Ltd. All rights reserved.',
    },
    consent: {
      text: 'Optional analytics help measure CTA and explorer usage only (never personal form values).',
      accept: 'Accept',
      decline: 'Decline',
    },
  },
  ar: {
    skipToContent: 'انتقل إلى المحتوى الرئيسي',
    nav: {
      product: 'المنتج',
      modules: 'الوحدات',
      solutions: 'الحلول',
      pricing: 'الباقات',
      resources: 'الموارد',
      contact: 'تواصل معنا',
      signIn: 'تسجيل الدخول',
      startTrial: 'ابدأ تجربتك المجانية',
      bookDemo: 'احجز عرضاً توضيحياً',
      langSwitch: 'English',
      openMenu: 'فتح قائمة التنقل',
      closeMenu: 'إغلاق قائمة التنقل',
    },
    hero: {
      operatorBadge: SITE_CONFIG.heroOperatorAr,
      headline: 'جميع أعمالك، مترابطة بانسيابية.',
      supporting:
        'اجمع الشؤون المالية والمبيعات والمخزون والموارد البشرية والعمليات في منصة مرنة تنمو مع أعمالك.',
      primaryCta: 'ابدأ تجربتك المجانية',
      secondaryCta: 'استكشف المنصة',
      benefitsLine: 'اشتراكات مرنة حسب الوحدات · العربية والإنجليزية · إجراءات عمل مترابطة',
      previewNote: 'معاينة توضيحية لواجهة ERP+ · بيانات افتراضية لشركة النور للتجارة',
    },
    preview: {
      eyebrow: 'استكشاف تفاعلي للمنصة',
      title: 'اكتشف كيف تتكامل أعمالك في منصة واحدة.',
      subtitle:
        'تنقّل بين مساحات العمل التشغيلية أدناه. تتشارك جميع الشاشات نفس السجلات والصلاحيات والنواة المحاسبية المتوازنة — معروضة هنا ببيانات افتراضية معزولة تماماً.',
      tabs: {
        overview: 'نظرة عامة',
        finance: 'المالية',
        sales: 'المبيعات',
        inventory: 'المخزون',
        people: 'الموارد البشرية',
      },
    },
    stories: {
      eyebrow: 'لماذا ERP+',
      items: [
        {
          id: 'clarity',
          tag: 'وضوح مالي',
          title: 'أدر أعمالك بوضوح كامل',
          body: 'تابع الموقف النقدي والذمم المدينة والدائنة والقوائم المالية الحية من أستاذ عام متوازن واحد، حيث يُحفظ كل قيد مرحّل دون تعديل ويرتبط بمستنده الأصلي.',
          cta: 'استكشف وحدات المالية',
          targetGroup: 'finance' as ModuleGroupKey,
        },
        {
          id: 'connected',
          tag: 'سجلات مشتركة',
          title: 'حافظ على ترابط جميع الأقسام',
          body: 'تحجز أوامر البيع المخزون تلقائياً، وتغذي إيصالات الاستلام المطابقة الثلاثية لفواتير الموردين، وتتحول ساعات المشاريع المعتمدة إلى فواتير عملاء دون تكرار.',
          cta: 'شاهد سير العمل المترابط',
          href: '#workflows',
        },
        {
          id: 'grow',
          tag: 'نمو معياري',
          title: 'توسّع مع نمو أعمالك',
          body: 'ابدأ بالوحدات الأساسية لفرع واحد، ثم فعّل الموارد البشرية والرواتب والمشاريع والبوابات والمستخدمين الإضافيين والفروع المتعددة وتوحيد المجموعة عند التوسع.',
          cta: 'قارن الباقات',
          href: '#pricing',
        },
      ],
    },
    modules: {
      eyebrow: 'مستكشف الوحدات',
      title: 'جميع القدرات الأساسية، منظمة حسب الإدارة',
      subtitle: 'اختر فئة لاستعراض قدرات الوحدات والباقات المؤهلة وحالة الجاهزية من دليل ERP+ المعتمد.',
      countryNotice:
        'مزايا تعتمد على الدولة: تتطلب احتسابات الرواتب النظامية وقواعد الضرائب المحلية والفوترة الإلكترونية تفعيل حزمة دولة معتمدة ومختبرة.',
      exploreBtn: 'عرض التفاصيل',
      badgeAvailable: 'متوفرة',
      badgeCountry: 'تتطلب إعداد دولة',
      badgeEnterprise: 'باقة المؤسسات',
    },
    solutions: {
      eyebrow: 'حلول حسب حجم الأعمال',
      title: 'مسار واضح لكل مرحلة من مراحل النمو',
      subtitle: 'باقات مدروسة مبنية على قدرات المنصة الفعلية دون وعود قطاعية غير موثقة.',
      items: [
        {
          id: 'small',
          planCode: 'starter' as const,
          title: 'الشركات الصغيرة',
          subtitle: 'الأساسية · كيان واحد · فرع واحد',
          desc: 'تأسيس محاسبة يومية منضبطة ومبيعات ومشتريات وضبط مخزون مع تهيئة موجهة.',
          highlights: [
            'المالية (M01) والمبيعات (M02) والمشتريات (M03) والمخزون (M04)',
            'حتى 5 مستخدمين داخليين، 10 موظفين ESS، 20 بوابة خارجية، و10 جيجابايت تخزين',
            'قوالب موجهة لاستيراد البيانات الأساسية والأرصدة الافتتاحية',
          ],
          cta: 'ابدأ تجربة الباقة الأساسية',
          action: 'trial' as const,
        },
        {
          id: 'growing',
          planCode: 'business' as const,
          title: 'المؤسسات النامية',
          subtitle: 'الأعمال · حتى 3 كيانات · 5 فروع',
          desc: 'تنسيق الأقسام عبر المالية المتقدمة والموارد البشرية والمشاريع والصيانة وبوابات العملاء والموردين.',
          highlights: [
            'تضيف الموارد البشرية (M05) والمشاريع (M07) والصيانة (M10) والبوابات (M12)',
            'حتى 25 مستخدماً داخلياً، 100 ESS، 100 بوابة، و100 جيجابايت تخزين',
            'مؤهلة لإضافات الرواتب* ونقاط البيع والتصنيع والجودة',
          ],
          cta: 'ابدأ تجربة باقة الأعمال',
          action: 'trial' as const,
        },
        {
          id: 'enterprise',
          planCode: 'enterprise' as const,
          title: 'المؤسسات الكبرى',
          subtitle: 'المؤسسات · حتى 10 كيانات · 30 فرعاً',
          desc: 'توحيد المجموعات متعددة الكيانات بترجمة العملات واستبعادات المعاملات البينية وSSO وخيارات النشر التعاقدية.',
          highlights: [
            'تشمل توحيد المجموعة وSSO (M15) والتصنيع (M09) والرواتب*',
            'حتى 100 مستخدم داخلي، 500 ESS، 500 بوابة، و500 جيجابايت تخزين',
            'تخطيط ترحيل بيانات مخصص وشروط دعم تعاقدية',
          ],
          cta: 'اطلب استشارة للمؤسسات',
          action: 'demo' as const,
        },
      ],
    },
    workflows: {
      eyebrow: 'عرض سير العمل المترابط',
      title: 'تتبع كل خطوة من أول مستند وحتى الترحيل المحاسبي',
      subtitle: 'اختر مسار عمل واضغط على أي خطوة لاستعراض الشرح وتفاصيل الواجهة المرتبطة بها.',
      modulesLabel: 'الوحدات المشاركة',
      outcomeLabel: 'الأثر التشغيلي',
    },
    pricing: {
      eyebrow: 'الباقات والأسعار',
      title: 'سعات واضحة مصممة للنمو المعياري',
      subtitle: 'قارن بين الباقة الأساسية وباقة الأعمال وباقة المؤسسات. تُؤكد الأسعار التجارية عبر Value Plus Ltd.',
      contactSales: 'تواصل مع المبيعات',
      pricingPolicyNote:
        'تبقى الأسعار التخطيطية داخلية حتى اعتماد التسعير التجاري الرسمي. مدة التجربة الافتراضية 14 يوماً مع فترة سماح 7 أيام.',
      usersLabel: 'المستخدمون الداخليون',
      essLabel: 'الخدمة الذاتية للموظفين',
      portalLabel: 'مقاعد البوابات الخارجية',
      entitiesLabel: 'الكيانات القانونية',
      branchesLabel: 'الفروع',
      storageLabel: 'التخزين',
      trialLabel: 'التجربة الافتراضية',
      daysUnit: 'يوماً',
      modulesLabel: 'الوحدات المشمولة',
      addonsLabel: 'الإضافات',
      supportLabel: 'الدعم',
      expandTableShow: 'مقارنة المزايا والحدود بالتفصيل',
      expandTableHide: 'إخفاء جدول المقارنة',
    },
    portals: {
      eyebrow: 'البوابات وتجربة الويب المتجاوبة',
      title: 'خدمة ذاتية للعملاء والموردين والموظفين',
      subtitle: 'تجربة ويب متجاوبة على الحاسوب والهاتف المحمول، حيث يرى كل مستخدم السجلات المصرح بها لدوره وحسابه فقط.',
      tabs: [
        {
          id: 'customer',
          label: 'بوابة العملاء',
          badge: 'M12 · معزولة بحساب العميل',
          items: ['الطلبات ومراحل التسليم', 'الفواتير وسجل المدفوعات', 'المطالبات والمرتجعات المضبوطة', 'حالة الاسترداد المعتمد'],
          desktopTitle: 'بوابة العملاء — شركة الأفق للتجزئة',
          desktopRows: [
            { ref: 'SO-2026-0418', label: 'تسليم 2 من 2 مكتمل', val: '$12,500', status: 'مفوترة' },
            { ref: 'INV-2026-4412', label: 'تم تخصيص السداد', val: '$0.00', status: 'مسددة' },
            { ref: 'CLM-2026-019', label: 'فحص الإرجاع معتمد', val: '$640', status: 'استرداد معتمد' },
          ],
          mobileTitle: 'طلب #SO-0418',
          mobileSubtitle: 'تم التسليم · الفاتورة مسددة · الملاحظات الداخلية مخفية',
        },
        {
          id: 'supplier',
          label: 'بوابة الموردين',
          badge: 'M12 · جهة اتصال مورد موثقة',
          items: ['طلبات التسعير وعروض الأسعار', 'أوامر الشراء الصادرة', 'تقديم الفواتير والمطابقة الثلاثية', 'حالة السداد والتسوية'],
          desktopTitle: 'بوابة الموردين — شركة التوريدات الصناعية',
          desktopRows: [
            { ref: 'RFQ-2026-0081', label: 'مواد تغليف الربع الأول', val: 'مفتوح', status: 'تم إرسال العرض' },
            { ref: 'PO-2026-0194', label: '200 وحدة · المستودع الرئيسي', val: '$14,200', status: 'معتمد' },
            { ref: 'BILL-SUP-882', label: 'مطابقة ثلاثية ناجحة', val: '$14,200', status: 'مجدولة للسداد' },
          ],
          mobileTitle: 'أمر شراء #0194 معتمد',
          mobileSubtitle: 'مطابقة ثلاثية مكتملة · السداد مجدول',
        },
        {
          id: 'employee',
          label: 'بوابة الموظفين',
          badge: 'M05 / M06 · مقعد ESS مخصص',
          items: ['طلبات وأرصدة الإجازات', 'ملخص الحضور والانصراف', 'مطالبات المصروفات', 'قسائم الراتب المصرح بها'],
          desktopTitle: 'بوابة الموظف — طارق منصور',
          desktopRows: [
            { ref: 'LV-2026-084', label: 'إجازة سنوية (5 أيام)', val: '20–24 ديسمبر', status: 'معتمدة' },
            { ref: 'EXP-2026-112', label: 'تنقل موقع عميل', val: '$185.00', status: 'تمت المراجعة' },
            { ref: 'PAY-2026-11', label: 'قسيمة راتب نوفمبر', val: 'متاحة', status: 'منشورة' },
          ],
          mobileTitle: 'تم اعتماد الإجازة',
          mobileSubtitle: '5 أيام · أحدث قسيمة راتب جاهزة للعرض',
        },
      ],
    },
    trust: {
      eyebrow: 'الثقة وضوابط الأعمال',
      title: 'ضوابط أمان موثقة ومنهجية تنفيذ منظمة',
      subtitle: 'نعرض فقط الضوابط المنفّذة فعلياً في المنصة — دون شعارات أو شهادات أو إحصاءات غير موثقة.',
      controls: [
        { title: 'عزل بيانات المستأجرين', desc: 'أمان على مستوى الصفوف في PostgreSQL (FORCE RLS) تحت دور غير مالك يعزل كل شركة.' },
        { title: 'صلاحيات مبنية على الأدوار', desc: 'تحقق مركزي في كل طلب من العضوية وحالة الاشتراك واستحقاق الوحدة والصلاحيات والحصص.' },
        { title: 'مسارات الموافقة وفصل المهام', desc: 'منع الموافقة الذاتية على الرواتب والإجازات والتحويلات البنكية والاستردادات.' },
        { title: 'سجل تدقيق غير قابل للتغيير', desc: 'حماية القيود المرحّلة وحركات المخزون وأحداث التحكم عبر مشغلات قاعدة بيانات.' },
        { title: 'المصادقة والدخول الموحد', desc: 'تشفير كلمات المرور بملح فريد، تحقق صارم لـ JWT، إلغاء فوري للجلسات، ودعم SSO للمؤسسات.' },
        { title: 'النسخ الاحتياطي وتجارب الاستعادة', desc: 'إجراءات موثقة للنسخ الاحتياطي وتجارب استعادة معزولة تتحقق من سلامة البيانات وعزل الصفوف.' },
      ],
      onboardingTitle: 'التهيئة والتنفيذ',
      onboardingSubtitle: 'تُخطط عمليات الترحيل المعقدة والتكاملات الخاصة ومشاريع المؤسسات بشكل مستقل مع Value Plus Ltd.',
      steps: [
        { num: '01', title: 'اختيار الباقة أو حجز استشارة', desc: 'ابدأ تجربة 14 يوماً أو راجع النطاق مع Value Plus Ltd.' },
        { num: '02', title: 'إعداد المنظمة والوحدات', desc: 'تهيئة الكيانات والفروع والفترات المالية والعملات والأدوار.' },
        { num: '03', title: 'استيراد بيانات الأعمال المتحققة', desc: 'رفع البيانات الأساسية والأرصدة الافتتاحية مع مطابقة تجريبية.' },
        { num: '04', title: 'تعيين الأدوار وتدريب المستخدمين', desc: 'إعداد الموظفين وجهات الاتصال الخارجية بأقل صلاحية لازمة.' },
        { num: '05', title: 'الإطلاق مع الدعم المتفق عليه', desc: 'التشغيل الفعلي بدعم منظم وتوسع مرحلي للوحدات.' },
      ],
      onboardingCta: 'ناقش متطلباتك معنا',
    },
    faq: {
      eyebrow: 'الأسئلة الشائعة',
      title: 'إجابات واضحة حول ERP+ وشركة Value Plus Ltd',
    },
    contact: {
      eyebrow: 'التواصل والاستشارة',
      title: 'دعنا نساعدك في اختيار الحل المناسب لأعمالك عبر ERP+.',
      subtitle:
        'شاركنا حجم فريقك وفروعك والوحدات المطلوبة. تُحفظ الاستفسارات مباشرة في الخادم وتُوجّه إلى فريق Value Plus Ltd للمتابعة.',
      operatorLabel: 'الجهة المشغّلة للمنصة',
      websiteLabel: 'الموقع الرسمي للشركة',
      emailLabel: 'البريد الإلكتروني للتواصل',
      notice: 'إرسال هذا النموذج يسجل استفساراً لدى Value Plus Ltd ولا يُعد حجزاً تلقائياً لموعد مؤكد.',
    },
    finalCta: {
      headline: 'اجمع أعمالك في منصة واحدة.',
      supporting: 'اكتشف وحدات ERP+ والباقة المناسبة لاحتياجات مؤسستك.',
      primary: 'ابدأ تجربتك المجانية',
      secondary: 'احجز عرضاً توضيحياً',
    },
    footer: {
      description:
        'منصة ERP سحابية معيارية متعددة المستأجرين تربط المالية والمبيعات والمشتريات والمخزون والموارد البشرية والمشاريع والبوابات وتوحيد المجموعات.',
      operatorStatement: SITE_CONFIG.operatorStatementAr,
      colProduct: 'المنتج',
      colModules: 'الوحدات',
      colResources: 'الموارد والسياسات',
      colOperator: 'التشغيل والتواصل',
      privacy: 'سياسة الخصوصية',
      terms: 'شروط الخدمة',
      workspace: 'تسجيل الدخول إلى المنصة',
      copyright: '© {year} Value Plus Ltd. جميع الحقوق محفوظة.',
    },
    consent: {
      text: 'تساعد التحليلات الاختيارية في قياس استخدام الأزرار والمستكشف فقط (دون إرسال بيانات النماذج الشخصية).',
      accept: 'قبول',
      decline: 'رفض',
    },
  },
} as const;

export function pickText(text: BilingualText, locale: Locale): string {
  return locale === 'ar' ? text.ar : text.en;
}
