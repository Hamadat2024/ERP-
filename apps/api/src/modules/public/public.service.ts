import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../../db/database.service';
import { DEFAULT_TENANT_ROLES, hashPassword } from '../../db/seed';
import { MODULE_CATALOGUE_DEFAULTS } from '@erp-plus/shared';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_PLANS = new Set(['starter', 'business', 'enterprise']);
const ALLOWED_INTERVALS = new Set(['monthly', 'annual']);
const ALLOWED_SIZES = new Set(['small', 'medium', 'enterprise']);

function slugifyCode(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return base || 'org';
}

export interface TrialRegistrationInput {
  fullName: string;
  workEmail: string;
  companyName: string;
  password: string;
  country: string;
  currency?: string;
  planCode?: string;
  billingInterval?: string;
  acceptedTerms: boolean;
  termsVersion?: string;
  locale?: string;
  website?: string; // anti-spam honeypot
}

export interface DemoRequestInput {
  fullName: string;
  workEmail: string;
  companyName: string;
  country: string;
  companySize: string;
  planCode?: string;
  billingInterval?: string;
  interestedModules?: string[];
  message?: string;
  phone?: string;
  locale?: string;
  sourceCta?: string;
  website?: string; // anti-spam honeypot
}

export interface ContactEnquiryInput {
  fullName: string;
  workEmail: string;
  companyName?: string;
  topic: string;
  message: string;
  locale?: string;
  website?: string; // anti-spam honeypot
}

@Injectable()
export class PublicService {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async getPublicCatalogue() {
    const pricingApproved = process.env.COMMERCIAL_PRICING_APPROVED === 'true';

    return this.db.withControlTx(async (c) => {
      const plansRes = await c.query<{
        code: string;
        name_en: string;
        name_ar: string;
        audience: string;
        trial_days: number;
        grace_days: number;
        included_modules: string[];
        quotas: Record<string, number>;
      }>(
        `SELECT p.code, p.name_en, p.name_ar, p.audience,
                pv.trial_days, pv.grace_days, pv.included_modules, pv.quotas
         FROM control.plans p
         JOIN control.plan_versions pv ON pv.plan_id = p.id AND pv.is_published = TRUE
         ORDER BY CASE p.code WHEN 'starter' THEN 1 WHEN 'business' THEN 2 ELSE 3 END`,
      );

      const modulesRes = await c.query<{
        module_key: string;
        name_en: string;
        name_ar: string;
        readiness: string;
        commercial_availability: string;
        target_release: string;
        requires_country_pack: boolean;
      }>(
        `SELECT module_key, name_en, name_ar, readiness, commercial_availability, target_release, requires_country_pack
         FROM control.modules
         ORDER BY module_key`,
      );

      return {
        operator: {
          name: 'Value Plus Ltd',
          statementEn: 'ERP+ is operated by Value Plus Ltd.',
          statementAr: 'تتولى شركة Value Plus Ltd تشغيل منصة ERP+.',
          website: 'https://www.valueplus-sd.com',
          email: 'info@valueplus-sd.com',
        },
        commercialPricingApproved: pricingApproved,
        plans: plansRes.rows.map((p) => ({
          code: p.code,
          nameEn: p.name_en,
          nameAr: p.name_ar,
          audience: p.audience,
          trialDays: p.trial_days,
          graceDays: p.grace_days,
          includedModules: p.included_modules,
          quotas: p.quotas,
          pricingMode: pricingApproved ? 'published' : 'contact_sales',
        })),
        modules:
          modulesRes.rows.length > 0
            ? modulesRes.rows.map((m) => ({
                moduleKey: m.module_key,
                nameEn: m.name_en,
                nameAr: m.name_ar,
                readiness: m.readiness,
                commercialAvailability: m.commercial_availability,
                targetRelease: m.target_release,
                requiresCountryPack: m.requires_country_pack,
              }))
            : MODULE_CATALOGUE_DEFAULTS.map((m) => ({
                moduleKey: m.moduleKey,
                nameEn: m.nameEn,
                nameAr: m.nameAr,
                readiness: m.readiness,
                commercialAvailability: m.commercialAvailability,
                targetRelease: m.targetRelease,
                requiresCountryPack: m.moduleKey === 'M06',
              })),
      };
    });
  }

