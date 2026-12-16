import { Locale } from '@erp-plus/shared';

export interface BilingualText {
  en: string;
  ar: string;
}

export type ModuleGroupKey =
  | 'financial'
  | 'sales'
  | 'supply_chain'
  | 'people_projects'
  | 'intelligence_governance';

export type AvailabilityStatus = 'available' | 'country_config' | 'enterprise';

export interface HomepageModule {
  key: string;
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

export interface HomepageWorkflow {
  id: string;
  title: BilingualText;
  summary: BilingualText;
  steps: BilingualText[];
  modules: string[];
  outcome: BilingualText;
}

export interface IntegrationItem {
  id: string;
  group: 'payments' | 'banks' | 'commerce' | 'messaging' | 'payroll_statutory' | 'apis';
  name: BilingualText;
  status: 'available' | 'requires_config' | 'planned';
  description: BilingualText;
}

export interface FaqItem {
  id: string;
  question: BilingualText;
  answer: BilingualText;
  hasCorporateLink?: boolean;
}

export const SITE_CONFIG = {
  productName: 'ERP+',
  ownerName: 'Value Plus',
  corporateUrl: 'https://www.valueplus-sd.com',
  corporateDisplay: 'www.valueplus-sd.com',
  productionUrl: process.env.NEXT_PUBLIC_SITE_URL || 'https://erp-plus-git-main-mohamed-el-kheir.vercel.app',
  commercialPricingApproved: process.env.NEXT_PUBLIC_COMMERCIAL_PRICING_APPROVED === 'true',
  termsVersion: '2026-12',
} as const;

export const MODULE_GROUPS: Array<{ key: ModuleGroupKey | 'all'; label: BilingualText }> = [
  { key: 'all', label: { en: 'All Modules (16)', ar: 'جميع الوحدات (16)' } },
  { key: 'financial', label: { en: 'Financial Management', ar: 'الإدارة المالية' } },
  { key: 'sales', label: { en: 'Sales & Customer Management', ar: 'المبيعات وإدارة العملاء' } },
  { key: 'supply_chain', label: { en: 'Supply Chain & Operations', ar: 'سلسلة الإمداد والعمليات' } },
  { key: 'people_projects', label: { en: 'People & Projects', ar: 'الموارد البشرية والمشاريع' } },
  { key: 'intelligence_governance', label: { en: 'Enterprise Intelligence & Governance', ar: 'ذكاء الأعمال والحوكمة المؤسسية' } },
];

export const HOMEPAGE_MODULES: HomepageModule[] = [
  {
    key: 'M01',
    group: 'financial',
    icon: 'ledger',
    name: { en: 'Finance & Accounting', ar: 'المالية والمحاسبة' },
    description: {
      en: 'Maintain balanced general ledgers, receivables, payables, cash management, and auditable financial statements.',
      ar: 'إدارة الأستاذ العام المتوازن، الذمم المدينة والدائنة، النقد والبنوك، والقوائم المالية القابلة للتدقيق.',
    },
    capabilities: [
      { en: 'Double-entry journals with immutable posted records and linked reversals', ar: 'قيود يومية مزدوجة غير قابلة للتعديل بعد الترحيل مع قيود عكسية مرتبطة' },
      { en: 'Fiscal period locks, multi-currency FX snapshots, and reconciliation', ar: 'إقفال الفترات المالية، لقطات أسعار الصرف متعددة العملات، والتسوية' },
      { en: 'Reconciled trial balance, balance sheet, income statement, and cash flow', ar: 'ميزان مراجعة وميزانية عمومية وقائمة دخل وتدفقات نقدية متطابقة' },
    ],
    packageEligibility: { en: 'Starter (Core) · Business & Enterprise (Advanced)', ar: 'الأساسية (أساسي) · الأعمال والمؤسسات (متقدم)' },
    availability: 'available',
    requiresCountryConfig: true,
    dependencies: ['M16'],
  },
  {
    key: 'M02',
    group: 'sales',
    icon: 'sales',
    name: { en: 'CRM & Sales', ar: 'إدارة علاقات العملاء والمبيعات' },
    description: {
      en: 'Manage leads, quotations, approved sales orders, dispatches, customer invoicing, and returns in one chain.',
      ar: 'إدارة العملاء المحتملين وعروض الأسعار وأوامر البيع المعتمدة والتسليم والفوترة والمرتجعات في سلسلة واحدة.',
    },
    capabilities: [
      { en: 'Lead-to-quotation conversion with traceable order approvals', ar: 'تحويل الفرص إلى عروض أسعار وأوامر بيع معتمدة وقابلة للتتبع' },
      { en: 'Partial deliveries, linked customer invoices, and controlled returns', ar: 'التسليم الجزئي، الفواتير المرتبطة، وإدارة المرتجعات المضبوطة' },
      { en: 'Automatic accounting and stock reservation updates on confirmation', ar: 'تحديث تلقائي للقيود المحاسبية وحجز المخزون عند التأكيد' },
    ],
    packageEligibility: { en: 'Starter, Business & Enterprise', ar: 'الأساسية والأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M01', 'M04'],
  },
  {
    key: 'M03',
    group: 'supply_chain',
    icon: 'procurement',
    name: { en: 'Procurement', ar: 'المشتريات' },
    description: {
      en: 'Control requisitions, supplier purchase orders, goods receipts, and 3-way matched supplier bills.',
      ar: 'ضبط طلبات الشراء وأوامر الموردين وإيصالات الاستلام ومطابقة فواتير الموردين الثلاثية.',
    },
    capabilities: [
      { en: 'Requisitions and purchase orders routed through approval rules', ar: 'طلبات وأوامر شراء تخضع لمسارات موافقة محددة' },
      { en: '3-way matching across PO, goods receipt, and supplier bill with tolerance holds', ar: 'المطابقة الثلاثية بين أمر الشراء والاستلام وفاتورة المورد مع حجز الفروقات' },
      { en: 'Authorised exception resolution and supplier payable tracking', ar: 'معالجة الاستثناءات المصرح بها وتتبع ذمم الموردين' },
    ],
    packageEligibility: { en: 'Starter (Core) · Business & Enterprise (Advanced)', ar: 'الأساسية (أساسي) · الأعمال والمؤسسات (متقدم)' },
    availability: 'available',
    dependencies: ['M16', 'M01', 'M04'],
  },
  {
    key: 'M04',
    group: 'supply_chain',
    icon: 'warehouse',
    name: { en: 'Inventory & Warehouse', ar: 'المخزون والمستودعات' },
    description: {
      en: 'Track real-time warehouse balances, reservations, transfers, and weighted average inventory valuation.',
      ar: 'متابعة أرصدة المستودعات لحظياً، الحجوزات، التحويلات، وتقييم المخزون بالمتوسط المرجح.',
    },
    capabilities: [
      { en: 'Append-only stock ledger with atomic concurrent reservation protection', ar: 'سجل حركات مخزون تراكمي يمنع السحب المتزامن والرصيد السالب' },
      { en: 'Weighted average valuation automatically linked to general ledger accounts', ar: 'تقييم بالمتوسط المرجح مرتبط تلقائياً بحسابات الأستاذ العام' },
      { en: 'Multi-warehouse transfers, stock counts, and advanced lot/serial tracking', ar: 'تحويلات بين المستودعات، الجرد، وتتبع التشغيلات والأرقام التسلسلية' },
    ],
    packageEligibility: { en: 'Starter (Core) · Business & Enterprise (Advanced)', ar: 'الأساسية (أساسي) · الأعمال والمؤسسات (متقدم)' },
    availability: 'available',
    dependencies: ['M16', 'M01'],
  },
  {
    key: 'M05',
    group: 'people_projects',
    icon: 'people',
    name: { en: 'Human Resources', ar: 'الموارد البشرية' },
    description: {
      en: 'Centralise employee directories, contracts, leave approvals, and strict field-level privacy controls.',
      ar: 'توحيد ملفات الموظفين والعقود وموافقات الإجازات مع ضوابط صارمة لإخفاء البيانات الحساسة.',
    },
    capabilities: [
      { en: 'Employee records with server-enforced salary, IBAN, and ID masking', ar: 'سجلات موظفين مع حجب خادمي للرواتب والحسابات البنكية والهويات حسب الصلاحية' },
      { en: 'Leave requests with self-approval prevention and manager routing', ar: 'طلبات الإجازات مع منع الموافقة الذاتية وتوجيهها للمدير المباشر' },
      { en: 'Department and branch assignments aligned with organisational structure', ar: 'ربط الموظفين بالأقسام والفروع والكيانات القانونية' },
    ],
    packageEligibility: { en: 'Business & Enterprise', ar: 'الأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M13'],
  },
  {
    key: 'M06',
    group: 'people_projects',
    icon: 'payroll',
    name: { en: 'Payroll', ar: 'الرواتب' },
    description: {
      en: 'Prepare, validate, and approve payroll runs with separation of duties, payslips, and accounting postings.',
      ar: 'إعداد ومراجعة واعتماد مسيرات الرواتب مع فصل الصلاحيات وإصدار قسائم الراتب والترحيل المحاسبي.',
    },
    capabilities: [
      { en: 'Country-pack validation gate before payroll calculation can run', ar: 'بوابة تحقق لحزمة الدولة المعتمدة قبل تشغيل احتساب الرواتب' },
      { en: 'Preparer-vs-approver separation of duties and balanced GL posting', ar: 'فصل مهام المُعد والمُعتمد مع ترحيل تلقائي متوازن للأستاذ العام' },
      { en: 'Employee self-service payslip distribution and bank export support', ar: 'توزيع قسائم الراتب عبر بوابة الموظف ودعم مخرجات التحويل البنكي' },
    ],
    packageEligibility: { en: 'Specialist Add-on · Included in Enterprise (Requires Country Pack)', ar: 'إضافة متخصصة · ضمن باقة المؤسسات (تتطلب حزمة دولة)' },
    availability: 'country_config',
    requiresCountryConfig: true,
    dependencies: ['M16', 'M05', 'M01'],
  },
  {
    key: 'M07',
    group: 'people_projects',
    icon: 'projects',
    name: { en: 'Projects & Services', ar: 'المشاريع والخدمات' },
    description: {
      en: 'Plan budgets, assign tasks, approve timesheets, and convert billable work into invoices without duplicates.',
      ar: 'تخطيط الميزانيات وتوزيع المهام واعتماد ساعات العمل وتحويلها إلى فواتير دون تكرار.',
    },
    capabilities: [
      { en: 'Project budgets, milestones, and role-based task tracking', ar: 'ميزانيات المشاريع والمراحل وتتبع المهام حسب الأدوار' },
      { en: 'Approved timesheet and expense billing directly linked to Finance', ar: 'فوترة ساعات العمل والمصروفات المعتمدة وربطها مباشرة بالمالية' },
      { en: 'Duplicate billing prevention and real-time project profitability view', ar: 'منع الفوترة المكررة ومتابعة ربحية المشروع بدقة' },
    ],
    packageEligibility: { en: 'Business & Enterprise', ar: 'الأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M01', 'M05'],
  },
  {
    key: 'M08',
    group: 'sales',
    icon: 'pos',
    name: { en: 'Retail & POS', ar: 'نقاط البيع والتجزئة' },
    description: {
      en: 'Operate retail cashier shifts with real-time stock deductions, controlled returns, and shift cash reconciliation.',
      ar: 'تشغيل ورديات الكاشير مع خصم فوري للمخزون ومرتجعات مضبوطة وتسوية نقدية دقيقة لكل وردية.',
    },
    capabilities: [
      { en: 'Cashier shift open/close with expected-vs-counted cash reconciliation', ar: 'فتح وإغلاق ورديات الكاشير مع مطابقة النقد الفعلي والمتوقع' },
      { en: 'Stock-integrated checkout with instant accounting journal posting', ar: 'نقطة بيع مرتبطة مباشرة بالمخزون والترحيل المحاسبي الفوري' },
      { en: 'Controlled returns that restore stock and post linked reversals', ar: 'مرتجعات مضبوطة تعيد الكميات للمخزون وترحّل قيوداً عكسية مرتبطة' },
    ],
    packageEligibility: { en: 'Specialist Add-on (Business & Enterprise)', ar: 'إضافة متخصصة (الأعمال والمؤسسات)' },
    availability: 'available',
    dependencies: ['M16', 'M04', 'M02', 'M01'],
  },
  {
    key: 'M09',
    group: 'supply_chain',
    icon: 'manufacturing',
    name: { en: 'Manufacturing', ar: 'التصنيع' },
    description: {
      en: 'Manage bills of materials, production orders, raw material issues, work-in-progress costing, and scrap.',
      ar: 'إدارة قوائم المواد وأوامر التصنيع وصرف الخامات وتكاليف تحت التشغيل والهالك.',
    },
    capabilities: [
      { en: 'Approved BOM definitions and multi-step production order execution', ar: 'قوائم مواد معتمدة وتنفيذ أوامر التصنيع عبر مراحل منضبطة' },
      { en: 'Raw material consumption, finished goods output, and scrap accounting', ar: 'صرف المواد الخام واستلام المنتج النهائي ومحاسبة الهالك' },
      { en: 'Integrated quality release gates before finished stock becomes sellable', ar: 'بوابات فحص جودة مدمجة قبل إتاحة المنتج النهائي للبيع' },
    ],
    packageEligibility: { en: 'Specialist Add-on · Included in Enterprise', ar: 'إضافة متخصصة · ضمن باقة المؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M04', 'M03', 'M01'],
  },
  {
    key: 'M10',
    group: 'supply_chain',
    icon: 'maintenance',
    name: { en: 'Assets & Maintenance', ar: 'الأصول والصيانة' },
    description: {
      en: 'Register operational assets, schedule preventive maintenance, and close audited maintenance work orders.',
      ar: 'تسجيل الأصول التشغيلية وجدولة الصيانة الوقائية وإغلاق أوامر الصيانة الموثقة.',
    },
    capabilities: [
      { en: 'Central equipment and asset register linked to branches and entities', ar: 'سجل مركزي للمعدات والأصول مرتبط بالفروع والكيانات' },
      { en: 'Work order lifecycle with immutable completion records', ar: 'دورة حياة كاملة لأوامر الصيانة مع حفظ السجلات المكتملة دون تعديل' },
      { en: 'Maintenance cost and downtime visibility for operations managers', ar: 'رؤية واضحة لتكاليف الصيانة وجاهزية المعدات لمديري العمليات' },
    ],
    packageEligibility: { en: 'Business & Enterprise', ar: 'الأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M01', 'M04'],
  },
  {
    key: 'M11',
    group: 'supply_chain',
    icon: 'quality',
    name: { en: 'Quality Management', ar: 'إدارة الجودة' },
    description: {
      en: 'Enforce inspection plans and quality holds on received or manufactured batches prior to stock release.',
      ar: 'تطبيق خطط الفحص وحجز الجودة على الدفعات المستلمة أو المصنّعة قبل الإفراج عنها للمخزون.',
    },
    capabilities: [
      { en: 'Inspection checklists linked to warehouse receipts and production batches', ar: 'قوائم فحص مرتبطة بالاستلام المخزني ودفعات الإنتاج' },
      { en: 'Quality hold blocks stock release until authorised inspection passes', ar: 'حجز الجودة يمنع صرف المخزون حتى اجتياز الفحص المعتمد' },
      { en: 'Complete pass/fail inspection history for internal audit traceability', ar: 'سجل كامل لنتائج الفحص لدعم التدقيق الداخلي والتتبع' },
    ],
    packageEligibility: { en: 'Specialist Add-on (Business & Enterprise)', ar: 'إضافة متخصصة (الأعمال والمؤسسات)' },
    availability: 'available',
    dependencies: ['M16', 'M04'],
  },
  {
    key: 'M12',
    group: 'sales',
    icon: 'portals',
    name: { en: 'Commerce & Portals', ar: 'التجارة والبوابات' },
    description: {
      en: 'Provide isolated self-service portals for customers, suppliers, and employees scoped strictly to their own records.',
      ar: 'توفير بوابات خدمة ذاتية معزولة للعملاء والموردين والموظفين ضمن حدود صلاحياتهم وسجلاتهم فقط.',
    },
    capabilities: [
      { en: 'Customer portal for orders, deliveries, invoices, claims, and refund status', ar: 'بوابة عملاء لمتابعة الطلبات والتسليم والفواتير والشكاوى وحالة الاسترداد' },
      { en: 'Supplier portal for RFQs, purchase orders, submitted bills, and payments', ar: 'بوابة موردين لطلبات عروض الأسعار وأوامر الشراء والفواتير والمدفوعات' },
      { en: 'Strict party scoping that hides internal notes and prevents ERP escalation', ar: 'عزل صارم يخفي الملاحظات الداخلية ويمنع الوصول لبيانات الأطراف الأخرى' },
    ],
    packageEligibility: { en: 'Business & Enterprise', ar: 'الأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16', 'M02', 'M03'],
  },
  {
    key: 'M13',
    group: 'intelligence_governance',
    icon: 'documents',
    name: { en: 'Documents & Approvals', ar: 'المستندات والموافقات' },
    description: {
      en: 'Govern document attachments, templates, and multi-step approval workflows across every ERP department.',
      ar: 'تنظيم المرفقات ونماذج المستندات ومسارات الموافقة متعددة المستويات عبر جميع أقسام المنصة.',
    },
    capabilities: [
      { en: 'Role-enforced approval routing with separation of preparer and approver', ar: 'مسارات موافقة مضبوطة بالأدوار مع فصل المُعد عن المُعتمد' },
      { en: 'Traceable approval decisions recorded in immutable audit logs', ar: 'توثيق قرارات الاعتماد في سجلات تدقيق غير قابلة للتغيير' },
      { en: 'Structured document references across orders, bills, claims, and HR', ar: 'ربط المستندات والمرفقات بأوامر البيع والشراء والمطالبات والموارد البشرية' },
    ],
    packageEligibility: { en: 'Included in Starter, Business & Enterprise', ar: 'مشمولة في الأساسية والأعمال والمؤسسات' },
    availability: 'available',
    dependencies: ['M16'],
  },
  {
    key: 'M14',
    group: 'intelligence_governance',
    icon: 'reporting',
    name: { en: 'Business Intelligence & Reporting', ar: 'ذكاء الأعمال والتقارير' },
    description: {
      en: 'Deliver role-based dashboards, operational KPIs, and governed financial and inventory reporting.',
      ar: 'تقديم لوحات قيادة مبنية على الأدوار ومؤشرات أداء وتقارير مالية ومخزنية محكومة.',
    },
    capabilities: [
      { en: 'Role-scoped executive, finance, inventory, and operations views', ar: 'لوحات قيادة مخصصة للإدارة والمالية والمخزون والعمليات حسب الدور' },
      { en: 'Reconciled live reporting directly from operational ERP ledgers', ar: 'تقارير حية متطابقة مباشرة مع دفاتر المنصة التشغيلية' },
      { en: 'Authorised data export controls respecting tenant permissions and quotas', ar: 'ضوابط تصدير بيانات مصرح بها تحترم صلاحيات وحصص الحساب' },
    ],
    packageEligibility: { en: 'Included in Starter (Core) · Business & Enterprise (Full)', ar: 'مشمولة في الأساسية (أساسي) · الأعمال والمؤسسات (كامل)' },
    availability: 'available',
    dependencies: ['M16'],
  },
  {
    key: 'M15',
    group: 'intelligence_governance',
    icon: 'enterprise',
    name: { en: 'Group & Enterprise Management', ar: 'المجموعة والمؤسسات' },
    description: {
      en: 'Consolidate multi-entity financial statements, apply FX translations, manage intercompany eliminations, and configure SSO.',
      ar: 'توحيد القوائم المالية لعدة كيانات قانونية، ترجمة العملات، استبعادات المعاملات البينية، وإعداد الدخول الموحد SSO.',
    },
    capabilities: [
      { en: 'Multi-entity group consolidation with missing-FX guards and eliminations', ar: 'توحيد مالي لعدة شركات مع التحقق من أسعار الصرف واستبعاد المعاملات البينية' },
      { en: 'Enterprise SSO provider configuration (OIDC / SAML) with domain validation', ar: 'إعداد الدخول الموحد للمؤسسات (OIDC / SAML) مع التحقق من النطاقات' },
      { en: 'Guided opening-balance migration batches with dry-run reconciliation', ar: 'دفعات ترحيل أرصدة افتتاحية مع معاينة تجريبية ومطابقة كاملة قبل التثبيت' },
    ],
    packageEligibility: { en: 'Enterprise Package', ar: 'باقة المؤسسات' },
    availability: 'enterprise',
    dependencies: ['M16', 'M01', 'M14'],
  },
  {
    key: 'M16',
    group: 'intelligence_governance',
    icon: 'platform',
    name: { en: 'Platform, Security & Integrations', ar: 'المنصة والأمان والتكاملات' },
    description: {
      en: 'Foundational tenant isolation, entitlements, user seat quotas, bilingual UI, and governed API access.',
      ar: 'البنية التأسيسية لعزل البيانات، إدارة الاستحقاقات وحصص المقاعد، الواجهة ثنائية اللغة، وواجهات البرمجة المحكومة.',
    },
    capabilities: [
      { en: 'PostgreSQL Row-Level Security enforcing strict tenant data separation', ar: 'أمان على مستوى الصفوف في قاعدة البيانات لضمان عزل بيانات كل شركة' },
      { en: 'Central policy engine checking membership, subscription, role, and quota', ar: 'محرك سياسات مركزي يتحقق من العضوية والاشتراك والدور والحصة في كل طلب' },
      { en: 'Bilingual English (LTR) & Modern Standard Arabic (RTL) workspace experience', ar: 'تجربة عمل كاملة باللغتين العربية (RTL) والإنجليزية (LTR)' },
    ],
    packageEligibility: { en: 'Included in Starter, Business & Enterprise', ar: 'مشمولة في الأساسية والأعمال والمؤسسات' },
    availability: 'available',
    dependencies: [],
  },
];

export const HOMEPAGE_PACKAGES: HomepagePackage[] = [
  {
    code: 'starter',
    name: { en: 'Starter', ar: 'الباقة الأساسية' },
    audience: { en: 'Small businesses', ar: 'للشركات الصغيرة' },
    summary: {
      en: 'Core accounting, sales, purchasing, and stock control for single-entity teams getting organised fast.',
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
    support: { en: 'Guided onboarding & standard email/ticket support', ar: 'تهيئة موجهة ودعم قياسي عبر التذاكر والبريد' },
    billingPeriods: { en: 'Monthly or annual contract', ar: 'فوترة شهرية أو سنوية' },
    ctaLabel: { en: 'Start Free Trial', ar: 'ابدأ التجربة المجانية' },
    ctaAction: 'trial',
  },
  {
    code: 'business',
    name: { en: 'Business', ar: 'باقة الأعمال' },
    audience: { en: 'Medium & growing businesses', ar: 'للشركات المتوسطة والنامية' },
    summary: {
      en: 'Cross-department coordination across advanced finance, HR, projects, maintenance, portals, and multiple branches.',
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
    support: { en: 'Priority onboarding assistance & business-hours support', ar: 'دعم تهيئة ذو أولوية ودعم خلال ساعات العمل' },
    billingPeriods: { en: 'Monthly or annual contract', ar: 'فوترة شهرية أو سنوية' },
    ctaLabel: { en: 'Start Free Trial', ar: 'ابدأ التجربة المجانية' },
    ctaAction: 'trial',
  },
  {
    code: 'enterprise',
    name: { en: 'Enterprise', ar: 'باقة المؤسسات' },
    audience: { en: 'Large & multi-entity organisations', ar: 'للمؤسسات والمجموعات متعددة الكيانات' },
    summary: {
      en: 'Multi-entity group consolidation, SSO, advanced permissions, specialist operations, and contracted deployment options.',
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
    addons: { en: 'Includes M15 Group Consolidation, Payroll (M06*), Manufacturing (M09); POS (M08) & Quality (M11) available', ar: 'تشمل توحيد المجموعة (M15) والرواتب (M06*) والتصنيع (M09) مع إمكانية إضافة نقاط البيع والجودة' },
    support: { en: 'Dedicated implementation scoping & contracted support terms', ar: 'تخطيط تنفيذ مخصص وشروط دعم تعاقدية' },
    billingPeriods: { en: 'Annual or contracted enterprise agreement', ar: 'عقد سنوي أو اتفاقية مؤسسات مخصصة' },
    ctaLabel: { en: 'Request Enterprise Quote', ar: 'اطلب عرض سعر للمؤسسات' },
    ctaAction: 'demo',
  },
];

export const CONNECTED_WORKFLOWS: HomepageWorkflow[] = [
  {
    id: 'quote-to-cash',
    title: { en: 'Quote to Cash', ar: 'من عرض السعر إلى التحصيل' },
    summary: {
      en: 'Eliminate re-keying between sales teams, warehouse dispatch, and accounting receivables.',
      ar: 'إلغاء إعادة إدخال البيانات بين فرق المبيعات والمستودعات والمحاسبة.',
    },
    steps: [
      { en: 'Quotation', ar: 'عرض السعر' },
      { en: 'Sales Order', ar: 'أمر البيع' },
      { en: 'Delivery', ar: 'التسليم' },
      { en: 'Invoice', ar: 'الفاتورة' },
      { en: 'Receipt', ar: 'سند القبض' },
    ],
    modules: ['M02', 'M04', 'M01', 'M13'],
    outcome: {
      en: 'Stock is reserved atomically on order confirmation, delivery updates inventory valuation, and the invoice posts a balanced receivable automatically.',
      ar: 'يُحجز المخزون تلقائياً عند اعتماد الطلب، ويُحدّث التسليم قيمة المخزون، وتُرحَّل الفاتورة بقيد متوازن في الذمم المدينة.',
    },
  },
  {
    id: 'procure-to-pay',
    title: { en: 'Procure to Pay', ar: 'من طلب الشراء إلى السداد' },
    summary: {
      en: 'Protect company spend with structured approvals and automated 3-way matching before payment.',
      ar: 'حماية مصروفات الشركة عبر الموافقات المنظمة والمطابقة الثلاثية الآلية قبل السداد.',
    },
    steps: [
      { en: 'Requisition', ar: 'طلب الشراء' },
      { en: 'Purchase Order', ar: 'أمر الشراء' },
      { en: 'Goods Receipt', ar: 'استلام البضاعة' },
      { en: '3-Way Match Bill', ar: 'مطابقة فاتورة المورد' },
      { en: 'Approved Payment', ar: 'سداد معتمد' },
    ],
    modules: ['M03', 'M04', 'M01', 'M13'],
    outcome: {
      en: 'Price or quantity variances outside configured tolerances automatically place supplier bills on hold until authorised resolution.',
      ar: 'أي فروقات في السعر أو الكمية خارج حد السماح تُوقف فاتورة المورد تلقائياً حتى معالجتها من صاحب الصلاحية.',
    },
  },
  {
    id: 'inventory-control',
    title: { en: 'Inventory Control', ar: 'ضبط المخزون والمستودعات' },
    summary: {
      en: 'Maintain accurate warehouse quantities and real-time weighted average cost across branches.',
      ar: 'الحفاظ على دقة كميات المستودعات وتكلفة المتوسط المرجح لحظياً عبر الفروع.',
    },
    steps: [
      { en: 'Receive Stock', ar: 'استلام مخزني' },
      { en: 'Quality Check', ar: 'فحص الجودة' },
      { en: 'Reserve / Pick', ar: 'الحجز والتجهيز' },
      { en: 'Transfer / Count', ar: 'التحويل والجرد' },
      { en: 'GL Valuation', ar: 'التقييم المحاسبي' },
    ],
    modules: ['M04', 'M11', 'M01'],
    outcome: {
      en: 'Append-only stock movements block negative inventory by default and keep warehouse sub-ledgers reconciled with the general ledger.',
      ar: 'حركات المخزون التراكمية تمنع الرصيد السالب افتراضياً وتحافظ على تطابق المستودعات مع الأستاذ العام.',
    },
  },
  {
    id: 'employee-to-payroll',
    title: { en: 'Employee to Payroll', ar: 'من ملف الموظف إلى الرواتب' },
    summary: {
      en: 'Connect HR contracts and leave approvals with validated payroll runs and separation of duties.',
      ar: 'ربط عقود الموارد البشرية وموافقات الإجازات بمسيرات الرواتب المعتمدة وفصل الصلاحيات.',
    },
    steps: [
      { en: 'Employee Contract', ar: 'عقد الموظف' },
      { en: 'Leave & Attendance', ar: 'الإجازات والحضور' },
      { en: 'Draft Payroll', ar: 'مسودة الرواتب' },
      { en: 'Separate Approval', ar: 'اعتماد مستقل' },
      { en: 'Payslips & GL Post', ar: 'قسائم الراتب والترحيل' },
    ],
    modules: ['M05', 'M06', 'M01', 'M12'],
    outcome: {
      en: 'Requires a validated country configuration for statutory deductions; preparer cannot approve their own payroll run, and sensitive salary data stays masked for unauthorised roles.',
      ar: 'يتطلب حزمة دولة معتمدة للاستقطاعات النظامية؛ لا يمكن لمُعد المسير اعتماده، وتبقى بيانات الرواتب محجوبة عن غير المصرح لهم.',
    },
  },
  {
    id: 'project-to-invoice',
    title: { en: 'Project to Invoice', ar: 'من المشروع إلى الفاتورة' },
    summary: {
      en: 'Track service delivery budgets, approved hours, and milestone invoices without double billing.',
      ar: 'متابعة ميزانيات المشاريع وساعات العمل المعتمدة وفوترة المراحل دون تكرار.',
    },
    steps: [
      { en: 'Budget & Tasks', ar: 'الميزانية والمهام' },
      { en: 'Time & Expenses', ar: 'الوقت والمصروفات' },
      { en: 'Manager Approval', ar: 'اعتماد المدير' },
      { en: 'Billable Invoice', ar: 'فاتورة العميل' },
      { en: 'Profitability View', ar: 'تحليل الربحية' },
    ],
    modules: ['M07', 'M05', 'M01', 'M14'],
    outcome: {
      en: 'Each approved time entry can only be billed once, linking project revenue and cost directly to entity financial statements.',
      ar: 'كل سجل وقت معتمد يُفوتر مرة واحدة فقط، مع ربط إيرادات وتكاليف المشروع مباشرة بالقوائم المالية للكيان.',
    },
  },
];

export const INTEGRATIONS_REGISTRY: IntegrationItem[] = [
  {
    id: 'pay-webhook',
    group: 'payments',
    name: { en: 'Verified Payment Webhooks & Sandbox Adapter', ar: 'بوابة إشعارات الدفع الموثقة (Webhooks)' },
    status: 'available',
    description: {
      en: 'Cryptographically signed raw-body webhook intake with deduplication, settlement reconciliation, and dual-approval refunds.',
      ar: 'استقبال إشعارات دفع موقّعة تشفيرياً مع منع التكرار وتسوية المدفوعات والموافقة المزدوجة للاسترداد.',
    },
  },
  {
    id: 'pay-psp',
    group: 'payments',
    name: { en: 'Regional & International Card / Transfer PSPs', ar: 'بوابات الدفع الإلكتروني والتحويلات الإقليمية' },
    status: 'requires_config',
    description: {
      en: 'Connect approved payment gateway credentials per deployment; manual bank transfers with evidence and approval are built in.',
      ar: 'ربط بيانات بوابات الدفع المعتمدة حسب النشر، مع دعم مدمج للتحويلات البنكية الموثقة بالمستندات.',
    },
  },
  {
    id: 'bank-rec',
    group: 'banks',
    name: { en: 'Bank Statement Reconciliation & Payroll Exports', ar: 'تسوية كشوف البنوك وملفات تحويل الرواتب' },
    status: 'available',
    description: {
      en: 'Reconcile bank statements against posted cash journals and generate structured payroll payment files.',
      ar: 'مطابقة كشوف البنوك مع قيود النقد المرحّلة وتوليد ملفات صرف الرواتب المنظمة.',
    },
  },
  {
    id: 'bank-open',
    group: 'banks',
    name: { en: 'Direct Open-Banking Feeds', ar: 'الربط المصرفي المباشر (Open Banking)' },
    status: 'planned',
    description: {
      en: 'Automated bank feed synchronisation planned for supported regional banking networks.',
      ar: 'مزامنة آلية لكشوف الحسابات البنكية مخطط لها للشبكات المصرفية المدعومة.',
    },
  },
  {
    id: 'comm-portals',
    group: 'commerce',
    name: { en: 'B2B Customer & Supplier Self-Service Portals', ar: 'بوابات الخدمة الذاتية للعملاء والموردين' },
    status: 'available',
    description: {
      en: 'Native portal access for order tracking, RFQs, invoices, and claims with strict party-level data isolation.',
      ar: 'بوابات مدمجة لمتابعة الطلبات وعروض الأسعار والفواتير والمطالبات مع عزل كامل لبيانات كل طرف.',
    },
  },
  {
    id: 'comm-storefront',
    group: 'commerce',
    name: { en: 'External E-Commerce Storefront Connectors', ar: 'ربط المتاجر الإلكترونية الخارجية' },
    status: 'planned',
    description: {
      en: 'Scheduled synchronisation of catalogues, stock balances, and web orders with external e-commerce platforms.',
      ar: 'مزامنة مجدولة للكتالوجات وأرصدة المخزون وطلبات المتاجر الإلكترونية الخارجية.',
    },
  },
  {
    id: 'msg-email',
    group: 'messaging',
    name: { en: 'Transactional Email & Approval Notifications', ar: 'إشعارات البريد الإلكتروني ومسارات الموافقة' },
    status: 'requires_config',
    description: {
      en: 'Configure SMTP or transactional email provider credentials for invitations, billing reminders, and workflow alerts.',
      ar: 'إعداد مزود البريد الإلكتروني لإرسال الدعوات وتنبيهات الفوترة وإشعارات الموافقات.',
    },
  },
  {
    id: 'msg-whatsapp',
    group: 'messaging',
    name: { en: 'SMS & WhatsApp Business Notifications', ar: 'إشعارات الرسائل النصية وواتساب للأعمال' },
    status: 'planned',
    description: {
      en: 'Optional customer delivery updates and approval alerts via configured messaging gateways.',
      ar: 'تحديثات التسليم وتنبيهات الموافقات عبر بوابات الرسائل المعتمدة.',
    },
  },
  {
    id: 'stat-country',
    group: 'payroll_statutory',
    name: { en: 'Country Payroll, Tax & E-Invoicing Packs', ar: 'حزم الرواتب والضرائب والفوترة الإلكترونية حسب الدولة' },
    status: 'requires_config',
    description: {
      en: 'Statutory tax rules, payroll deductions, and electronic invoicing depend on validated country-specific configuration packs.',
      ar: 'تعتمد قواعد الضرائب واستقطاعات الرواتب والفوترة الإلكترونية على تفعيل حزمة دولة معتمدة ومختبرة.',
    },
  },
  {
    id: 'api-rest',
    group: 'apis',
    name: { en: 'Versioned REST API & Enterprise SSO (OIDC / SAML)', ar: 'واجهات REST الموثقة والدخول الموحد (OIDC / SAML)' },
    status: 'available',
    description: {
      en: 'Policy-enforced `/v1` REST endpoints with idempotency keys, OpenAPI specifications, and enterprise SSO configuration.',
      ar: 'واجهات برمجية محكومة بالصلاحيات مع مفاتيح منع التكرار ومواصفات OpenAPI وإعدادات الدخول الموحد.',
    },
  },
];

export const HOMEPAGE_FAQS: FaqItem[] = [
  {
    id: 'what-is',
    question: { en: 'What is ERP+?', ar: 'ما هو ERP+؟' },
    answer: {
      en: 'ERP+ is a multitenant, modular ERP SaaS platform that connects finance, sales, procurement, inventory, HR, projects, operations, portals, and enterprise consolidation in one bilingual system.',
      ar: 'ERP+ هو منصة تخطيط موارد مؤسسات سحابية معيارية متعددة المستأجرين تربط المالية والمبيعات والمشتريات والمخزون والموارد البشرية والمشاريع والعمليات والبوابات والتوحيد المالي في نظام واحد ثنائي اللغة.',
    },
  },
  {
    id: 'who-owns',
    question: { en: 'Who owns ERP+?', ar: 'من يملك ERP+؟' },
    answer: {
      en: 'ERP+ is a product owned by Value Plus. Visit www.valueplus-sd.com to learn more about the company.',
      ar: 'ERP+ منتج مملوك لشركة Value Plus. لمزيد من المعلومات عن الشركة، تفضل بزيارة www.valueplus-sd.com.',
    },
    hasCorporateLink: true,
  },
  {
    id: 'business-sizes',
    question: { en: 'Which business sizes can use it?', ar: 'ما أحجام الشركات التي يمكنها استخدامه؟' },
    answer: {
      en: 'ERP+ serves small businesses (Starter), growing mid-sized companies (Business), and large multi-entity groups (Enterprise) with clear seat, entity, branch, and storage capacities.',
      ar: 'يخدم ERP+ الشركات الصغيرة (الباقة الأساسية)، والشركات المتوسطة والنامية (باقة الأعمال)، والمجموعات والمؤسسات الكبرى متعددة الكيانات (باقة المؤسسات) بسعات واضحة للمستخدمين والفروع والكيانات.',
    },
  },
  {
    id: 'selected-modules',
    question: { en: 'Can we subscribe to selected modules?', ar: 'هل يمكننا الاشتراك في وحدات محددة فقط؟' },
    answer: {
      en: 'Yes. Each package includes a defined core module set, and eligible specialist modules (such as Payroll, Retail & POS, Manufacturing, and Quality) can be added when their module dependencies are met.',
      ar: 'نعم. تتضمن كل باقة مجموعة وحدات أساسية، ويمكن إضافة الوحدات المتخصصة المؤهلة (مثل الرواتب ونقاط البيع والتصنيع والجودة) عند استيفاء اعتماداتها.',
    },
  },
  {
    id: 'add-later',
    question: { en: 'Can we add users or modules later?', ar: 'هل يمكننا إضافة مستخدمين أو وحدات لاحقاً؟' },
    answer: {
      en: 'Yes. You can upgrade packages, activate eligible modules, or request additional user and branch capacity as your organisation grows, with entitlement updates taking effect rapidly.',
      ar: 'نعم. يمكنك الترقية إلى باقة أعلى أو تفعيل وحدات إضافية أو زيادة سعة المستخدمين والفروع مع نمو أعمالك.',
    },
  },
  {
    id: 'downgrade',
    question: { en: 'What happens when we downgrade?', ar: 'ماذا يحدث عند خفض الباقة؟' },
    answer: {
      en: 'Before any downgrade is applied, ERP+ previews removed features, module dependencies, and quota impacts. If current active users, entities, or branches exceed the lower package limit, the downgrade requires remediation first—no users or records are silently deleted.',
      ar: 'قبل تنفيذ أي خفض للباقة، يعرض ERP+ معاينة للوحدات المتأثرة والاعتمادات وحدود السعة. وإذا تجاوز الاستخدام الحالي حدود الباقة الأقل، يُطلب تعديل السعة أولاً ولا يتم حذف أي مستخدمين أو سجلات تلقائياً.',
    },
  },
  {
    id: 'disable-module',
    question: { en: 'Does disabling a module delete our records?', ar: 'هل يؤدي تعطيل وحدة إلى حذف سجلاتنا؟' },
    answer: {
      en: 'No. Historical financial and operational records are preserved according to our subscription and data-retention policy. Disabling a module removes new write access while keeping authorised historical data intact.',
      ar: 'لا. تُحفظ السجلات المالية والتشغيلية التاريخية وفق سياسة الاشتراك والاحتفاظ بالبيانات؛ حيث يوقف تعطيل الوحدة العمليات الجديدة فقط دون حذف السجلات السابقة.',
    },
  },
  {
    id: 'multi-branch',
    question: { en: 'Can we manage multiple branches or companies?', ar: 'هل يمكننا إدارة عدة فروع أو شركات؟' },
    answer: {
      en: 'Yes. Starter supports 1 legal entity and 1 branch; Business supports up to 3 legal entities and 5 branches; Enterprise supports up to 10 legal entities, 30 branches, and Group Consolidation (M15).',
      ar: 'نعم. تدعم الباقة الأساسية كياناً واحداً وفرعاً واحداً، وتدعم باقة الأعمال حتى 3 كيانات و5 فروع، بينما تدعم باقة المؤسسات حتى 10 كيانات و30 فرعاً مع التوحيد المالي للمجموعة (M15).',
    },
  },
  {
    id: 'arabic-english',
    question: { en: 'Does ERP+ support Arabic and English?', ar: 'هل يدعم ERP+ اللغتين العربية والإنجليزية؟' },
    answer: {
      en: 'Yes. ERP+ is designed natively for English (LTR) and Modern Standard Arabic (RTL) with mirrored layouts, bilingual labels, and instant language switching.',
      ar: 'نعم. صُمم ERP+ أصلاً لدعم العربية الفصحى الحديثة (من اليمين إلى اليسار RTL) والإنجليزية (من اليسار إلى اليمين LTR) مع تبديل فوري للغة.',
    },
  },
  {
    id: 'countries-currencies',
    question: { en: 'Which countries and currencies are supported?', ar: 'ما الدول والعملات المدعومة؟' },
    answer: {
      en: 'ERP+ supports multi-currency functional accounting, FX snapshots, and configurable entity settings. Specific country statutory packs (payroll, tax, and e-invoicing) are enabled only for validated country configurations.',
      ar: 'يدعم ERP+ المحاسبة متعددة العملات ولقطات أسعار الصرف وإعدادات الكيانات المرنة. أما حزم الامتثال النظامي (الرواتب والضرائب والفوترة الإلكترونية) فتُفعّل فقط للدول ذات الحزم المعتمدة والمختبرة.',
    },
  },
  {
    id: 'data-import',
    question: { en: 'Can existing business data be imported?', ar: 'هل يمكن استيراد بيانات أعمالنا الحالية؟' },
    answer: {
      en: 'Yes. ERP+ includes structured import batches for master data and opening balances with dry-run validation, duplicate detection, and balance reconciliation before commit.',
      ar: 'نعم. يتضمن ERP+ دفعات استيراد منظمة للبيانات الأساسية والأرصدة الافتتاحية مع فحص تجريبي واكتشاف التكرار ومطابقة التوازن قبل التثبيت.',
    },
  },
  {
    id: 'payroll-tax',
    question: { en: 'Are payroll and tax features available in every country?', ar: 'هل تتوفر مزايا الرواتب والضرائب في كل دولة؟' },
    answer: {
      en: 'No. Payroll statutory calculations, local tax codes, and electronic invoicing depend on supported and validated country configurations. ERP+ does not claim automatic statutory compliance for unvalidated jurisdictions.',
      ar: 'لا. تعتمد احتسابات الرواتب النظامية وقواعد الضرائب والفوترة الإلكترونية على توفر حزمة دولة مدعومة ومختبرة، ولا يدّعي النظام امتثالاً نظامياً تلقائياً لأي دولة غير مفعّلة.',
    },
  },
  {
    id: 'portals-access',
    question: { en: 'How do customers and suppliers access their portals?', ar: 'كيف يصل العملاء والموردون إلى بواباتهم؟' },
    answer: {
      en: 'Organisations on Business or Enterprise packages can invite verified customer and supplier contacts as dedicated portal seats. Each portal user sees only records linked to their own account—never internal ERP screens or notes.',
      ar: 'يمكن للشركات في باقة الأعمال أو المؤسسات دعوة جهات اتصال العملاء والموردين بمقاعد بوابة مخصصة، حيث يرى كل مستخدم سجلات حسابه فقط دون أي وصول للواجهات أو الملاحظات الداخلية.',
    },
  },
  {
    id: 'implementation-support',
    question: { en: 'What implementation and support services are available?', ar: 'ما خدمات التنفيذ والدعم المتوفرة؟' },
    answer: {
      en: 'Small and mid-sized teams receive guided onboarding and ticket support aligned with their package. Complex data migrations, custom integrations, and enterprise rollouts are scoped separately with the Value Plus implementation team.',
      ar: 'تحصل الشركات الصغيرة والمتوسطة على تهيئة موجهة ودعم عبر التذاكر وفق الباقة. أما عمليات الترحيل المعقدة والتكاملات الخاصة ومشاريع المؤسسات فيتم تخطيطها بشكل مستقل مع فريق التنفيذ في Value Plus.',
    },
  },
  {
    id: 'contact-value-plus',
    question: { en: 'How can we contact Value Plus?', ar: 'كيف يمكننا التواصل مع شركة Value Plus؟' },
    answer: {
      en: 'You can submit a demo or contact enquiry directly on this page, or visit the Value Plus corporate website at www.valueplus-sd.com.',
      ar: 'يمكنك إرسال طلب عرض توضيحي أو استفسار مباشرة من هذه الصفحة، أو زيارة الموقع الرسمي لشركة Value Plus عبر www.valueplus-sd.com.',
    },
    hasCorporateLink: true,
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
      ownershipBadge: 'A product by Value Plus',
      headline: 'One connected platform for your entire business.',
      supporting:
        'Manage finance, sales, inventory, procurement, people and operations with ERP+. Start with the modules you need and expand as your business grows.',
      primaryCta: 'Start Free Trial',
      secondaryCta: 'Book a Demo',
      benefit1: 'Connected end-to-end workflows',
      benefit2: 'Modular subscriptions & clear quotas',
      benefit3: 'Native Arabic (RTL) & English (LTR)',
      previewNote: 'Illustrative preview · Fictional company data (Al-Noor Trading Co.)',
    },
    preview: {
      eyebrow: 'Interactive Product Preview',
      title: 'Explore how departments stay connected in one live workspace',
      subtitle:
        'Switch between operational roles below to inspect sample KPIs, charts, transactions, and approval tasks. All figures are fictional demonstration data isolated from customer records.',
      tabs: {
        executive: 'Executive Overview',
        finance: 'Finance',
        sales: 'Sales',
        inventory: 'Inventory',
        people: 'People & Operations',
      },
    },
    value: {
      eyebrow: 'Practical Business Value',
      title: 'Built for business owners and department managers',
      subtitle: 'Replace disconnected spreadsheets and repeated data entry with one governed operational backbone.',
      items: [
        { title: 'Shared business records', desc: 'Connect finance, sales, purchasing, warehouse, and HR on a single source of truth.' },
        { title: 'Role-based dashboards', desc: 'Monitor cash, orders, stock, and approvals tailored to each manager’s responsibilities.' },
        { title: 'Approvals & access control', desc: 'Enforce separation of duties, posting locks, and field masking for sensitive information.' },
        { title: 'Branches & legal entities', desc: 'Manage single or multiple branches and companies within your subscribed package limits.' },
        { title: 'Modular expansion', desc: 'Start with core modules and activate specialist capabilities or extra seats as you grow.' },
        { title: 'Scoped self-service portals', desc: 'Give customers, suppliers, and employees controlled access without exposing internal ERP screens.' },
        { title: 'Less manual re-entry', desc: 'Orders, receipts, invoices, and journals flow automatically from one step to the next.' },
      ],
    },
    modules: {
      eyebrow: 'Comprehensive Module Catalogue',
      title: 'Start with the essentials, expand with specialist modules',
      subtitle:
        'Every module integrates with the shared ERP+ ledger, approval engine, and permission model.',
      countryNotice:
        'Note: Payroll statutory rules, local tax configurations, and electronic invoicing depend on validated country configurations.',
      exploreBtn: 'Explore Module',
      badgeAvailable: 'Available',
      badgeCountry: 'Requires Country Config',
      badgeEnterprise: 'Enterprise',
    },
    solutions: {
      eyebrow: 'Solutions by Business Size',
      title: 'Structured pathways that fit your stage of growth',
      subtitle: 'Each pathway maps to proven modules, defined seat capacities, and a clear onboarding approach.',
      items: [
        {
          id: 'small',
          planCode: 'starter' as const,
          title: 'Small Businesses',
          subtitle: 'Guided onboarding & daily control',
          desc: 'Get core accounting, sales invoicing, purchasing, and stock control running quickly with one legal entity and branch.',
          highlights: ['Core Finance (M01), Sales (M02), Procurement (M03), Inventory (M04)', 'Up to 5 internal users, 1 entity, 1 branch, 10 GB storage', 'Guided templates to import customers, items, and opening balances'],
          cta: 'Start Starter Trial',
          action: 'trial' as const,
        },
        {
          id: 'medium',
          planCode: 'business' as const,
          title: 'Medium Businesses',
          subtitle: 'Department coordination & multi-branch control',
          desc: 'Coordinate finance, HR, projects, maintenance, and customer/supplier portals across up to 5 branches and 3 legal entities.',
          highlights: ['Adds HR (M05), Projects (M07), Maintenance (M10), Portals (M12)', 'Up to 25 internal users, 3 entities, 5 branches, 100 GB storage', 'Eligible for Payroll*, POS, Manufacturing, and Quality add-ons'],
          cta: 'Start Business Trial',
          action: 'trial' as const,
        },
        {
          id: 'enterprise',
          planCode: 'enterprise' as const,
          title: 'Large Enterprises',
          subtitle: 'Multi-entity governance & group consolidation',
          desc: 'Unify multiple legal entities with FX consolidation, intercompany eliminations, SSO, and contracted implementation support.',
          highlights: ['Includes Group Consolidation & SSO (M15), Manufacturing (M09), Payroll*', 'Up to 100 internal users, 10 entities, 30 branches, 500 GB storage', 'Dedicated migration planning & contracted deployment options'],
          cta: 'Discuss Enterprise Requirements',
          action: 'demo' as const,
        },
      ],
    },
    workflows: {
      eyebrow: 'Connected Business Workflows',
      title: 'See how daily operations flow across departments',
      subtitle: 'Select a core workflow to inspect its steps, participating modules, and business control outcome.',
      modulesLabel: 'Participating modules',
      outcomeLabel: 'Business outcome',
    },
    pricing: {
      eyebrow: 'Packages & Pricing',
      title: 'Transparent package structure designed for modular growth',
      subtitle:
        'Compare included modules, seat quotas, entities, branches, and storage across Starter, Business, and Enterprise.',
      monthly: 'Monthly billing',
      annual: 'Annual billing',
      contactSales: 'Contact Sales',
      pricingPolicyNote:
        'Commercial pricing is confirmed by Value Plus sales according to billing currency, region, and applicable tax treatment. Default trial period is 14 days with a 7-day post-due grace policy.',
      usersLabel: 'Internal users',
      essLabel: 'Employee self-service seats',
      portalLabel: 'External portal seats',
      entitiesLabel: 'Legal entities',
      branchesLabel: 'Branches',
      storageLabel: 'Storage allowance',
      trialLabel: 'Default trial',
      daysUnit: 'days',
      modulesLabel: 'Included modules',
      addonsLabel: 'Add-ons & upgrades',
      supportLabel: 'Support',
    },
    subscriptions: {
      eyebrow: 'Modular Subscriptions & Account Control',
      title: 'Stay in control of your modules, users, and records',
      subtitle:
        'Your organisation controls its subscription lifecycle with clear policies and zero surprise data loss.',
      points: [
        'Choose a package aligned with your current team size and branches.',
        'Activate eligible specialist modules as new departments come online.',
        'Add users, entities, or storage capacity without migrating platforms.',
        'Review subscription invoices, renewal dates, and payment status clearly.',
        'Preview feature and quota impacts before confirming any upgrade or downgrade.',
        'Preserve historical financial and operational records during package or module changes.',
      ],
      policyBox:
        'Module availability depends on your subscribed package, approved add-ons, and module dependencies. Historical records are retained under the ERP+ subscription policy and are never silently deleted when a module is disabled.',
    },
    portals: {
      eyebrow: 'Self-Service Portals',
      title: 'Controlled access for customers, suppliers, and employees',
      subtitle:
        'Every portal user sees strictly the records permitted by their role and linked account—never internal company notes or other parties’ data.',
      cards: [
        {
          id: 'customer',
          title: 'Customer Portal',
          badge: 'M12 · Scoped to customer account',
          items: [
            'Orders and live delivery progress',
            'Invoices and payment receipt history',
            'Claims and controlled return requests',
            'Approved refund status tracking',
            'Relevant commercial offers where enabled',
          ],
          sampleHeader: 'SO-2026-0418 · Delivered (2/2)',
          sampleDetail: 'Invoice INV-4412 · Balance: 0.00 · Claim #CLM-19 Resolved',
        },
        {
          id: 'supplier',
          title: 'Supplier Portal',
          badge: 'M12 · Verified supplier contact',
          items: [
            'Authorised RFQs and quotation submissions',
            'Issued purchase orders and delivery schedules',
            'Submitted supplier invoices and match status',
            'Payment status and settlement history',
          ],
          sampleHeader: 'PO-2026-0194 · Approved',
          sampleDetail: 'Bill SUP-882 · 3-Way Match Verified · Scheduled for Payment',
        },
        {
          id: 'employee',
          title: 'Employee Self-Service',
          badge: 'M05 / M06 · Dedicated ESS seat',
          items: [
            'Leave requests and approval status',
            'Attendance records and shift overview',
            'Expense claims and manager routing',
            'Profile change requests',
            'Payslips (when Payroll & country pack are active)',
          ],
          sampleHeader: 'Annual Leave · 5 Days Approved',
          sampleDetail: 'Latest Payslip Available · Profile Verified',
        },
      ],
    },
    security: {
      eyebrow: 'Security & Business Controls',
      title: 'Engineered for data separation and auditable governance',
      subtitle:
        'We publish only controls that are implemented and verified in the ERP+ platform—without unsubstantiated compliance claims.',
      items: [
        { title: 'Tenant Data Separation', desc: 'PostgreSQL Row-Level Security (FORCE RLS) under a non-owner runtime role isolates every tenant at the database layer.' },
        { title: 'Role-Based Permissions', desc: 'Central policy checks validate active membership, subscription status, module entitlement, role permission, and quotas on every request.' },
        { title: 'Approval Workflows', desc: 'Separation of duties prevents self-approval on sensitive actions such as payroll runs, leave approvals, and refunds.' },
        { title: 'Immutable Audit History', desc: 'Posted financial journals, stock movements, and control-plane actions are recorded with tamper-resistant database triggers.' },
        { title: 'Authentication Controls', desc: 'Per-user salted password hashing, hardened JWT verification, session revocation, and Enterprise OIDC/SAML SSO support.' },
        { title: 'Sensitive Field Masking', desc: 'Server-side serializers strip or mask salary, IBAN, and national ID fields for unauthorised roles.' },
        { title: 'Backup & Recovery Drills', desc: 'Documented backup and isolated restore verification procedures validate data parity and intact RLS policies.' },
      ],
    },
    integrations: {
      eyebrow: 'Integrations & Extensibility',
      title: 'Connected to your business ecosystem with honest readiness status',
      subtitle: 'Every integration clearly indicates whether it is available today, requires deployment configuration, or is planned.',
      enquireBtn: 'Enquire About Integration',
      groups: {
        payments: 'Payments',
        banks: 'Banks',
        commerce: 'Commerce',
        messaging: 'Messaging',
        payroll_statutory: 'Payroll & Statutory Services',
        apis: 'Business APIs',
      },
      statusLabels: {
        available: 'Available',
        requires_config: 'Requires Configuration',
        planned: 'Planned',
      },
    },
    onboarding: {
      eyebrow: 'Onboarding & Implementation',
      title: 'A structured path from evaluation to daily operations',
      subtitle: 'Complex data migrations, custom integrations, and enterprise rollouts are scoped separately with Value Plus.',
      steps: [
        { num: '01', title: 'Choose a package or consultation', desc: 'Start a 14-day trial or review scope and modules with a Value Plus consultant.' },
        { num: '02', title: 'Configure organisation & modules', desc: 'Set up legal entities, branches, fiscal periods, currencies, and approval rules.' },
        { num: '03', title: 'Import validated business data', desc: 'Load customers, suppliers, items, and opening balances with dry-run reconciliation.' },
        { num: '04', title: 'Assign roles & train users', desc: 'Invite internal staff and portal contacts with least-privilege role permissions.' },
        { num: '05', title: 'Launch with agreed support', desc: 'Go live with structured ticketing, operational monitoring, and phased expansion.' },
      ],
      cta: 'Discuss Your Requirements',
    },
    credibility: {
      eyebrow: 'Product Architecture & Walkthrough',
      title: 'Designed for operational clarity, verified end to end',
      subtitle:
        'Instead of fictional testimonials or unverified claims, inspect the real operational guarantees built into ERP+.',
      cards: [
        {
          title: 'Reconciled Accounting Core',
          desc: 'Every sales order, warehouse move, supplier bill, project invoice, and payroll run ties back to balanced, immutable general ledger journals.',
        },
        {
          title: 'True Bilingual Experience',
          desc: 'Built from day one for Modern Standard Arabic (RTL) and English (LTR) so regional and international teams work naturally in one workspace.',
        },
        {
          title: 'Backed by Value Plus',
          desc: 'Developed and maintained by Value Plus with transparent commercial policies, clear module readiness, and honest statutory boundaries.',
        },
      ],
      walkthroughCta: 'Explore Interactive Workspace',
    },
    faq: {
      eyebrow: 'Frequently Asked Questions',
      title: 'Clear answers on packages, data, and implementation',
    },
    finalCta: {
      headline: 'Bring your business together with ERP+.',
      supporting: 'Choose the modules your business needs today and build a connected foundation for tomorrow.',
      primary: 'Start Free Trial',
      secondary: 'Book a Demo',
    },
    footer: {
      description:
        'Modular multitenant ERP SaaS platform connecting finance, sales, procurement, inventory, HR, projects, portals, and enterprise consolidation.',
      ownership: 'ERP+ is a product owned by Value Plus.',
      colProduct: 'Product',
      colModules: 'Core Modules',
      colResources: 'Resources & Legal',
      colCompany: 'Value Plus',
      privacy: 'Privacy Policy',
      terms: 'Terms of Service',
      support: 'Support & Onboarding',
      contact: 'Contact Sales',
      workspace: 'Sign in to Workspace',
      copyright: 'Value Plus. All rights reserved.',
    },
    consent: {
      text: 'We use optional analytics only to understand CTA and product-explorer usage (never personal form values).',
      accept: 'Accept Analytics',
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
      startTrial: 'ابدأ التجربة المجانية',
      bookDemo: 'احجز عرضاً توضيحياً',
      langSwitch: 'English',
      openMenu: 'فتح قائمة التنقل',
      closeMenu: 'إغلاق قائمة التنقل',
    },
    hero: {
      ownershipBadge: 'منتج من تطوير شركة Value Plus',
      headline: 'منصة متكاملة لإدارة جميع أعمالك.',
      supporting:
        'أدر الشؤون المالية والمبيعات والمخزون والمشتريات والموارد البشرية والعمليات عبر ERP+. ابدأ بالوحدات التي تحتاجها، ووسّع قدرات المنصة مع نمو أعمالك.',
      primaryCta: 'ابدأ التجربة المجانية',
      secondaryCta: 'احجز عرضاً توضيحياً',
      benefit1: 'سير عمل مترابط بين الأقسام',
      benefit2: 'اشتراكات معيارية وحصص واضحة',
      benefit3: 'دعم أصيل للعربية (RTL) والإنجليزية (LTR)',
      previewNote: 'معاينة توضيحية · بيانات افتراضية لشركة النور للتجارة',
    },
    preview: {
      eyebrow: 'معاينة تفاعلية للمنتج',
      title: 'استكشف كيف تترابط الأقسام في مساحة عمل واحدة',
      subtitle:
        'تنقّل بين الأدوار التشغيلية أدناه لاستعراض مؤشرات الأداء والرسوم البيانية والمعاملات ومهام الموافقة. جميع الأرقام بيانات افتراضية معزولة تماماً عن بيانات العملاء.',
      tabs: {
        executive: 'نظرة تنفيذية',
        finance: 'المالية',
        sales: 'المبيعات',
        inventory: 'المخزون',
        people: 'الموارد البشرية والعمليات',
      },
    },
    value: {
      eyebrow: 'القيمة العملية للأعمال',
      title: 'مصمم لأصحاب الأعمال ومديري الأقسام',
      subtitle: 'استبدل الجداول المنفصلة وإعادة إدخال البيانات ببنية تشغيلية موحدة ومحكومة.',
      items: [
        { title: 'سجلات أعمال مشتركة', desc: 'اربط المالية والمبيعات والمشتريات والمستودعات والموارد البشرية في مصدر بيانات واحد.' },
        { title: 'لوحات قيادة حسب الدور', desc: 'تابع النقد والطلبات والمخزون والموافقات بما يناسب مسؤوليات كل مدير.' },
        { title: 'الموافقات وضبط الصلاحيات', desc: 'طبّق فصل المهام وإقفال الفترات وحجب البيانات الحساسة على مستوى الخادم.' },
        { title: 'إدارة الفروع والكيانات', desc: 'أدر فرعاً واحداً أو عدة فروع وشركات ضمن حدود باقتك المشترك بها.' },
        { title: 'توسع معياري مرن', desc: 'ابدأ بالوحدات الأساسية وفعّل الوحدات المتخصصة أو المقاعد الإضافية مع نموك.' },
        { title: 'بوابات خدمة ذاتية محكومة', desc: 'امنح العملاء والموردين والموظفين وصولاً مناسباً دون كشف الشاشات الداخلية.' },
        { title: 'تقليل الإدخال المتكرر', desc: 'تنتقل الطلبات والاستلام والفواتير والقيود المحاسبية تلقائياً بين المراحل.' },
      ],
    },
    modules: {
      eyebrow: 'دليل الوحدات الشامل',
      title: 'ابدأ بالأساسيات، وتوسّع بالوحدات المتخصصة',
      subtitle: 'تتكامل كل وحدة مع الأستاذ العام المشترك ومحرك الموافقات ونظام الصلاحيات في ERP+.',
      countryNotice:
        'ملاحظة: تعتمد قواعد الرواتب النظامية والضرائب المحلية والفوترة الإلكترونية على تفعيل حزم الدول المعتمدة.',
      exploreBtn: 'استكشف الوحدة',
      badgeAvailable: 'متوفرة',
      badgeCountry: 'تتطلب إعداد دولة',
      badgeEnterprise: 'باقة المؤسسات',
    },
    solutions: {
      eyebrow: 'حلول حسب حجم الأعمال',
      title: 'مسارات واضحة تناسب مرحلة نمو شركتك',
      subtitle: 'يربط كل مسار بين الوحدات المناسبة وسعات المقاعد وخطة التهيئة الملائمة.',
      items: [
        {
          id: 'small',
          planCode: 'starter' as const,
          title: 'الشركات الصغيرة',
          subtitle: 'تهيئة موجهة وضبط يومي سريع',
          desc: 'شغّل المحاسبة الأساسية والمبيعات والمشتريات وضبط المخزون بسرعة لكيان قانوني واحد وفرع واحد.',
          highlights: ['المالية (M01) والمبيعات (M02) والمشتريات (M03) والمخزون (M04)', 'حتى 5 مستخدمين داخليين، كيان واحد، فرع واحد، و10 جيجابايت تخزين', 'قوالب استيراد موجهة للعملاء والأصناف والأرصدة الافتتاحية'],
          cta: 'ابدأ تجربة الباقة الأساسية',
          action: 'trial' as const,
        },
        {
          id: 'medium',
          planCode: 'business' as const,
          title: 'الشركات المتوسطة',
          subtitle: 'تنسيق الأقسام وإدارة عدة فروع',
          desc: 'نسّق المالية والموارد البشرية والمشاريع والصيانة وبوابات العملاء والموردين عبر حتى 5 فروع و3 كيانات.',
          highlights: ['تضيف الموارد البشرية (M05) والمشاريع (M07) والصيانة (M10) والبوابات (M12)', 'حتى 25 مستخدماً داخلياً، 3 كيانات، 5 فروع، و100 جيجابايت تخزين', 'مؤهلة لإضافات الرواتب* ونقاط البيع والتصنيع والجودة'],
          cta: 'ابدأ تجربة باقة الأعمال',
          action: 'trial' as const,
        },
        {
          id: 'enterprise',
          planCode: 'enterprise' as const,
          title: 'المؤسسات الكبرى',
          subtitle: 'حوكمة متعددة الكيانات وتوحيد مالي للمجموعة',
          desc: 'وحّد عدة شركات قانونية بترجمة العملات واستبعادات المعاملات البينية والدخول الموحد وخيارات النشر التعاقدية.',
          highlights: ['تشمل توحيد المجموعة وSSO (M15) والتصنيع (M09) والرواتب*', 'حتى 100 مستخدم داخلي، 10 كيانات، 30 فرعاً، و500 جيجابايت تخزين', 'تخطيط ترحيل بيانات مخصص وخيارات نشر ودعم تعاقدية'],
          cta: 'ناقش متطلبات مؤسستك',
          action: 'demo' as const,
        },
      ],
    },
    workflows: {
      eyebrow: 'سير العمل المترابط',
      title: 'شاهد كيف تتدفق العمليات اليومية بين الأقسام',
      subtitle: 'اختر مسار عمل لاستعراض خطواته الرئيسية والوحدات المشاركة والأثر التشغيلي.',
      modulesLabel: 'الوحدات المشاركة',
      outcomeLabel: 'الأثر التشغيلي والمحاسبي',
    },
    pricing: {
      eyebrow: 'الباقات والأسعار',
      title: 'هيكل باقات واضح مصمم للنمو المعياري',
      subtitle: 'قارن الوحدات المشمولة وحصص المستخدمين والكيانات والفروع والتخزين بين الأساسية والأعمال والمؤسسات.',
      monthly: 'فوترة شهرية',
      annual: 'فوترة سنوية',
      contactSales: 'تواصل مع المبيعات',
      pricingPolicyNote:
        'تُؤكد الأسعار التجارية عبر فريق مبيعات Value Plus وفق عملة الفوترة والمنطقة والمعالجة الضريبية المطبقة. مدة التجربة الافتراضية 14 يوماً مع فترة سماح 7 أيام.',
      usersLabel: 'المستخدمون الداخليون',
      essLabel: 'مقاعد الخدمة الذاتية للموظفين',
      portalLabel: 'مقاعد البوابات الخارجية',
      entitiesLabel: 'الكيانات القانونية',
      branchesLabel: 'الفروع',
      storageLabel: 'سعة التخزين',
      trialLabel: 'التجربة الافتراضية',
      daysUnit: 'يوماً',
      modulesLabel: 'الوحدات المشمولة',
      addonsLabel: 'الإضافات والترقية',
      supportLabel: 'الدعم',
    },
    subscriptions: {
      eyebrow: 'الاشتراكات المعيارية والتحكم بالحساب',
      title: 'تحكم كامل بوحداتك ومستخدميك وسجلاتك',
      subtitle: 'تدير شركتك دورة اشتراكها بسياسات واضحة ودون فقدان مفاجئ للبيانات.',
      points: [
        'اختر الباقة المناسبة لحجم فريقك وفروعك الحالية.',
        'فعّل الوحدات المتخصصة المؤهلة عند توسع أقسامك.',
        'أضف مستخدمين أو كيانات أو سعة تخزين دون الانتقال لمنصة أخرى.',
        'راجع فواتير الاشتراك وتواريخ التجديد وحالة السداد بوضوح.',
        'عاين أثر الترقية أو الخفض على الوحدات والحصص قبل التأكيد.',
        'حافظ على السجلات المالية والتشغيلية التاريخية عند تغيير الباقة أو تعطيل وحدة.',
      ],
      policyBox:
        'يعتمد توفر الوحدات على الباقة المشترك بها والإضافات المعتمدة واعتمادات الوحدات. تُحفظ السجلات التاريخية وفق سياسة الاشتراك ولا تُحذف تلقائياً عند تعطيل أي وحدة.',
    },
    portals: {
      eyebrow: 'بوابات الخدمة الذاتية',
      title: 'وصول منضبط للعملاء والموردين والموظفين',
      subtitle: 'يرى كل مستخدم في البوابة السجلات المصرح بها لدوره وحسابه فقط دون كشف الملاحظات الداخلية.',
      cards: [
        {
          id: 'customer',
          title: 'بوابة العملاء',
          badge: 'M12 · معزولة بحساب العميل',
          items: [
            'متابعة الطلبات ومراحل التسليم',
            'الفواتير وسجل المدفوعات',
            'المطالبات وطلبات الإرجاع المضبوطة',
            'متابعة حالة الاسترداد المعتمد',
            'العروض التجارية ذات الصلة عند تفعيلها',
          ],
          sampleHeader: 'أمر بيع SO-2026-0418 · تم التسليم (2/2)',
          sampleDetail: 'فاتورة INV-4412 · الرصيد: 0.00 · المطالبة #CLM-19 مغلقة',
        },
        {
          id: 'supplier',
          title: 'بوابة الموردين',
          badge: 'M12 · جهة اتصال مورد موثقة',
          items: [
            'طلبات عروض الأسعار وتقديم التسعير',
            'أوامر الشراء الصادرة وجداول التوريد',
            'الفواتير المقدمة وحالة المطابقة',
            'حالة السداد وسجل التسويات',
          ],
          sampleHeader: 'أمر شراء PO-2026-0194 · معتمد',
          sampleDetail: 'فاتورة SUP-882 · مطابقة ثلاثية مكتملة · مجدولة للسداد',
        },
        {
          id: 'employee',
          title: 'بوابة الموظفين',
          badge: 'M05 / M06 · مقعد خدمة ذاتية مخصص',
          items: [
            'طلبات الإجازات وحالة الاعتماد',
            'سجلات الحضور والانصراف',
            'مطالبات المصروفات ومسار الموافقة',
            'طلبات تحديث الملف الشخصي',
            'قسائم الراتب (عند تفعيل الرواتب وحزمة الدولة)',
          ],
          sampleHeader: 'إجازة سنوية · 5 أيام معتمدة',
          sampleDetail: 'أحدث قسيمة راتب متاحة · الملف الشخصي محدث',
        },
      ],
    },
    security: {
      eyebrow: 'الأمان وضوابط الأعمال',
      title: 'مصمم لعزل البيانات والحوكمة القابلة للتدقيق',
      subtitle: 'ننشر فقط الضوابط المنفّذة والمتحقق منها فعلياً في منصة ERP+ دون ادعاءات غير موثقة.',
      items: [
        { title: 'عزل بيانات المستأجرين', desc: 'سياسات أمان على مستوى الصفوف في PostgreSQL (FORCE RLS) تحت دور تشغيلي غير مالك تعزل كل شركة.' },
        { title: 'صلاحيات مبنية على الأدوار', desc: 'يتحقق محرك السياسات في كل طلب من العضوية وحالة الاشتراك واستحقاق الوحدة والصلاحية والحصص.' },
        { title: 'مسارات الموافقة وفصل المهام', desc: 'منع الموافقة الذاتية على العمليات الحساسة مثل مسيرات الرواتب والإجازات والمرتجعات النقدية.' },
        { title: 'سجل تدقيق غير قابل للتغيير', desc: 'تُحفظ القيود المرحّلة وحركات المخزون وأحداث التحكم عبر مشغلات قاعدة بيانات تمنع التعديل.' },
        { title: 'ضوابط المصادقة والدخول الموحد', desc: 'تشفير كلمات المرور بملح فريد، تحقق صارم من رموز JWT، إلغاء فوري للجلسات، ودعم SSO للمؤسسات.' },
        { title: 'حجب البيانات الحساسة', desc: 'حجب خادمي لقيم الرواتب وأرقام الحسابات والهويات عن الأدوار غير المخولة.' },
        { title: 'إجراءات النسخ الاحتياطي والاستعادة', desc: 'إجراءات موثقة للنسخ الاحتياطي وتجارب استعادة معزولة تتحقق من سلامة البيانات وعزل الصفوف.' },
      ],
    },
    integrations: {
      eyebrow: 'التكاملات والقابلية للتوسع',
      title: 'تكامل واضح مع منظومة أعمالك بشفافية كاملة في الجاهزية',
      subtitle: 'يوضح كل تكامل حالته الفعلية بدقة: متوفر الآن، يتطلب إعداداً عند النشر، أو مخطط له.',
      enquireBtn: 'استفسر عن التكامل',
      groups: {
        payments: 'المدفوعات',
        banks: 'البنوك',
        commerce: 'التجارة والبوابات',
        messaging: 'الرسائل والإشعارات',
        payroll_statutory: 'الرواتب والخدمات النظامية',
        apis: 'واجهات الأعمال البرمجية',
      },
      statusLabels: {
        available: 'متوفر',
        requires_config: 'يتطلب إعداداً',
        planned: 'مخطط له',
      },
    },
    onboarding: {
      eyebrow: 'التهيئة والتنفيذ',
      title: 'رحلة منظمة من التقييم إلى التشغيل اليومي',
      subtitle: 'يتم تخطيط عمليات ترحيل البيانات المعقدة والتكاملات الخاصة ومشاريع المؤسسات بشكل مستقل مع Value Plus.',
      steps: [
        { num: '01', title: 'اختيار الباقة أو حجز استشارة', desc: 'ابدأ تجربة 14 يوماً أو راجع النطاق والوحدات مع مستشار من Value Plus.' },
        { num: '02', title: 'إعداد المنظمة والوحدات', desc: 'تهيئة الكيانات القانونية والفروع والفترات المالية والعملات وقواعد الموافقة.' },
        { num: '03', title: 'استيراد بيانات الأعمال المتحققة', desc: 'رفع العملاء والموردين والأصناف والأرصدة الافتتاحية مع معاينة ومطابقة تجريبية.' },
        { num: '04', title: 'تعيين الأدوار وتدريب المستخدمين', desc: 'دعوة الموظفين وجهات الاتصال الخارجية بأدوار مضبوطة بأقل صلاحية لازمة.' },
        { num: '05', title: 'الإطلاق مع الدعم المتفق عليه', desc: 'بدء التشغيل الفعلي بدعم منظم ومراقبة تشغيلية وتوسع مرحلي.' },
      ],
      cta: 'ناقش متطلباتك معنا',
    },
    credibility: {
      eyebrow: 'معمارية المنتج وجولة القدرات',
      title: 'وضوح تشغيلي موثق من البداية إلى النهاية',
      subtitle: 'بدلاً من شهادات عملاء افتراضية أو ادعاءات غير موثقة، اطّلع على الضمانات التشغيلية الفعلية المبنية داخل ERP+.',
      cards: [
        {
          title: 'نواة محاسبية متطابقة',
          desc: 'يرتبط كل أمر بيع وحركة مخزون وفاتورة مورد وفاتورة مشروع ومسير رواتب بقيود يومية متوازنة وغير قابلة للتعديل.',
        },
        {
          title: 'تجربة عربية وإنجليزية أصيلة',
          desc: 'بُني منذ اليوم الأول لدعم العربية الفصحى الحديثة (RTL) والإنجليزية (LTR) لتعمل فرقك المحلية والدولية بسلاسة.',
        },
        {
          title: 'مدعوم من شركة Value Plus',
          desc: 'منتج تطوره وتدعمه Value Plus بسياسات تجارية شفافة وحالة جاهزية واضحة لكل وحدة وتكامل.',
        },
      ],
      walkthroughCta: 'استكشف مساحة العمل التفاعلية',
    },
    faq: {
      eyebrow: 'الأسئلة الشائعة',
      title: 'إجابات واضحة حول الباقات والبيانات والتنفيذ',
    },
    finalCta: {
      headline: 'اجمع أعمالك في منصة واحدة مع ERP+.',
      supporting: 'اختر الوحدات التي تحتاجها اليوم، وابنِ أساساً مترابطاً لنمو الغد.',
      primary: 'ابدأ التجربة المجانية',
      secondary: 'احجز عرضاً توضيحياً',
    },
    footer: {
      description:
        'منصة ERP سحابية معيارية متعددة المستأجرين تربط المالية والمبيعات والمشتريات والمخزون والموارد البشرية والمشاريع والبوابات وتوحيد المجموعات.',
      ownership: 'ERP+ منتج مملوك لشركة Value Plus.',
      colProduct: 'المنتج',
      colModules: 'الوحدات الأساسية',
      colResources: 'الموارد والسياسات',
      colCompany: 'شركة Value Plus',
      privacy: 'سياسة الخصوصية',
      terms: 'شروط الخدمة',
      support: 'الدعم والتهيئة',
      contact: 'تواصل مع المبيعات',
      workspace: 'تسجيل الدخول إلى المنصة',
      copyright: 'Value Plus. جميع الحقوق محفوظة.',
    },
    consent: {
      text: 'نستخدم تحليلات اختيارية فقط لفهم التفاعل مع الأزرار والوحدات (دون إرسال أي بيانات شخصية من النماذج).',
      accept: 'قبول التحليلات',
      decline: 'رفض',
    },
  },
} as const;

export function pickText(text: BilingualText, locale: Locale): string {
  return locale === 'ar' ? text.ar : text.en;
}
