export type Locale = 'en' | 'ar';

export type AuthAudience = 'provider' | 'tenant';

export type SubscriptionStatus =
  | 'trial'
  | 'pending_payment'
  | 'active'
  | 'past_due'
  | 'grace'
  | 'suspended'
  | 'canceled'
  | 'expired';

export type ModuleReadiness = 'not_started' | 'in_progress' | 'verified' | 'ready';
export type CommercialAvailability = 'unavailable' | 'preview' | 'ga';

export type SeatClass = 'internal_user' | 'employee_self_service' | 'portal_party';

export type ErrorCode =
  | 'UNAUTHENTICATED'
  | 'SESSION_REVOKED'
  | 'ACCESS_DENIED'
  | 'AUDIENCE_MISMATCH'
  | 'FEATURE_NOT_ENTITLED'
  | 'KILL_SWITCH_ACTIVE'
  | 'TENANT_SUSPENDED'
  | 'TENANT_INACTIVE'
  | 'QUOTA_EXCEEDED'
  | 'MODULE_DEPENDENCY_CONFLICT'
  | 'MODULE_UNAVAILABLE'
  | 'PERIOD_CLOSED'
  | 'APPROVAL_REQUIRED'
  | 'REVISION_CONFLICT'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR';

export type ProviderRoleKey =
  | 'provider_super_admin'
  | 'subscription_manager'
  | 'billing_operator'
  | 'billing_approver'
  | 'support_agent'
  | 'service_operator'
  | 'provider_auditor';

export type TenantRoleKey =
  | 'tenant_owner'
  | 'tenant_admin'
  | 'finance_manager'
  | 'accountant'
  | 'sales_crm'
  | 'buyer'
  | 'warehouse_staff'
  | 'hr_officer'
  | 'payroll_officer'
  | 'line_manager'
  | 'employee'
  | 'ops_specialist'
  | 'tenant_auditor'
  | 'portal_party';

export interface ApiErrorBody {
  code: ErrorCode;
  message: string;
  correlationId: string;
  details?: Record<string, unknown>;
}

export interface CapabilitiesResponse {
  user: {
    id: string;
    email: string;
    fullName: string;
    audience: AuthAudience;
  };
  tenant?: {
    id: string;
    code: string;
    name: string;
    status: SubscriptionStatus;
    planCode: string;
    entitlementRevision: number;
    readOnlyMode: boolean;
  };
  roles: string[];
  permissions: string[];
  entitledModules: string[];
  entitledFeatures: string[];
  quotas: Array<{
    resourceKey: string;
    limitValue: number;
    usedValue: number;
    reservedValue: number;
  }>;
  supportGrant?: {
    id: string;
    expiresAt: string;
    readOnly: boolean;
    reason: string;
  };
}

export const MODULE_CATALOGUE_DEFAULTS: Array<{
  moduleKey: string;
  nameEn: string;
  nameAr: string;
  dependencies: string[];
  readiness: ModuleReadiness;
  commercialAvailability: CommercialAvailability;
  targetRelease: string;
}> = [
  { moduleKey: 'M16', nameEn: 'Platform & Integrations', nameAr: 'المنصة والتكاملات', dependencies: [], readiness: 'in_progress', commercialAvailability: 'preview', targetRelease: 'Release A' },
  { moduleKey: 'M13', nameEn: 'Documents & Approvals', nameAr: 'المستندات والموافقات', dependencies: ['M16'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release A' },
  { moduleKey: 'M14', nameEn: 'BI & Reporting', nameAr: 'ذكاء الأعمال والتقارير', dependencies: ['M16'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release A' },
  { moduleKey: 'M01', nameEn: 'Finance & Accounting', nameAr: 'المالية والمحاسبة', dependencies: ['M16'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release A' },
  { moduleKey: 'M02', nameEn: 'CRM & Sales', nameAr: 'إدارة علاقات العملاء والمبيعات', dependencies: ['M16', 'M01', 'M04'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release A' },
  { moduleKey: 'M03', nameEn: 'Procurement', nameAr: 'المشتريات', dependencies: ['M16', 'M01', 'M04'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release A' },
  { moduleKey: 'M04', nameEn: 'Inventory & Warehouse', nameAr: 'المخزون والمستودعات', dependencies: ['M16', 'M01'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release A' },
  { moduleKey: 'M05', nameEn: 'Human Resources', nameAr: 'الموارد البشرية', dependencies: ['M16', 'M13'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release B' },
  { moduleKey: 'M07', nameEn: 'Projects & Services', nameAr: 'المشاريع والخدمات', dependencies: ['M16', 'M01', 'M05'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release B' },
  { moduleKey: 'M10', nameEn: 'Assets & Maintenance', nameAr: 'الأصول والصيانة', dependencies: ['M16', 'M01', 'M04'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release B' },
  { moduleKey: 'M12', nameEn: 'Commerce & Portals', nameAr: 'التجارة والبوابات', dependencies: ['M16', 'M02', 'M03'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release B' },
  { moduleKey: 'M06', nameEn: 'Payroll', nameAr: 'الرواتب', dependencies: ['M16', 'M05', 'M01'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release C' },
  { moduleKey: 'M08', nameEn: 'Retail & POS', nameAr: 'نقاط البيع والتجزئة', dependencies: ['M16', 'M04', 'M02', 'M01'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release C' },
  { moduleKey: 'M09', nameEn: 'Manufacturing', nameAr: 'التصنيع', dependencies: ['M16', 'M04', 'M03', 'M01'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release C' },
  { moduleKey: 'M11', nameEn: 'Quality Management', nameAr: 'إدارة الجودة', dependencies: ['M16', 'M04'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release C' },
  { moduleKey: 'M15', nameEn: 'Group & Enterprise', nameAr: 'المجموعة والمؤسسات', dependencies: ['M16', 'M01', 'M14'], readiness: 'not_started', commercialAvailability: 'unavailable', targetRelease: 'Release D' },
];