  async registerTrial(input: TrialRegistrationInput, idempotencyKey?: string) {
    // Anti-spam honeypot check
    if (input.website && input.website.trim().length > 0) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Invalid submission.' });
    }

    const fullName = (input.fullName || '').trim();
    const workEmail = (input.workEmail || '').trim().toLowerCase();
    const companyName = (input.companyName || '').trim();
    const password = input.password || '';
    const country = (input.country || '').trim().toUpperCase().slice(0, 8);
    const currency = (input.currency || 'USD').trim().toUpperCase().slice(0, 8);
    const planCode = (input.planCode || 'starter').trim().toLowerCase();
    const billingInterval = (input.billingInterval || 'monthly').trim().toLowerCase();
    const termsVersion = (input.termsVersion || '2026-12').trim();

    if (fullName.length < 2 || fullName.length > 120) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Full name must be between 2 and 120 characters.' });
    }
    if (!EMAIL_RE.test(workEmail)) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'A valid work email is required.' });
    }
    if (companyName.length < 2 || companyName.length > 140) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Company name must be between 2 and 140 characters.' });
    }
    if (password.length < 8 || password.length > 128) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Password must be at least 8 characters.' });
    }
    if (!country || country.length < 2) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Country is required.' });
    }
    if (!ALLOWED_PLANS.has(planCode)) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Selected package must be starter, business, or enterprise.' });
    }
    if (!ALLOWED_INTERVALS.has(billingInterval)) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Billing period must be monthly or annual.' });
    }
    if (input.acceptedTerms !== true) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'You must accept the ERP+ Terms of Service and Privacy Policy.' });
    }

    const idemKey = (idempotencyKey || '').trim() || `trial-${crypto.randomUUID()}`;

    // Step 1: Control-plane provisioning (idempotent, matches ControlService.createTenant schema)
    const provisioned = await this.db.withControlTx(async (c) => {
      const existing = await c.query<{
        id: string;
        code: string;
        name: string;
        status: string;
      }>(
        `SELECT id, code, name, status FROM control.tenants WHERE onboarding_idempotency_key = $1 LIMIT 1`,
        [idemKey],
      );
      if (existing.rows.length > 0) {
        const row = existing.rows[0];
        return {
          alreadyProvisioned: true,
          tenantId: row.id,
          tenantCode: row.code,
          companyName: row.name,
          planCode,
          billingInterval,
          status: row.status,
          trialDays: 14,
          trialEndsAt: null as string | null,
          ownerEmail: workEmail,
          ownerId: null as string | null,
        };
      }

      const planRes = await c.query<{
        plan_version_id: string;
        trial_days: number;
        included_modules: string[];
        included_features: string[];
        quotas: Record<string, number>;
        amount: string;
      }>(
        `SELECT pv.id AS plan_version_id, pv.trial_days, pv.included_modules, pv.included_features, pv.quotas, pp.amount
         FROM control.plans p
         JOIN control.plan_versions pv ON pv.plan_id = p.id AND pv.is_published = TRUE
         JOIN control.plan_prices pp ON pp.plan_version_id = pv.id AND pp.billing_interval = $2
         WHERE p.code = $1
         ORDER BY pv.version_number DESC
         LIMIT 1`,
        [planCode, billingInterval],
      );
      if (planRes.rows.length === 0) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `Package "${planCode}" is not yet published in the catalogue.`,
        });
      }
      const pv = planRes.rows[0];

      const baseSlug = slugifyCode(companyName);
      const suffix = crypto.randomBytes(2).toString('hex');
      const tenantCode = `${baseSlug}-${suffix}`;
      const tenantId = crypto.randomUUID();
      const contractId = crypto.randomUUID();
      const trialDays = pv.trial_days || 14;
      const now = new Date();
      const trialEndsAt = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000).toISOString();

      await c.query(
        `INSERT INTO control.tenants
           (id, code, name, country_code, billing_currency, terms_version, onboarding_idempotency_key, status, entitlement_revision)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'trial', 1)`,
        [tenantId, tenantCode, companyName, country, currency, termsVersion, idemKey],
      );

      await c.query(
        `INSERT INTO control.contracts
           (id, tenant_id, plan_version_id, billing_currency, billing_interval, contracted_price, status, trial_ends_at, current_period_start, current_period_end, revision)
         VALUES ($1, $2, $3, $4, $5, $6, 'trial', $7, $8, $7, 1)`,
        [contractId, tenantId, pv.plan_version_id, currency, billingInterval, pv.amount, trialEndsAt, now.toISOString()],
      );

      await c.query(
        `INSERT INTO control.subscription_states (id, tenant_id, contract_id, previous_state, new_state, reason)
         VALUES ($1, $2, $3, NULL, 'trial', $4)`,
        [crypto.randomUUID(), tenantId, contractId, `Self-service trial registration (terms ${termsVersion})`],
      );

      await c.query(
        `INSERT INTO control.entitlement_snapshots (id, tenant_id, source_contract_id, revision, modules, features)
         VALUES ($1, $2, $3, 1, $4::jsonb, $5::jsonb)`,
        [crypto.randomUUID(), tenantId, contractId, JSON.stringify(pv.included_modules), JSON.stringify(pv.included_features)],
      );

      const quotas = pv.quotas || { internal_user: 5, legal_entity: 1, branch: 1, storage_gb: 10 };
      for (const [resourceKey, limitVal] of Object.entries(quotas)) {
        const usedVal = resourceKey === 'internal_user' || resourceKey === 'legal_entity' || resourceKey === 'branch' ? 1 : 0;
        await c.query(
          `INSERT INTO control.quota_buckets (tenant_id, resource_key, limit_value, used_value, reserved_value)
           VALUES ($1, $2, $3, $4, 0)
           ON CONFLICT (tenant_id, resource_key) DO NOTHING`,
          [tenantId, resourceKey, Number(limitVal), usedVal],
        );
      }

      // Create or reuse owner user
      const existingUser = await c.query<{ id: string }>(
        `SELECT id FROM control.users WHERE LOWER(email) = $1 LIMIT 1`,
        [workEmail],
      );
      let ownerId: string;
      if (existingUser.rows.length > 0) {
        ownerId = existingUser.rows[0].id;
      } else {
        ownerId = crypto.randomUUID();
        await c.query(
          `INSERT INTO control.users (id, email, full_name, password_hash, status)
           VALUES ($1, $2, $3, $4, 'active')`,
          [ownerId, workEmail, fullName, hashPassword(password)],
        );
      }

      return {
        alreadyProvisioned: false,
        tenantId,
        tenantCode,
        companyName,
        planCode,
        billingInterval,
        status: 'trial',
        trialDays,
        trialEndsAt,
        ownerEmail: workEmail,
        ownerId,
      };
    });

    // Step 2: Provision initial tenant-plane legal entity, branch, roles & owner membership under RLS
    if (!provisioned.alreadyProvisioned && provisioned.ownerId) {
      await this.db.withTenantTx(provisioned.tenantId, async (t) => {
        const entityId = crypto.randomUUID();
        const branchId = crypto.randomUUID();
        await t.query(
          `INSERT INTO erp.legal_entities (id, tenant_id, code, name_en, name_ar, country_code, functional_currency)
           VALUES ($1, $2, 'HQ', $3, $3, $4, $5)`,
          [entityId, provisioned.tenantId, companyName, country, currency],
        );
        await t.query(
          `INSERT INTO erp.branches (id, tenant_id, legal_entity_id, code, name_en, name_ar)
           VALUES ($1, $2, $3, 'MAIN', 'Main Branch', 'الفرع الرئيسي')`,
          [branchId, provisioned.tenantId, entityId],
        );
        let ownerRoleId = '';
        for (const role of DEFAULT_TENANT_ROLES) {
          const rid = crypto.randomUUID();
          await t.query(
            `INSERT INTO erp.tenant_roles (id, tenant_id, role_key, name_en, name_ar, is_system, permissions)
             VALUES ($1, $2, $3, $4, $5, TRUE, $6::jsonb)`,
            [rid, provisioned.tenantId, role.roleKey, role.nameEn, role.nameAr, JSON.stringify(role.permissions)],
          );
          if (role.roleKey === 'tenant_owner') ownerRoleId = rid;
        }
        await t.query(
          `INSERT INTO erp.tenant_memberships (id, tenant_id, user_id, role_id, seat_class, status)
           VALUES ($1, $2, $3, $4, 'internal_user', 'active')`,
          [crypto.randomUUID(), provisioned.tenantId, provisioned.ownerId, ownerRoleId],
        );
      });
    }

    return {
      status: 'provisioned',
      tenantCode: provisioned.tenantCode,
      companyName: provisioned.companyName,
      planCode: provisioned.planCode,
      billingInterval: provisioned.billingInterval,
      subscriptionStatus: provisioned.status,
      trialDays: provisioned.trialDays,
      trialEndsAt: provisioned.trialEndsAt,
      ownerEmail: provisioned.ownerEmail,
      signInUrl: '/app',
      nextSteps: [
        'Sign in at /app using your work email, password, and workspace code.',
        'Configure your organisation entities, branches, and team roles.',
        'Import opening master data using guided validation templates.',
      ],
    };
  }

  async createDemoRequest(input: DemoRequestInput, idempotencyKey?: string) {
    if (input.website && input.website.trim().length > 0) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Invalid submission.' });
    }

    const fullName = (input.fullName || '').trim();
    const workEmail = (input.workEmail || '').trim().toLowerCase();
    const companyName = (input.companyName || '').trim();
    const country = (input.country || '').trim();
    const companySize = (input.companySize || '').trim().toLowerCase();
    const planCode = input.planCode ? input.planCode.trim().toLowerCase() : null;
    const billingInterval = input.billingInterval ? input.billingInterval.trim().toLowerCase() : null;
    const interestedModules = Array.isArray(input.interestedModules)
      ? input.interestedModules.map((m) => String(m).trim()).filter(Boolean).slice(0, 20)
      : [];
    const message = input.message ? input.message.trim().slice(0, 2000) : null;
    const phone = input.phone ? input.phone.trim().slice(0, 40) : null;
    const locale = input.locale === 'ar' ? 'ar' : 'en';
    const sourceCta = input.sourceCta ? input.sourceCta.trim().slice(0, 80) : null;

    if (fullName.length < 2 || fullName.length > 120) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Full name is required (2-120 characters).' });
    }
    if (!EMAIL_RE.test(workEmail)) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'A valid work email is required.' });
    }
    if (companyName.length < 2 || companyName.length > 140) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Company name is required.' });
    }
    if (country.length < 2 || country.length > 80) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Country is required.' });
    }
    if (!ALLOWED_SIZES.has(companySize)) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Company size must be small, medium, or enterprise.' });
    }
    if (planCode && !ALLOWED_PLANS.has(planCode)) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Invalid package selection.' });
    }

    const idemKey = (idempotencyKey || '').trim() || null;
    const notificationRecipient = process.env.ENQUIRY_NOTIFICATION_EMAIL || 'info@valueplus-sd.com';
    const emailDeliveryConfigured = Boolean(process.env.SMTP_HOST || process.env.RESEND_API_KEY);

    return this.db.withControlTx(async (c) => {
      if (idemKey) {
        const existing = await c.query<{ id: string; created_at: string; plan_code: string | null }>(
          `SELECT id, created_at, plan_code FROM control.demo_requests WHERE idempotency_key = $1 LIMIT 1`,
          [idemKey],
        );
        if (existing.rows.length > 0) {
          return {
            referenceId: existing.rows[0].id,
            status: 'enquiry_saved',
            appointmentConfirmed: false,
            planCode: existing.rows[0].plan_code,
            receivedAt: existing.rows[0].created_at,
            notificationRouting: {
              recipient: notificationRecipient,
              emailDeliveryConfigured,
            },
            notice:
              'Your demo enquiry has been saved. A Value Plus Ltd consultant will contact you to schedule a confirmed session.',
          };
        }
      }

      const id = crypto.randomUUID();
      const res = await c.query<{ created_at: string }>(
        `INSERT INTO control.demo_requests
           (id, full_name, work_email, company_name, country, company_size, plan_code, billing_interval,
            interested_modules, message, phone, locale, source_cta, idempotency_key, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14, 'received')
         RETURNING created_at`,
        [
          id,
          fullName,
          workEmail,
          companyName,
          country,
          companySize,
          planCode,
          billingInterval,
          JSON.stringify(interestedModules),
          message,
          phone,
          locale,
          sourceCta,
          idemKey,
        ],
      );

      return {
        referenceId: id,
        status: 'enquiry_saved',
        appointmentConfirmed: false,
        planCode,
        receivedAt: res.rows[0].created_at,
        notificationRouting: {
          recipient: notificationRecipient,
          emailDeliveryConfigured,
        },
        notice:
          'Your demo enquiry has been saved. A Value Plus Ltd consultant will contact you to schedule a confirmed session.',
      };
    });
  }

  async createContactEnquiry(input: ContactEnquiryInput, idempotencyKey?: string) {
    if (input.website && input.website.trim().length > 0) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Invalid submission.' });
    }

    const fullName = (input.fullName || '').trim();
    const workEmail = (input.workEmail || '').trim().toLowerCase();
    const companyName = input.companyName ? input.companyName.trim().slice(0, 140) : null;
    const topic = (input.topic || '').trim().slice(0, 120);
    const message = (input.message || '').trim().slice(0, 2000);
    const locale = input.locale === 'ar' ? 'ar' : 'en';

    if (fullName.length < 2 || fullName.length > 120) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Full name is required.' });
    }
    if (!EMAIL_RE.test(workEmail)) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'A valid work email is required.' });
    }
    if (topic.length < 2) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Topic is required.' });
    }
    if (message.length < 10) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Please provide at least 10 characters in your message.' });
    }

    const idemKey = (idempotencyKey || '').trim() || null;
    const notificationRecipient = process.env.ENQUIRY_NOTIFICATION_EMAIL || 'info@valueplus-sd.com';
    const emailDeliveryConfigured = Boolean(process.env.SMTP_HOST || process.env.RESEND_API_KEY);

    return this.db.withControlTx(async (c) => {
      if (idemKey) {
        const existing = await c.query<{ id: string; created_at: string }>(
          `SELECT id, created_at FROM control.contact_enquiries WHERE idempotency_key = $1 LIMIT 1`,
          [idemKey],
        );
        if (existing.rows.length > 0) {
          return {
            referenceId: existing.rows[0].id,
            status: 'enquiry_saved',
            appointmentConfirmed: false,
            receivedAt: existing.rows[0].created_at,
            notificationRouting: {
              recipient: notificationRecipient,
              emailDeliveryConfigured,
            },
            notice: 'Your enquiry has been saved for Value Plus Ltd (info@valueplus-sd.com).',
          };
        }
      }

      const id = crypto.randomUUID();
      const res = await c.query<{ created_at: string }>(
        `INSERT INTO control.contact_enquiries (id, full_name, work_email, company_name, topic, message, locale, idempotency_key, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'received')
         RETURNING created_at`,
        [id, fullName, workEmail, companyName, topic, message, locale, idemKey],
      );

      return {
        referenceId: id,
        status: 'enquiry_saved',
        appointmentConfirmed: false,
        receivedAt: res.rows[0].created_at,
        notificationRouting: {
          recipient: notificationRecipient,
          emailDeliveryConfigured,
        },
        notice: 'Your enquiry has been saved for Value Plus Ltd (info@valueplus-sd.com).',
      };
    });
  }
}
