import * as crypto from 'crypto';
import { MODULE_CATALOGUE_DEFAULTS } from '@erp-plus/shared';
import { DatabaseService } from './database.service';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt' || !parts[1] || !parts[2]) return false;
  if (!/^[0-9a-f]{64}$/i.test(parts[2])) return false;
  const derived = crypto.scryptSync(password, parts[1], 32);
  const expected = Buffer.from(parts[2], 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export const SEED_IDS = {
  // Provider Users
  PROVIDER_SUPER_ADMIN: '10000000-0000-4000-8000-000000000001',
  PROVIDER_SUB_MGR: '10000000-0000-4000-8000-000000000002',
  PROVIDER_SUPPORT: '10000000-0000-4000-8000-000000000003',
  PROVIDER_AUDITOR: '10000000-0000-4000-8000-000000000004',
  PROVIDER_BILLING_OP: '10000000-0000-4000-8000-000000000005',
  PROVIDER_BILLING_APPROVER: '10000000-0000-4000-8000-000000000006',

  // Plans & Versions
  PLAN_STARTER: '20000000-0000-4000-8000-000000000001',
  PLAN_BUSINESS: '20000000-0000-4000-8000-000000000002',
  PLAN_ENTERPRISE: '20000000-0000-4000-8000-000000000003',
  PV_STARTER_V1: '21000000-0000-4000-8000-000000000001',
  PV_BUSINESS_V1: '21000000-0000-4000-8000-000000000002',
  PV_ENTERPRISE_V1: '21000000-0000-4000-8000-000000000003',

  // Tenant A (Starter)
  TENANT_A: '30000000-0000-4000-8000-000000000001',
  CONTRACT_A: '31000000-0000-4000-8000-000000000001',
  ENTITY_A1: '32000000-0000-4000-8000-000000000001',
  BRANCH_A1: '33000000-0000-4000-8000-000000000001',
  USER_A_OWNER: '34000000-0000-4000-8000-000000000001',
  USER_A_HR: '34000000-0000-4000-8000-000000000002',
  USER_A_SALES: '34000000-0000-4000-8000-000000000003',
  USER_A_PAYROLL: '34000000-0000-4000-8000-000000000004',
  USER_A_PORTAL: '34000000-0000-4000-8000-000000000005',
  EMP_A1: '35000000-0000-4000-8000-000000000001',
  EMP_A2: '35000000-0000-4000-8000-000000000002',
  WH_A1: '36000000-0000-4000-8000-000000000001',
  ITEM_A1: '37000000-0000-4000-8000-000000000001',
  CUST_A1: '38000000-0000-4000-8000-000000000001',
  SUPP_A1: '38000000-0000-4000-8000-000000000002',
  PERIOD_A_DEC: '39000000-0000-4000-8000-000000000001',

  // Tenant B (Enterprise)
  TENANT_B: '40000000-0000-4000-8000-000000000001',
  CONTRACT_B: '41000000-0000-4000-8000-000000000001',
  ENTITY_B1: '42000000-0000-4000-8000-000000000001',
  ENTITY_B2: '42000000-0000-4000-8000-000000000002',
  BRANCH_B1: '43000000-0000-4000-8000-000000000001',
  BRANCH_B2: '43000000-0000-4000-8000-000000000002',
  USER_B_OWNER: '44000000-0000-4000-8000-000000000001',
  USER_B_HR: '44000000-0000-4000-8000-000000000002',
  USER_B_PAYROLL: '44000000-0000-4000-8000-000000000003',
  EMP_B1: '45000000-0000-4000-8000-000000000001',
  EMP_B2: '45000000-0000-4000-8000-000000000002',
  USER_B_CUST1: '44000000-0000-4000-8000-000000000004',
  USER_B_SUPP1: '44000000-0000-4000-8000-000000000005',
  WH_B1: '46000000-0000-4000-8000-000000000001',
  ITEM_B1: '47000000-0000-4000-8000-000000000001',
  CUST_B1: '48000000-0000-4000-8000-000000000001',
  CUST_B2: '48000000-0000-4000-8000-000000000002',
  SUPP_B1: '48000000-0000-4000-8000-000000000003',
  PERIOD_B_DEC: '49000000-0000-4000-8000-000000000001',
  ITEM_B_RAW: '47000000-0000-4000-8000-000000000002',
  ITEM_B_FG: '47000000-0000-4000-8000-000000000003',
  PACK_B_VALIDATED: '49100000-0000-4000-8000-000000000001',
  PACK_B_UNVALIDATED: '49100000-0000-4000-8000-000000000002',
  PERIOD_B2_DEC: '49000000-0000-4000-8000-000000000002',
} as const;

export const DEFAULT_TENANT_ROLES: Array<{
  roleKey: string;
  nameEn: string;
  nameAr: string;
  permissions: string[];
}> = [
  {
    roleKey: 'tenant_owner',
    nameEn: 'Tenant Owner',
    nameAr: 'مالك الحساب',
    permissions: [
      'org.read', 'org.write', 'users.read', 'users.invite', 'users.deactivate',
      'roles.manage', 'subscription.read', 'employees.read', 'exports.create', 'audit.read',
      'finance.read', 'finance.post', 'finance.approve', 'sales.read', 'sales.write',
      'procurement.read', 'procurement.write', 'inventory.read', 'inventory.move',
      'hr.leave.write', 'hr.leave.approve', 'projects.read', 'projects.write', 'projects.bill',
      'maintenance.read', 'maintenance.write', 'claims.manage', 'support.manage',
      'payroll.read', 'payroll.prepare', 'payroll.approve',
      'mfg.write', 'quality.inspect', 'pos.operate',
      'group.consolidate', 'sso.manage', 'migration.run',
    ],
  },
  {
    roleKey: 'tenant_admin',
    nameEn: 'Tenant Administrator',
    nameAr: 'مدير النظام',
    permissions: [
      'org.read', 'org.write', 'users.read', 'users.invite', 'users.deactivate',
      'roles.manage', 'employees.read', 'exports.create', 'audit.read',
    ],
  },
  {
    roleKey: 'finance_manager',
    nameEn: 'Finance Manager',
    nameAr: 'مدير المالية',
    permissions: ['org.read', 'finance.read', 'finance.post', 'finance.approve', 'finance.bank.read_full', 'exports.create'],
  },
  {
    roleKey: 'accountant',
    nameEn: 'Accountant',
    nameAr: 'محاسب',
    permissions: ['org.read', 'finance.read', 'finance.draft'],
  },
  {
    roleKey: 'sales_crm',
    nameEn: 'Sales & CRM',
    nameAr: 'المبيعات وعلاقات العملاء',
    permissions: ['org.read', 'sales.read', 'sales.write', 'employees.read'],
  },
  {
    roleKey: 'buyer',
    nameEn: 'Buyer',
    nameAr: 'مسؤول مشتريات',
    permissions: ['org.read', 'procurement.read', 'procurement.write'],
  },
  {
    roleKey: 'warehouse_staff',
    nameEn: 'Warehouse Staff',
    nameAr: 'موظف مستودع',
    permissions: ['org.read', 'inventory.read', 'inventory.move'],
  },
  {
    roleKey: 'hr_officer',
    nameEn: 'HR Officer',
    nameAr: 'مسؤول الموارد البشرية',
    permissions: ['org.read', 'employees.read', 'employees.write', 'exports.create'],
  },
  {
    roleKey: 'payroll_officer',
    nameEn: 'Payroll Officer',
    nameAr: 'مسؤول الرواتب',
    permissions: [
      'org.read', 'employees.read', 'hr.salary.read', 'hr.bank.read_full', 'hr.pii.read_full',
      'payroll.read', 'payroll.prepare', 'exports.create',
    ],
  },
  {
    roleKey: 'line_manager',
    nameEn: 'Line Manager',
    nameAr: 'مدير مباشر',
    permissions: ['org.read', 'employees.read', 'approvals.team'],
  },
  {
    roleKey: 'employee',
    nameEn: 'Employee (Self-Service)',
    nameAr: 'موظف (خدمة ذاتية)',
    permissions: ['ess.read_own', 'ess.write_own'],
  },
  {
    roleKey: 'ops_specialist',
    nameEn: 'Operations Specialist',
    nameAr: 'أخصائي عمليات',
    permissions: ['org.read', 'projects.read', 'maintenance.read', 'quality.read'],
  },
  {
    roleKey: 'tenant_auditor',
    nameEn: 'Tenant Auditor',
    nameAr: 'مدقق داخلي',
    permissions: ['org.read', 'audit.read', 'exports.create'],
  },
  {
    roleKey: 'portal_party',
    nameEn: 'External Portal (Customer/Supplier)',
    nameAr: 'بوابة خارجية (عميل/مورد)',
    permissions: ['portal.orders.read_own', 'portal.claims.write_own', 'portal.po.read_own'],
  },
];

export async function runSeed(db: DatabaseService): Promise<void> {
  const demoPassHash = hashPassword('DemoPass123!');

  await db.withControlTx(async (c) => {
    // 1. Provider Roles
    const providerRoles = [
      ['provider_super_admin', 'Provider Super Admin', 'المدير الأعلى للمزود', ['control.overview', 'control.tenants.manage', 'control.catalogue.manage', 'control.subscriptions.manage', 'control.support.manage', 'control.audit.read', 'control.kill_switches.manage', 'control.billing.read', 'control.billing.prepare', 'control.billing.approve']],
      ['subscription_manager', 'Subscription Manager', 'مدير الاشتراكات', ['control.overview', 'control.catalogue.manage', 'control.subscriptions.manage', 'control.tenants.manage', 'control.billing.read']],
      ['billing_operator', 'Billing Operator', 'مشغل الفوترة', ['control.overview', 'control.billing.read', 'control.billing.prepare']],
      ['billing_approver', 'Billing Approver', 'معتمد الفوترة', ['control.overview', 'control.billing.read', 'control.billing.approve']],
      ['support_agent', 'Support Agent', 'وكيل الدعم', ['control.overview', 'control.support.use']],
      ['service_operator', 'Service Operator', 'مشغل الخدمة', ['control.overview', 'control.health.read']],
      ['provider_auditor', 'Provider Auditor', 'مدقق المزود', ['control.overview', 'control.audit.read']],
    ] as const;

    for (const [key, en, ar, perms] of providerRoles) {
      await c.query(
        `INSERT INTO control.provider_roles (role_key, name_en, name_ar, permissions)
         VALUES ($1, $2, $3, $4::jsonb)
         ON CONFLICT (role_key) DO UPDATE SET permissions = EXCLUDED.permissions`,
        [key, en, ar, JSON.stringify(perms)],
      );
    }

    // 2. Modules & Dependencies
    for (const mod of MODULE_CATALOGUE_DEFAULTS) {
      await c.query(
        `INSERT INTO control.modules (module_key, name_en, name_ar, readiness, commercial_availability, target_release, requires_country_pack)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (module_key) DO UPDATE SET readiness = EXCLUDED.readiness, commercial_availability = EXCLUDED.commercial_availability`,
        [mod.moduleKey, mod.nameEn, mod.nameAr, mod.readiness, mod.commercialAvailability, mod.targetRelease, mod.moduleKey === 'M06'],
      );
    }
    for (const mod of MODULE_CATALOGUE_DEFAULTS) {
      for (const dep of mod.dependencies) {
        await c.query(
          `INSERT INTO control.module_dependencies (module_key, depends_on_module_key, is_optional)
           VALUES ($1, $2, FALSE)
           ON CONFLICT DO NOTHING`,
          [mod.moduleKey, dep],
        );
      }
    }

    // 3. Features
    const features = [
      ['m16.platform', 'M16', 'Core platform & capabilities', 'المنصة الأساسية والصلاحيات'],
      ['m16.org.manage', 'M16', 'Entities, branches & departments', 'الكيانات والفروع والأقسام'],
      ['m16.users.manage', 'M16', 'User management & seat invitations', 'إدارة المستخدمين ودعوات المقاعد'],
      ['m16.exports', 'M16', 'Authorised data exports', 'تصدير البيانات المصرح به'],
      ['m01.finance.basic', 'M01', 'Core GL, AR, AP, cash & statements', 'الأستاذ العام والذمم والنقد والقوائم'],
      ['m01.finance.advanced', 'M01', 'Budgets, fixed assets & advanced finance', 'الموازنات والأصول الثابتة'],
      ['m02.sales.basic', 'M02', 'Leads, quotations, orders & invoicing', 'المبيعات وعروض الأسعار والفوترة'],
      ['m03.procurement.basic', 'M03', 'Requisitions, POs & supplier bills', 'المشتريات وأوامر الشراء'],
      ['m04.inventory.basic', 'M04', 'Warehouses, stock moves & weighted average', 'المستودعات وحركات المخزون'],
      ['m04.inventory.advanced', 'M04', 'Lots, serials & multi-stage warehouse', 'التشغيلات والأرقام التسلسلية'],
      ['m05.hr', 'M05', 'Employee directory, contracts & leave', 'دليل الموظفين والعقود والإجازات'],
      ['m06.payroll', 'M06', 'Country-validated payroll runs & payslips', 'مسيرات الرواتب وقسائم الراتب'],
      ['m07.projects', 'M07', 'Projects, tasks, timesheets & billing', 'المشاريع والمهام والفوترة'],
      ['m08.pos', 'M08', 'Retail tills, barcode sales & shifts', 'نقاط البيع والتجزئة'],
      ['m09.manufacturing', 'M09', 'BOM, routing, production orders & WIP', 'قوائم المواد وأوامر التصنيع'],
      ['m10.maintenance', 'M10', 'Equipment register & work orders', 'الأصول وأوامر الصيانة'],
      ['m11.quality', 'M11', 'Inspection plans & quality holds', 'خطط الفحص وحجز الجودة'],
      ['m12.portals', 'M12', 'Customer, supplier & ESS portals', 'بوابات العملاء والموردين والموظفين'],
      ['m13.documents', 'M13', 'Attachments, templates & approval routing', 'المرفقات ومسارات الموافقة'],
      ['m14.reporting', 'M14', 'Role dashboards & governed datasets', 'لوحات القيادة والتقارير'],
      ['m15.group', 'M15', 'Multi-entity consolidation & eliminations', 'التوحيد المالي للمجموعة'],
    ];
    for (const [fk, mk, en, ar] of features) {
      await c.query(
        `INSERT INTO control.features (feature_key, module_key, description_en, description_ar)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (feature_key) DO NOTHING`,
        [fk, mk, en, ar],
      );
    }

    // 4. Plans & Published Immutable Versions (BRD PKG 001)
    const plans = [
      [SEED_IDS.PLAN_STARTER, 'starter', 'Starter', 'الباقة الأساسية', 'Small business'],
      [SEED_IDS.PLAN_BUSINESS, 'business', 'Business', 'باقة الأعمال', 'Growing SMEs'],
      [SEED_IDS.PLAN_ENTERPRISE, 'enterprise', 'Enterprise', 'باقة المؤسسات', 'Large organisations'],
    ];
    for (const [id, code, en, ar, aud] of plans) {
      await c.query(
        `INSERT INTO control.plans (id, code, name_en, name_ar, audience)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING`,
        [id, code, en, ar, aud],
      );
    }

    const planVersions = [
      {
        id: SEED_IDS.PV_STARTER_V1,
        planId: SEED_IDS.PLAN_STARTER,
        modules: ['M01', 'M02', 'M03', 'M04', 'M13', 'M14', 'M16'],
        features: ['m16.platform', 'm16.org.manage', 'm16.users.manage', 'm16.exports', 'm01.finance.basic', 'm02.sales.basic', 'm03.procurement.basic', 'm04.inventory.basic', 'm13.documents', 'm14.reporting'],
        quotas: { internal_user: 5, employee_self_service: 10, portal_party: 20, legal_entity: 1, branch: 1, storage_gb: 10 },
        monthlyUsd: '79.000000',
        annualUsd: '853.200000',
      },
      {
        id: SEED_IDS.PV_BUSINESS_V1,
        planId: SEED_IDS.PLAN_BUSINESS,
        modules: ['M01', 'M02', 'M03', 'M04', 'M05', 'M07', 'M10', 'M12', 'M13', 'M14', 'M16'],
        features: ['m16.platform', 'm16.org.manage', 'm16.users.manage', 'm16.exports', 'm01.finance.basic', 'm01.finance.advanced', 'm02.sales.basic', 'm03.procurement.basic', 'm04.inventory.basic', 'm04.inventory.advanced', 'm05.hr', 'm07.projects', 'm10.maintenance', 'm12.portals', 'm13.documents', 'm14.reporting'],
        quotas: { internal_user: 25, employee_self_service: 100, portal_party: 100, legal_entity: 3, branch: 5, storage_gb: 100 },
        monthlyUsd: '299.000000',
        annualUsd: '3229.200000',
      },
      {
        id: SEED_IDS.PV_ENTERPRISE_V1,
        planId: SEED_IDS.PLAN_ENTERPRISE,
        modules: ['M01', 'M02', 'M03', 'M04', 'M05', 'M06', 'M07', 'M09', 'M10', 'M12', 'M13', 'M14', 'M15', 'M16'],
        features: ['m16.platform', 'm16.org.manage', 'm16.users.manage', 'm16.exports', 'm01.finance.basic', 'm01.finance.advanced', 'm02.sales.basic', 'm03.procurement.basic', 'm04.inventory.basic', 'm04.inventory.advanced', 'm05.hr', 'm06.payroll', 'm07.projects', 'm09.manufacturing', 'm10.maintenance', 'm12.portals', 'm13.documents', 'm14.reporting', 'm15.group'],
        quotas: { internal_user: 100, employee_self_service: 500, portal_party: 500, legal_entity: 10, branch: 30, storage_gb: 500 },
        monthlyUsd: '999.000000',
        annualUsd: '10789.200000',
      },
    ];

    for (const pv of planVersions) {
      await c.query(
        `INSERT INTO control.plan_versions (id, plan_id, version_number, is_published, trial_days, grace_days, included_modules, included_features, quotas)
         VALUES ($1, $2, 1, TRUE, 14, 7, $3::jsonb, $4::jsonb, $5::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [pv.id, pv.planId, JSON.stringify(pv.modules), JSON.stringify(pv.features), JSON.stringify(pv.quotas)],
      );
      await c.query(
        `INSERT INTO control.plan_prices (id, plan_version_id, currency, billing_interval, amount)
         VALUES ($1, $2, 'USD', 'monthly', $3) ON CONFLICT DO NOTHING`,
        [crypto.randomUUID(), pv.id, pv.monthlyUsd],
      );
      await c.query(
        `INSERT INTO control.plan_prices (id, plan_version_id, currency, billing_interval, amount)
         VALUES ($1, $2, 'USD', 'annual', $3) ON CONFLICT DO NOTHING`,
        [crypto.randomUUID(), pv.id, pv.annualUsd],
      );
    }

    // 5. Users (Provider + Tenant A + Tenant B)
    const users = [
      [SEED_IDS.PROVIDER_SUPER_ADMIN, 'superadmin@erpplus.local', 'Nadia Al-Mansoor (Provider Admin)'],
      [SEED_IDS.PROVIDER_SUB_MGR, 'submgr@erpplus.local', 'Tariq Hassan (Subscription Manager)'],
      [SEED_IDS.PROVIDER_SUPPORT, 'support@erpplus.local', 'Omar Saleh (Support Agent)'],
      [SEED_IDS.PROVIDER_AUDITOR, 'auditor@erpplus.local', 'Lina Farouk (Provider Auditor)'],
      [SEED_IDS.PROVIDER_BILLING_OP, 'billingop@erpplus.local', 'Maged Sami (Billing Operator)'],
      [SEED_IDS.PROVIDER_BILLING_APPROVER, 'billingapprover@erpplus.local', 'Salma Adel (Billing Approver)'],
      [SEED_IDS.USER_A_OWNER, 'owner@alpha.local', 'Khaled Al-Harbi (Alpha Owner)'],
      [SEED_IDS.USER_A_HR, 'hr@alpha.local', 'Sara Al-Qahtani (Alpha HR)'],
      [SEED_IDS.USER_A_SALES, 'sales@alpha.local', 'Youssef Nabil (Alpha Sales)'],
      [SEED_IDS.USER_A_PAYROLL, 'payroll@alpha.local', 'Mona Adel (Alpha Payroll)'],
      [SEED_IDS.USER_A_PORTAL, 'portal@alpha.local', 'External Customer (Alpha Portal)'],
      [SEED_IDS.USER_B_OWNER, 'owner@beta.local', 'Faisal Al-Otaibi (Beta Owner)'],
      [SEED_IDS.USER_B_HR, 'hr@beta.local', 'Reem Al-Dosari (Beta HR)'],
      [SEED_IDS.USER_B_PAYROLL, 'payroll@beta.local', 'Hani Karam (Beta Payroll)'],
      [SEED_IDS.USER_B_CUST1, 'cust1@beta.local', 'Portal Customer 1 (Beta)'],
      [SEED_IDS.USER_B_SUPP1, 'supp1@beta.local', 'Portal Supplier 1 (Beta)'],
    ];
    for (const [id, email, name] of users) {
      await c.query(
        `INSERT INTO control.users (id, email, full_name, password_hash, status)
         VALUES ($1, $2, $3, $4, 'active') ON CONFLICT (id) DO NOTHING`,
        [id, email, name, demoPassHash],
      );
    }

    // Provider Memberships
    const providerMembers = [
      [SEED_IDS.PROVIDER_SUPER_ADMIN, 'provider_super_admin'],
      [SEED_IDS.PROVIDER_SUB_MGR, 'subscription_manager'],
      [SEED_IDS.PROVIDER_SUPPORT, 'support_agent'],
      [SEED_IDS.PROVIDER_AUDITOR, 'provider_auditor'],
      [SEED_IDS.PROVIDER_BILLING_OP, 'billing_operator'],
      [SEED_IDS.PROVIDER_BILLING_APPROVER, 'billing_approver'],
    ];
    for (const [uid, role] of providerMembers) {
      await c.query(
        `INSERT INTO control.provider_memberships (id, user_id, role_key, status)
         VALUES ($1, $2, $3, 'active') ON CONFLICT (user_id) DO NOTHING`,
        [crypto.randomUUID(), uid, role],
      );
    }

    // 6. Seed Tenant A (Starter) & Tenant B (Enterprise)
    await c.query(
      `INSERT INTO control.tenants (id, code, name, country_code, billing_currency, terms_version, onboarding_idempotency_key, status, entitlement_revision)
       VALUES ($1, 'alpha-trading', 'Alpha Trading LLC', 'SA', 'USD', '2026-12-v1', 'seed-alpha-v1', 'active', 1)
       ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.TENANT_A],
    );
    await c.query(
      `INSERT INTO control.tenants (id, code, name, country_code, billing_currency, terms_version, onboarding_idempotency_key, status, entitlement_revision)
       VALUES ($1, 'beta-enterprise', 'Beta Enterprise Group', 'AE', 'USD', '2026-12-v1', 'seed-beta-v1', 'active', 1)
       ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.TENANT_B],
    );

    const now = new Date();
    const nextMonth = new Date(now.getTime() + 30 * 86400 * 1000);

    await c.query(
      `INSERT INTO control.contracts (id, tenant_id, plan_version_id, billing_currency, billing_interval, contracted_price, status, current_period_start, current_period_end, revision)
       VALUES ($1, $2, $3, 'USD', 'monthly', 79.000000, 'active', $4, $5, 1) ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.CONTRACT_A, SEED_IDS.TENANT_A, SEED_IDS.PV_STARTER_V1, now.toISOString(), nextMonth.toISOString()],
    );
    await c.query(
      `INSERT INTO control.contracts (id, tenant_id, plan_version_id, billing_currency, billing_interval, contracted_price, status, current_period_start, current_period_end, revision)
       VALUES ($1, $2, $3, 'USD', 'monthly', 999.000000, 'active', $4, $5, 1) ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.CONTRACT_B, SEED_IDS.TENANT_B, SEED_IDS.PV_ENTERPRISE_V1, now.toISOString(), nextMonth.toISOString()],
    );

    // Entitlement Snapshots
    await c.query(
      `INSERT INTO control.entitlement_snapshots (id, tenant_id, source_contract_id, revision, modules, features)
       VALUES ($1, $2, $3, 1, $4::jsonb, $5::jsonb) ON CONFLICT (tenant_id, revision) DO NOTHING`,
      [
        crypto.randomUUID(),
        SEED_IDS.TENANT_A,
        SEED_IDS.CONTRACT_A,
        JSON.stringify(['M01', 'M02', 'M03', 'M04', 'M13', 'M14', 'M16']),
        JSON.stringify(['m16.platform', 'm16.org.manage', 'm16.users.manage', 'm16.exports', 'm01.finance.basic', 'm02.sales.basic', 'm03.procurement.basic', 'm04.inventory.basic', 'm13.documents', 'm14.reporting']),
      ],
    );
    await c.query(
      `INSERT INTO control.entitlement_snapshots (id, tenant_id, source_contract_id, revision, modules, features)
       VALUES ($1, $2, $3, 1, $4::jsonb, $5::jsonb) ON CONFLICT (tenant_id, revision) DO NOTHING`,
      [
        crypto.randomUUID(),
        SEED_IDS.TENANT_B,
        SEED_IDS.CONTRACT_B,
        JSON.stringify(['M01', 'M02', 'M03', 'M04', 'M05', 'M06', 'M07', 'M08', 'M09', 'M10', 'M11', 'M12', 'M13', 'M14', 'M15', 'M16']),
        JSON.stringify(['m16.platform', 'm16.org.manage', 'm16.users.manage', 'm16.exports', 'm01.finance.basic', 'm01.finance.advanced', 'm02.sales.basic', 'm03.procurement.basic', 'm04.inventory.basic', 'm04.inventory.advanced', 'm05.hr', 'm06.payroll', 'm07.projects', 'm08.pos', 'm09.manufacturing', 'm10.maintenance', 'm11.quality', 'm12.portals', 'm13.documents', 'm14.reporting', 'm15.group']),
      ],
    );

    // Quota Buckets (Tenant A has 4/5 internal users used -> 1 seat remaining for AT07!)
    const quotasA = [
      ['internal_user', 5, 4, 0],
      ['employee_self_service', 10, 0, 0],
      ['portal_party', 20, 1, 0],
      ['legal_entity', 1, 1, 0],
      ['branch', 1, 1, 0],
      ['storage_gb', 10, 0, 0],
    ];
    for (const [key, lim, used, res] of quotasA) {
      await c.query(
        `INSERT INTO control.quota_buckets (tenant_id, resource_key, limit_value, used_value, reserved_value)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (tenant_id, resource_key) DO NOTHING`,
        [SEED_IDS.TENANT_A, key, lim, used, res],
      );
    }

    const quotasB = [
      ['internal_user', 100, 3, 0],
      ['employee_self_service', 500, 0, 0],
      ['portal_party', 500, 0, 0],
      ['legal_entity', 10, 2, 0],
      ['branch', 30, 2, 0],
      ['storage_gb', 500, 0, 0],
    ];
    for (const [key, lim, used, res] of quotasB) {
      await c.query(
        `INSERT INTO control.quota_buckets (tenant_id, resource_key, limit_value, used_value, reserved_value)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (tenant_id, resource_key) DO NOTHING`,
        [SEED_IDS.TENANT_B, key, lim, used, res],
      );
    }
  });

  // 7. Seed Tenant A Data inside Tenant A RLS transaction
  await db.withTenantTx(SEED_IDS.TENANT_A, async (c) => {
    await c.query(
      `INSERT INTO erp.legal_entities (id, tenant_id, code, name_en, name_ar, country_code, functional_currency)
       VALUES ($1, $2, 'ALPHA-HQ', 'Alpha Trading LLC', 'شركة ألفا للتجارة ذ.م.م', 'SA', 'SAR')
       ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.ENTITY_A1, SEED_IDS.TENANT_A],
    );
    await c.query(
      `INSERT INTO erp.branches (id, tenant_id, legal_entity_id, code, name_en, name_ar)
       VALUES ($1, $2, $3, 'RUH-01', 'Riyadh Main Branch', 'الفرع الرئيسي - الرياض')
       ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.BRANCH_A1, SEED_IDS.TENANT_A, SEED_IDS.ENTITY_A1],
    );

    const roleIdMap = new Map<string, string>();
    for (const r of DEFAULT_TENANT_ROLES) {
      const existing = await c.query<{ id: string }>(
        'SELECT id FROM erp.tenant_roles WHERE tenant_id = $1 AND role_key = $2',
        [SEED_IDS.TENANT_A, r.roleKey],
      );
      if (existing.rows.length > 0) {
        roleIdMap.set(r.roleKey, existing.rows[0].id);
      } else {
        const rid = crypto.randomUUID();
        await c.query(
          `INSERT INTO erp.tenant_roles (id, tenant_id, role_key, name_en, name_ar, is_system, permissions)
           VALUES ($1, $2, $3, $4, $5, TRUE, $6::jsonb)`,
          [rid, SEED_IDS.TENANT_A, r.roleKey, r.nameEn, r.nameAr, JSON.stringify(r.permissions)],
        );
        roleIdMap.set(r.roleKey, rid);
      }
    }

    const membersA = [
      [SEED_IDS.USER_A_OWNER, 'tenant_owner', 'internal_user'],
      [SEED_IDS.USER_A_HR, 'hr_officer', 'internal_user'],
      [SEED_IDS.USER_A_SALES, 'sales_crm', 'internal_user'],
      [SEED_IDS.USER_A_PAYROLL, 'payroll_officer', 'internal_user'],
      [SEED_IDS.USER_A_PORTAL, 'portal_party', 'portal_party'],
    ];
    for (const [uid, rk, sc] of membersA) {
      await c.query(
        `INSERT INTO erp.tenant_memberships (id, tenant_id, user_id, role_id, seat_class, status)
         VALUES ($1, $2, $3, $4, $5, 'active')
         ON CONFLICT (tenant_id, user_id) DO NOTHING`,
        [crypto.randomUUID(), SEED_IDS.TENANT_A, uid, roleIdMap.get(rk), sc],
      );
    }

    await c.query(
      `INSERT INTO erp.employee_records (id, tenant_id, legal_entity_id, employee_code, full_name_en, full_name_ar, job_title, base_salary, currency, bank_iban, national_id, medical_notes)
       VALUES ($1, $2, $3, 'EMP-A001', 'Abdullah Al-Zahrani', 'عبدالله الزهراني', 'Operations Lead', 18500.000000, 'SAR', 'SA4420000001234567891234', '1098765432', 'No restrictions')
       ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.EMP_A1, SEED_IDS.TENANT_A, SEED_IDS.ENTITY_A1],
    );
    await c.query(
      `INSERT INTO erp.employee_records (id, tenant_id, legal_entity_id, employee_code, full_name_en, full_name_ar, job_title, base_salary, currency, bank_iban, national_id, medical_notes)
       VALUES ($1, $2, $3, 'EMP-A002', 'Noura Al-Mutairi', 'نورة المطيري', 'Senior Accountant', 15250.500000, 'SAR', 'SA5580000009876543219876', '1045678901', 'Annual checkup cleared')
       ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.EMP_A2, SEED_IDS.TENANT_A, SEED_IDS.ENTITY_A1],
    );

    // Stage 3 Core ERP Seeds for Tenant A (COA, Open Period, Warehouse, Item, Customer, Supplier)
    const coa = [
      ['1000', 'Cash & Bank', 'النقد والبنك', 'asset'],
      ['1100', 'Accounts Receivable', 'ذمم العملاء', 'asset'],
      ['1200', 'Inventory Asset', 'المخزون', 'asset'],
      ['2000', 'Accounts Payable', 'ذمم الموردين', 'liability'],
      ['2100', 'Goods Received Not Invoiced (GRNI)', 'بضاعة مستلمة غير مفوترة', 'liability'],
      ['3000', 'Retained Earnings', 'الأرباح المبقاة', 'equity'],
      ['4000', 'Sales Revenue', 'إيرادات المبيعات', 'revenue'],
      ['5000', 'Cost of Goods Sold (COGS)', 'تكلفة البضاعة المباعة', 'expense'],
    ];
    for (const [code, en, ar, type] of coa) {
      await c.query(
        `INSERT INTO erp.accounts (id, tenant_id, legal_entity_id, code, name_en, name_ar, account_type)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (tenant_id, legal_entity_id, code) DO NOTHING`,
        [crypto.randomUUID(), SEED_IDS.TENANT_A, SEED_IDS.ENTITY_A1, code, en, ar, type],
      );
    }
    await c.query(
      `INSERT INTO erp.fiscal_periods (id, tenant_id, legal_entity_id, period_code, start_date, end_date, status)
       VALUES ($1, $2, $3, '2026-12', '2026-12-01', '2026-12-31', 'open') ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.PERIOD_A_DEC, SEED_IDS.TENANT_A, SEED_IDS.ENTITY_A1],
    );
    await c.query(
      `INSERT INTO erp.warehouses (id, tenant_id, legal_entity_id, code, name_en, name_ar)
       VALUES ($1, $2, $3, 'WH-RUH-01', 'Riyadh Central Warehouse', 'المستودع المركزي - الرياض') ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.WH_A1, SEED_IDS.TENANT_A, SEED_IDS.ENTITY_A1],
    );
    await c.query(
      `INSERT INTO erp.items (id, tenant_id, sku, name_en, name_ar, uom, standard_price)
       VALUES ($1, $2, 'SKU-LAPTOP-01', 'Enterprise Laptop 14"', 'حاسوب محمول للأعمال 14 بوصة', 'EA', 4500.000000) ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.ITEM_A1, SEED_IDS.TENANT_A],
    );
    await c.query(
      `INSERT INTO erp.parties (id, tenant_id, party_type, code, name_en, name_ar, email)
       VALUES ($1, $2, 'customer', 'CUST-001', 'Al-Noor Retail Corp', 'شركة النور للتجزئة', 'ap@alnoor.local') ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.CUST_A1, SEED_IDS.TENANT_A],
    );
    await c.query(
      `INSERT INTO erp.parties (id, tenant_id, party_type, code, name_en, name_ar, email)
       VALUES ($1, $2, 'supplier', 'SUPP-001', 'Gulf Tech Distributors', 'موزعو الخليج للتقنية', 'ar@gulftech.local') ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.SUPP_A1, SEED_IDS.TENANT_A],
    );
  });

  // 8. Seed Tenant B Data inside Tenant B RLS transaction
  await db.withTenantTx(SEED_IDS.TENANT_B, async (c) => {
    await c.query(
      `INSERT INTO erp.legal_entities (id, tenant_id, code, name_en, name_ar, country_code, functional_currency)
       VALUES ($1, $2, 'BETA-UAE', 'Beta Holdings Corp', 'شركة بيتا القابضة', 'AE', 'AED')
       ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.ENTITY_B1, SEED_IDS.TENANT_B],
    );
    await c.query(
      `INSERT INTO erp.legal_entities (id, tenant_id, code, name_en, name_ar, country_code, functional_currency)
       VALUES ($1, $2, 'BETA-KSA', 'Beta Logistics KSA', 'بيتا للخدمات اللوجستية', 'SA', 'SAR')
       ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.ENTITY_B2, SEED_IDS.TENANT_B],
    );
    await c.query(
      `INSERT INTO erp.branches (id, tenant_id, legal_entity_id, code, name_en, name_ar)
       VALUES ($1, $2, $3, 'DXB-01', 'Dubai HQ', 'المقر الرئيسي - دبي')
       ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.BRANCH_B1, SEED_IDS.TENANT_B, SEED_IDS.ENTITY_B1],
    );
    await c.query(
      `INSERT INTO erp.branches (id, tenant_id, legal_entity_id, code, name_en, name_ar)
       VALUES ($1, $2, $3, 'JED-01', 'Jeddah Logistics Hub', 'مركز جدة اللوجستي')
       ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.BRANCH_B2, SEED_IDS.TENANT_B, SEED_IDS.ENTITY_B2],
    );

    const roleIdMap = new Map<string, string>();
    for (const r of DEFAULT_TENANT_ROLES) {
      const existing = await c.query<{ id: string }>(
        'SELECT id FROM erp.tenant_roles WHERE tenant_id = $1 AND role_key = $2',
        [SEED_IDS.TENANT_B, r.roleKey],
      );
      if (existing.rows.length > 0) {
        roleIdMap.set(r.roleKey, existing.rows[0].id);
      } else {
        const rid = crypto.randomUUID();
        await c.query(
          `INSERT INTO erp.tenant_roles (id, tenant_id, role_key, name_en, name_ar, is_system, permissions)
           VALUES ($1, $2, $3, $4, $5, TRUE, $6::jsonb)`,
          [rid, SEED_IDS.TENANT_B, r.roleKey, r.nameEn, r.nameAr, JSON.stringify(r.permissions)],
        );
        roleIdMap.set(r.roleKey, rid);
      }
    }

    const membersB = [
      [SEED_IDS.USER_B_OWNER, 'tenant_owner', 'internal_user'],
      [SEED_IDS.USER_B_HR, 'hr_officer', 'internal_user'],
      [SEED_IDS.USER_B_PAYROLL, 'payroll_officer', 'internal_user'],
      [SEED_IDS.USER_B_CUST1, 'portal_party', 'portal_party'],
      [SEED_IDS.USER_B_SUPP1, 'portal_party', 'portal_party'],
    ];
    for (const [uid, rk, sc] of membersB) {
      await c.query(
        `INSERT INTO erp.tenant_memberships (id, tenant_id, user_id, role_id, seat_class, status)
         VALUES ($1, $2, $3, $4, $5, 'active')
         ON CONFLICT (tenant_id, user_id) DO NOTHING`,
        [crypto.randomUUID(), SEED_IDS.TENANT_B, uid, roleIdMap.get(rk), sc],
      );
    }

    await c.query(
      `INSERT INTO erp.employee_records (id, tenant_id, legal_entity_id, employee_code, full_name_en, full_name_ar, job_title, base_salary, currency, bank_iban, national_id, medical_notes)
       VALUES ($1, $2, $3, 'EMP-B001', 'Rami Al-Khatib', 'رامي الخطيب', 'VP Finance', 42000.000000, 'AED', 'AE070331234567890123456', '784-1988-1234567-1', 'Confidential executive medical note')
       ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.EMP_B1, SEED_IDS.TENANT_B, SEED_IDS.ENTITY_B1],
    );
    await c.query(
      `INSERT INTO erp.employee_records (id, tenant_id, legal_entity_id, employee_code, full_name_en, full_name_ar, job_title, base_salary, currency, bank_iban, national_id, medical_notes)
       VALUES ($1, $2, $3, 'EMP-B002', 'Huda Al-Shehri', 'هدى الشهري', 'Supply Chain Director', 31000.000000, 'SAR', 'SA2210000005556667778889', '1088776655', NULL)
       ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.EMP_B2, SEED_IDS.TENANT_B, SEED_IDS.ENTITY_B2],
    );

    // Stage 4 Seeds for Beta Enterprise (COA, Period, Warehouse, Item, Parties, Portal Bindings)
    const coaB = [
      ['1000', 'Cash & Bank', 'النقد والبنك', 'asset'],
      ['1100', 'Accounts Receivable', 'ذمم العملاء', 'asset'],
      ['1200', 'Inventory Asset', 'المخزون', 'asset'],
      ['2000', 'Accounts Payable', 'ذمم الموردين', 'liability'],
      ['2100', 'GRNI', 'بضاعة مستلمة غير مفوترة', 'liability'],
      ['3000', 'Retained Earnings', 'الأرباح المبقاة', 'equity'],
      ['4000', 'Service & Sales Revenue', 'الإيرادات', 'revenue'],
      ['5000', 'COGS', 'تكلفة المبيعات', 'expense'],
      ['5100', 'Payroll Expense', 'مصروف الرواتب', 'expense'],
      ['2200', 'Payroll Payable', 'رواتب مستحقة الدفع', 'liability'],
    ];
    for (const [code, en, ar, type] of coaB) {
      await c.query(
        `INSERT INTO erp.accounts (id, tenant_id, legal_entity_id, code, name_en, name_ar, account_type)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (tenant_id, legal_entity_id, code) DO NOTHING`,
        [crypto.randomUUID(), SEED_IDS.TENANT_B, SEED_IDS.ENTITY_B1, code, en, ar, type],
      );
    }
    await c.query(
      `INSERT INTO erp.fiscal_periods (id, tenant_id, legal_entity_id, period_code, start_date, end_date, status)
       VALUES ($1, $2, $3, '2026-12', '2026-12-01', '2026-12-31', 'open') ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.PERIOD_B_DEC, SEED_IDS.TENANT_B, SEED_IDS.ENTITY_B1],
    );
    await c.query(
      `INSERT INTO erp.warehouses (id, tenant_id, legal_entity_id, code, name_en, name_ar)
       VALUES ($1, $2, $3, 'WH-DXB-01', 'Dubai Central Hub', 'مستودع دبي المركزي') ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.WH_B1, SEED_IDS.TENANT_B, SEED_IDS.ENTITY_B1],
    );
    await c.query(
      `INSERT INTO erp.items (id, tenant_id, sku, name_en, name_ar, uom, standard_price)
       VALUES ($1, $2, 'SKU-SERVER-01', 'Rack Server 2U', 'خادم شبكات 2U', 'EA', 12000.000000) ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.ITEM_B1, SEED_IDS.TENANT_B],
    );
    await c.query(
      `INSERT INTO erp.parties (id, tenant_id, party_type, code, name_en, name_ar, email)
       VALUES ($1, $2, 'customer', 'CUST-B01', 'Emirates Cloud Co', 'شركة سحابة الإمارات', 'cust1@beta.local') ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.CUST_B1, SEED_IDS.TENANT_B],
    );
    await c.query(
      `INSERT INTO erp.parties (id, tenant_id, party_type, code, name_en, name_ar, email)
       VALUES ($1, $2, 'customer', 'CUST-B02', 'Desert Telecom', 'اتصالات الصحراء', 'cust2@beta.local') ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.CUST_B2, SEED_IDS.TENANT_B],
    );
    await c.query(
      `INSERT INTO erp.parties (id, tenant_id, party_type, code, name_en, name_ar, email)
       VALUES ($1, $2, 'supplier', 'SUPP-B01', 'Global Hardware Supply', 'توريد الأجهزة العالمية', 'supp1@beta.local') ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.SUPP_B1, SEED_IDS.TENANT_B],
    );
    await c.query(
      `INSERT INTO erp.portal_accounts (id, tenant_id, user_id, party_id, portal_type, verified)
       VALUES ($1, $2, $3, $4, 'customer', TRUE) ON CONFLICT (tenant_id, user_id) DO NOTHING`,
      [crypto.randomUUID(), SEED_IDS.TENANT_B, SEED_IDS.USER_B_CUST1, SEED_IDS.CUST_B1],
    );
    await c.query(
      `INSERT INTO erp.portal_accounts (id, tenant_id, user_id, party_id, portal_type, verified)
       VALUES ($1, $2, $3, $4, 'supplier', TRUE) ON CONFLICT (tenant_id, user_id) DO NOTHING`,
      [crypto.randomUUID(), SEED_IDS.TENANT_B, SEED_IDS.USER_B_SUPP1, SEED_IDS.SUPP_B1],
    );

    // Stage 5 Seeds for Beta Enterprise (Manufacturing Items + Country Packs)
    await c.query(
      `INSERT INTO erp.items (id, tenant_id, sku, name_en, name_ar, uom, standard_price)
       VALUES ($1, $2, 'RAW-CHASSIS-01', 'Aluminum Server Chassis', 'هيكل خادم ألمنيوم', 'EA', 400.000000) ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.ITEM_B_RAW, SEED_IDS.TENANT_B],
    );
    await c.query(
      `INSERT INTO erp.items (id, tenant_id, sku, name_en, name_ar, uom, standard_price)
       VALUES ($1, $2, 'FG-NODE-01', 'Assembled Compute Node', 'وحدة حوسبة مجمعة', 'EA', 2500.000000) ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.ITEM_B_FG, SEED_IDS.TENANT_B],
    );
    await c.query(
      `INSERT INTO erp.country_packs (id, tenant_id, pack_key, country_code, version, is_validated, advisor_signoff_ref, social_contrib_pct, tax_rate_pct)
       VALUES ($1, $2, 'pack_sandbox_golden', 'AE', '1.0.0', TRUE, 'ADVISOR-SIGNOFF-SANDBOX-001', 10.0000, 5.0000) ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.PACK_B_VALIDATED, SEED_IDS.TENANT_B],
    );
    await c.query(
      `INSERT INTO erp.country_packs (id, tenant_id, pack_key, country_code, version, is_validated, advisor_signoff_ref, social_contrib_pct, tax_rate_pct)
       VALUES ($1, $2, 'pack_sa_draft', 'SA', '0.1.0', FALSE, NULL, 9.7500, 0.0000) ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.PACK_B_UNVALIDATED, SEED_IDS.TENANT_B],
    );

    // Stage 6 Multi-Entity Seeds for Beta Entity 2 (KSA - SAR) + Approved FX Rates to USD
    for (const [code, en, ar, type] of coaB) {
      await c.query(
        `INSERT INTO erp.accounts (id, tenant_id, legal_entity_id, code, name_en, name_ar, account_type)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (tenant_id, legal_entity_id, code) DO NOTHING`,
        [crypto.randomUUID(), SEED_IDS.TENANT_B, SEED_IDS.ENTITY_B2, code, en, ar, type],
      );
    }
    await c.query(
      `INSERT INTO erp.fiscal_periods (id, tenant_id, legal_entity_id, period_code, start_date, end_date, status)
       VALUES ($1, $2, $3, '2026-12', '2026-12-01', '2026-12-31', 'open') ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.PERIOD_B2_DEC, SEED_IDS.TENANT_B, SEED_IDS.ENTITY_B2],
    );
    await c.query(
      `INSERT INTO erp.exchange_rates (id, tenant_id, from_currency, to_currency, rate, rate_date, rate_source)
       VALUES ($1, $2, 'AED', 'USD', 0.2722940000, '2026-12-15', 'central_bank_peg')
       ON CONFLICT (tenant_id, from_currency, to_currency, rate_date) DO NOTHING`,
      [crypto.randomUUID(), SEED_IDS.TENANT_B],
    );
    await c.query(
      `INSERT INTO erp.exchange_rates (id, tenant_id, from_currency, to_currency, rate, rate_date, rate_source)
       VALUES ($1, $2, 'SAR', 'USD', 0.2666670000, '2026-12-15', 'central_bank_peg')
       ON CONFLICT (tenant_id, from_currency, to_currency, rate_date) DO NOTHING`,
      [crypto.randomUUID(), SEED_IDS.TENANT_B],
    );
  });
}
