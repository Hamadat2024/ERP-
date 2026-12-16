'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Locale } from '@erp-plus/shared';
import { ErpPlusLogo } from '@/components/ErpPlusLogo';
import {
  HOMEPAGE_FAQS,
  HOMEPAGE_PACKAGES,
  INTEGRATIONS_REGISTRY,
  ModuleGroupKey,
  SITE_CONFIG,
  UI_COPY,
  pickText,
} from '@/content/homepage';
import {
  ConsentState,
  getAnalyticsConsent,
  setAnalyticsConsent,
  trackConversionEvent,
} from '@/lib/analytics';
import { SiteHeader } from './SiteHeader';
import { ModuleExplorer } from './ModuleExplorer';
import { WorkflowExplorer } from './WorkflowExplorer';
import { ConversionModals, ModalMode } from './ConversionModals';

// Lazy-load heavier interactive product preview after initial hero render
const InteractivePreview = dynamic(
  () => import('./InteractivePreview').then((m) => m.InteractivePreview),
  {
    ssr: false,
    loading: () => (
      <div className="hp-preview-card" style={{ minHeight: 360, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--hp-muted)' }}>
        Loading interactive product preview…
      </div>
    ),
  },
);

export function HomepageClient() {
  const [locale, setLocale] = useState<Locale>('en');
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'annual'>('monthly');
  const [activeModuleGroup, setActiveModuleGroup] = useState<ModuleGroupKey | 'all'>('all');
  const [openFaqId, setOpenFaqId] = useState<string>('what-is');
  const [consent, setConsent] = useState<ConsentState>('accepted');

  // Conversion modal state
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [selectedPlan, setSelectedPlan] = useState<'starter' | 'business' | 'enterprise'>('starter');
  const [selectedModules, setSelectedModules] = useState<string[]>(['M01', 'M02', 'M04']);
  const [sourceCta, setSourceCta] = useState<string>('hero_trial');

  const t = UI_COPY[locale];
  const isAr = locale === 'ar';
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  useEffect(() => {
    setConsent(getAnalyticsConsent());
  }, []);

  function openTrialModal(plan: 'starter' | 'business' | 'enterprise' = 'starter', source = 'hero_trial') {
    setSelectedPlan(plan);
    setSourceCta(source);
    setModalMode('trial');
    trackConversionEvent('trial_cta_selected', { planCode: plan, source, locale });
  }

  function openDemoModal(
    plan: 'starter' | 'business' | 'enterprise' = 'business',
    source = 'hero_demo',
    modules: string[] = ['M01', 'M02', 'M04'],
  ) {
    setSelectedPlan(plan);
    setSelectedModules(modules);
    setSourceCta(source);
    setModalMode('demo');
    trackConversionEvent('demo_cta_selected', { planCode: plan, source, locale });
  }

  function openContactModal() {
    setSourceCta('contact');
    setModalMode('contact');
  }

  const integrationGroups: Array<keyof typeof t.integrations.groups> = [
    'payments',
    'banks',
    'commerce',
    'messaging',
    'payroll_statutory',
    'apis',
  ];

  return (
    <div id="top" className="hp-root" dir={isAr ? 'rtl' : 'ltr'}>
      <a href="#main-content" className="hp-skip-link">
        {t.skipToContent}
      </a>

      <SiteHeader
        locale={locale}
        onToggleLocale={() => setLocale((cur) => (cur === 'en' ? 'ar' : 'en'))}
        onOpenTrial={(plan, src) => openTrialModal(plan || 'starter', src || 'header_trial')}
        onOpenDemo={(plan, src) => openDemoModal(plan || 'business', src || 'header_demo')}
        onOpenContact={openContactModal}
        onSelectModuleGroup={(g) => setActiveModuleGroup(g)}
      />

      <main id="main-content">
        {/* 3. HERO SECTION */}
        <section className="hp-hero" aria-labelledby="hero-heading">
          <div className="hp-container hp-hero-grid">
            <div>
              <div className="hp-owner-pill">
                <span className="hp-owner-dot" aria-hidden="true" />
                <span>{t.hero.ownershipBadge}</span>
              </div>
              <h1 id="hero-heading" className="hp-h1">
                {t.hero.headline}
              </h1>
              <p className="hp-lead">{t.hero.supporting}</p>

              <div className="hp-cta-row">
                <button
                  type="button"
                  className="hp-btn hp-btn-lg hp-btn-primary"
                  onClick={() => openTrialModal('starter', 'hero_trial')}
                >
                  {t.hero.primaryCta}
                </button>
                <button
                  type="button"
                  className="hp-btn hp-btn-lg hp-btn-outline"
                  onClick={() => openDemoModal('business', 'hero_demo')}
                >
                  {t.hero.secondaryCta}
                </button>
              </div>

              <div className="hp-benefits-row">
                {[t.hero.benefit1, t.hero.benefit2, t.hero.benefit3].map((b, i) => (
                  <div key={i} className="hp-benefit-item">
                    <span className="hp-benefit-check" aria-hidden="true">✓</span>
                    <span>{b}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Hero Desktop + Mobile Product Preview */}
            <div className="hp-hero-visual">
              <div className="hp-mockup-frame">
                <div className="hp-mockup-chrome">
                  <div className="hp-mockup-dots" aria-hidden="true">
                    <span /><span /><span />
                  </div>
                  <span>{isAr ? 'مساحة عمل ERP+ — شركة النور للتجارة' : 'ERP+ Workspace — Al-Noor Trading Co.'}</span>
                  <span className="hp-badge hp-badge-ok" style={{ fontSize: '0.68rem' }}>
                    {isAr ? 'بيانات عينة' : 'Demo Preview'}
                  </span>
                </div>
                <div className="hp-mockup-body">
                  <div className="hp-kpi-strip">
                    <div className="hp-kpi-box">
                      <div className="hp-kpi-label">{isAr ? 'الأستاذ العام' : 'General Ledger'}</div>
                      <div className="hp-kpi-value">$148,400</div>
                      <div className="hp-kpi-meta">{isAr ? 'متوازن · 0 فروقات' : 'Balanced · 0 Variance'}</div>
                    </div>
                    <div className="hp-kpi-box">
                      <div className="hp-kpi-label">{isAr ? 'قيمة المخزون' : 'Inventory Value'}</div>
                      <div className="hp-kpi-value">$112,600</div>
                      <div className="hp-kpi-meta">{isAr ? 'متوسط مرجح' : 'Weighted Avg Cost'}</div>
                    </div>
                    <div className="hp-kpi-box">
                      <div className="hp-kpi-label">{isAr ? 'الوحدات المفعّلة' : 'Active Modules'}</div>
                      <div className="hp-kpi-value">11 / 16</div>
                      <div className="hp-kpi-meta">{isAr ? 'باقة الأعمال' : 'Business Package'}</div>
                    </div>
                  </div>

                  <div className="hp-mockup-split">
                    <div className="hp-mini-panel">
                      <div className="hp-mini-panel-title">
                        <span>{isAr ? 'سير العمل المترابط' : 'Connected Cash & Stock Flow'}</span>
                        <span style={{ color: 'var(--hp-teal-dark)' }}>M01 · M02 · M04</span>
                      </div>
                      <svg viewBox="0 0 260 88" width="100%" height="88" role="img" aria-label={isAr ? 'رسم توضيحي للتدفقات' : 'Illustrative revenue and inventory trend chart'}>
                        <rect x="0" y="0" width="260" height="88" rx="8" fill="#F6F8FB" />
                        <rect x="20" y="42" width="24" height="34" rx="4" fill="#142B45" />
                        <rect x="60" y="30" width="24" height="46" rx="4" fill="#16B8A6" />
                        <rect x="100" y="36" width="24" height="40" rx="4" fill="#7565D8" />
                        <rect x="140" y="20" width="24" height="56" rx="4" fill="#142B45" />
                        <rect x="180" y="14" width="24" height="62" rx="4" fill="#16B8A6" />
                        <rect x="220" y="24" width="24" height="52" rx="4" fill="#7565D8" />
                      </svg>
                    </div>
                    <div className="hp-mini-panel">
                      <div className="hp-mini-panel-title">
                        <span>{isAr ? 'موافقات معلقة' : 'Pending Approvals'}</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.78rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                          <span>PO-2026-0194</span>
                          <span className="hp-badge hp-badge-warn">{isAr ? 'مراجعة' : 'Review'}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                          <span>PR-2026-12</span>
                          <span className="hp-badge hp-badge-violet">{isAr ? 'اعتماد مزدوج' : 'Dual Auth'}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                          <span>SO-2026-0418</span>
                          <span className="hp-badge hp-badge-ok">{isAr ? 'مرحّل' : 'Posted'}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Compact Mobile Companion Bar */}
              <div className="hp-mobile-float">
                <div>
                  <strong style={{ display: 'block', fontSize: '0.84rem' }}>
                    {isAr ? 'تجربة متجاوبة للجوال والويب' : 'Desktop & Mobile Ready Workspace'}
                  </strong>
                  <span style={{ color: '#C7D7E8', fontSize: '0.78rem' }}>
                    {isAr ? 'موافقات فورية وبوابات العملاء والموظفين من أي جهاز' : 'Approvals, dashboards, and self-service portals on any screen'}
                  </span>
                </div>
                <a href="#preview" className="hp-btn hp-btn-sm hp-btn-primary">
                  {isAr ? 'جرب المعاينة' : 'Explore Demo'}
                </a>
              </div>
              <p className="hp-preview-caption">{t.hero.previewNote}</p>
            </div>
          </div>
        </section>

        {/* 4. INTERACTIVE PRODUCT PREVIEW */}
        <section id="preview" className="hp-section hp-section-alt" aria-labelledby="preview-heading">
          <div className="hp-container">
            <div className="hp-section-head">
              <span className="hp-eyebrow">{t.preview.eyebrow}</span>
              <h2 id="preview-heading" className="hp-h2">{t.preview.title}</h2>
              <p className="hp-lead">{t.preview.subtitle}</p>
            </div>
            <InteractivePreview locale={locale} />
          </div>
        </section>

        {/* 5. BUSINESS VALUE SECTION */}
        <section className="hp-section" aria-labelledby="value-heading">
          <div className="hp-container">
            <div className="hp-section-head">
              <span className="hp-eyebrow">{t.value.eyebrow}</span>
              <h2 id="value-heading" className="hp-h2">{t.value.title}</h2>
              <p className="hp-lead">{t.value.subtitle}</p>
            </div>
            <div className="hp-grid-3">
              {t.value.items.map((item, idx) => (
                <article key={idx} className="hp-card">
                  <div className={`hp-icon-box ${idx % 2 === 1 ? 'hp-icon-box-violet' : ''}`} aria-hidden="true">
                    <strong>0{idx + 1}</strong>
                  </div>
                  <h3 className="hp-h3">{item.title}</h3>
                  <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--hp-muted)' }}>{item.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 6. COMPREHENSIVE MODULES SECTION */}
        <section id="modules" className="hp-section hp-section-alt" aria-labelledby="modules-heading">
          <div className="hp-container">
            <div className="hp-section-head">
              <span className="hp-eyebrow">{t.modules.eyebrow}</span>
              <h2 id="modules-heading" className="hp-h2">{t.modules.title}</h2>
              <p className="hp-lead">{t.modules.subtitle}</p>
            </div>
            <ModuleExplorer
              locale={locale}
              activeGroup={activeModuleGroup}
              onSelectGroup={setActiveModuleGroup}
              onRequestModuleDemo={(modKey) => openDemoModal('business', `module_${modKey}`, [modKey])}
            />
          </div>
        </section>

        {/* 7. SOLUTIONS BY BUSINESS SIZE */}
        <section id="solutions" className="hp-section" aria-labelledby="solutions-heading">
          <div className="hp-container">
            <div className="hp-section-head hp-section-head-center">
              <span className="hp-eyebrow">{t.solutions.eyebrow}</span>
              <h2 id="solutions-heading" className="hp-h2">{t.solutions.title}</h2>
              <p className="hp-lead">{t.solutions.subtitle}</p>
            </div>
            <div className="hp-grid-3">
              {t.solutions.items.map((sol) => (
                <article
                  key={sol.id}
                  className={`hp-card ${sol.planCode === 'business' ? 'hp-card-highlight' : ''}`}
                >
                  <span className="hp-badge hp-badge-violet" style={{ alignSelf: 'flex-start' }}>
                    {sol.subtitle}
                  </span>
                  <h3 className="hp-h3" style={{ fontSize: '1.3rem' }}>{sol.title}</h3>
                  <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--hp-muted)' }}>{sol.desc}</p>
                  <ul className="hp-list-clean" style={{ marginBlock: 8 }}>
                    {sol.highlights.map((h, idx) => (
                      <li key={idx}>{h}</li>
                    ))}
                  </ul>
                  <div style={{ marginTop: 'auto', paddingTop: 12 }}>
                    <button
                      type="button"
                      className={`hp-btn ${sol.planCode === 'business' ? 'hp-btn-primary' : 'hp-btn-navy'}`}
                      style={{ width: '100%' }}
                      onClick={() => {
                        trackConversionEvent('plan_selected', { planCode: sol.planCode, source: `solution_${sol.id}`, locale });
                        if (sol.action === 'trial') {
                          openTrialModal(sol.planCode, `solution_${sol.id}`);
                        } else {
                          openDemoModal(sol.planCode, `solution_${sol.id}`, ['M01', 'M04', 'M15']);
                        }
                      }}
                    >
                      {sol.cta}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 8. CONNECTED BUSINESS WORKFLOWS */}
        <section id="workflows" className="hp-section hp-section-alt" aria-labelledby="workflows-heading">
          <div className="hp-container">
            <div className="hp-section-head">
              <span className="hp-eyebrow">{t.workflows.eyebrow}</span>
              <h2 id="workflows-heading" className="hp-h2">{t.workflows.title}</h2>
              <p className="hp-lead">{t.workflows.subtitle}</p>
            </div>
            <WorkflowExplorer locale={locale} />
          </div>
        </section>

        {/* 9. PACKAGES AND PRICING */}
        <section id="pricing" className="hp-section" aria-labelledby="pricing-heading">
          <div className="hp-container">
            <div className="hp-section-head hp-section-head-center">
              <span className="hp-eyebrow">{t.pricing.eyebrow}</span>
              <h2 id="pricing-heading" className="hp-h2">{t.pricing.title}</h2>
              <p className="hp-lead">{t.pricing.subtitle}</p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <div className="hp-billing-toggle" role="group" aria-label={isAr ? 'دورة الفوترة' : 'Billing Period'}>
                <button
                  type="button"
                  aria-pressed={billingInterval === 'monthly'}
                  onClick={() => setBillingInterval('monthly')}
                >
                  {t.pricing.monthly}
                </button>
                <button
                  type="button"
                  aria-pressed={billingInterval === 'annual'}
                  onClick={() => setBillingInterval('annual')}
                >
                  {t.pricing.annual}
                </button>
              </div>
            </div>

            <div className="hp-grid-3">
              {HOMEPAGE_PACKAGES.map((pkg) => (
                <article
                  key={pkg.code}
                  className={`hp-card ${pkg.highlighted ? 'hp-card-highlight' : ''}`}
                >
                  <div>
                    <span className="hp-badge hp-badge-neutral">{pickText(pkg.audience, locale)}</span>
                    <h3 className="hp-h3" style={{ fontSize: '1.45rem', marginTop: 10 }}>
                      {pickText(pkg.name, locale)}
                    </h3>
                    <p style={{ margin: '0 0 12px', fontSize: '0.9rem', color: 'var(--hp-muted)' }}>
                      {pickText(pkg.summary, locale)}
                    </p>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--hp-navy)' }}>
                      {t.pricing.contactSales}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--hp-muted)' }}>
                      {pickText(pkg.billingPeriods, locale)}
                    </div>
                  </div>

                  <div className="hp-quota-table">
                    <div className="hp-quota-row">
                      <span>{t.pricing.usersLabel}</span>
                      <strong>{pkg.quotas.internalUsers}</strong>
                    </div>
                    <div className="hp-quota-row">
                      <span>{t.pricing.essLabel}</span>
                      <strong>{pkg.quotas.essSeats}</strong>
                    </div>
                    <div className="hp-quota-row">
                      <span>{t.pricing.portalLabel}</span>
                      <strong>{pkg.quotas.portalSeats}</strong>
                    </div>
                    <div className="hp-quota-row">
                      <span>{t.pricing.entitiesLabel}</span>
                      <strong>{pkg.quotas.legalEntities}</strong>
                    </div>
                    <div className="hp-quota-row">
                      <span>{t.pricing.branchesLabel}</span>
                      <strong>{pkg.quotas.branches}</strong>
                    </div>
                    <div className="hp-quota-row">
                      <span>{t.pricing.storageLabel}</span>
                      <strong>{pkg.quotas.storageGb} GB</strong>
                    </div>
                    <div className="hp-quota-row">
                      <span>{t.pricing.trialLabel}</span>
                      <strong>{pkg.trialDays} {t.pricing.daysUnit}</strong>
                    </div>
                  </div>

                  <div style={{ fontSize: '0.84rem', color: 'var(--hp-muted)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div>
                      <strong style={{ color: 'var(--hp-navy)' }}>{t.pricing.modulesLabel}:</strong>{' '}
                      {pkg.includedModules.join(', ')}
                    </div>
                    <div>
                      <strong style={{ color: 'var(--hp-navy)' }}>{t.pricing.addonsLabel}:</strong>{' '}
                      {pickText(pkg.addons, locale)}
                    </div>
                    <div>
                      <strong style={{ color: 'var(--hp-navy)' }}>{t.pricing.supportLabel}:</strong>{' '}
                      {pickText(pkg.support, locale)}
                    </div>
                  </div>

                  <div style={{ marginTop: 'auto', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <button
                      type="button"
                      className={`hp-btn ${pkg.highlighted ? 'hp-btn-primary' : 'hp-btn-navy'}`}
                      onClick={() => {
                        trackConversionEvent('plan_selected', { planCode: pkg.code, billingInterval, locale });
                        if (pkg.ctaAction === 'trial') {
                          openTrialModal(pkg.code, `pricing_${pkg.code}`);
                        } else {
                          openDemoModal(pkg.code, `pricing_${pkg.code}`, pkg.includedModules.slice(0, 6));
                        }
                      }}
                    >
                      {pickText(pkg.ctaLabel, locale)}
                    </button>
                    {pkg.ctaAction === 'trial' && (
                      <button
                        type="button"
                        className="hp-btn hp-btn-sm hp-btn-outline"
                        onClick={() => openDemoModal(pkg.code, `pricing_quote_${pkg.code}`, pkg.includedModules.slice(0, 6))}
                      >
                        {t.pricing.contactSales}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>

            <p style={{ textAlign: 'center', fontSize: '0.86rem', color: 'var(--hp-muted)', maxWidth: 820, margin: '24px auto 0' }}>
              {t.pricing.pricingPolicyNote}
            </p>
          </div>
        </section>

        {/* 10. MODULAR SUBSCRIPTIONS & ACCOUNT CONTROL */}
        <section className="hp-section hp-section-alt" aria-labelledby="subscriptions-heading">
          <div className="hp-container">
            <div className="hp-grid-2" style={{ alignItems: 'center' }}>
              <div>
                <span className="hp-eyebrow">{t.subscriptions.eyebrow}</span>
                <h2 id="subscriptions-heading" className="hp-h2">{t.subscriptions.title}</h2>
                <p className="hp-lead" style={{ marginBottom: 20 }}>{t.subscriptions.subtitle}</p>
                <ul className="hp-list-clean">
                  {t.subscriptions.points.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>
              <div className="hp-card" style={{ background: 'var(--hp-navy)', color: '#FFFFFF', border: 'none' }}>
                <span className="hp-badge" style={{ background: 'rgba(22,184,166,0.2)', color: '#6CE5D7', alignSelf: 'flex-start' }}>
                  {isAr ? 'سياسة حفظ البيانات والاشتراك' : 'Subscription & Data Preservation Policy'}
                </span>
                <h3 className="hp-h3" style={{ color: '#FFFFFF', fontSize: '1.25rem' }}>
                  {isAr ? 'سجلاتك التاريخية محفوظة دائماً' : 'Your Historical Records Stay Protected'}
                </h3>
                <p style={{ margin: 0, color: '#D2DFEC', lineHeight: 1.65 }}>
                  {t.subscriptions.policyBox}
                </p>
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="hp-btn hp-btn-primary"
                    onClick={() => openTrialModal('business', 'subscription_control')}
                  >
                    {t.hero.primaryCta}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 11. CUSTOMER, SUPPLIER & EMPLOYEE PORTALS */}
        <section id="portals" className="hp-section" aria-labelledby="portals-heading">
          <div className="hp-container">
            <div className="hp-section-head">
              <span className="hp-eyebrow">{t.portals.eyebrow}</span>
              <h2 id="portals-heading" className="hp-h2">{t.portals.title}</h2>
              <p className="hp-lead">{t.portals.subtitle}</p>
            </div>
            <div className="hp-grid-3">
              {t.portals.cards.map((card) => (
                <article key={card.id} className="hp-card">
                  <span className="hp-badge hp-badge-ok" style={{ alignSelf: 'flex-start' }}>{card.badge}</span>
                  <h3 className="hp-h3">{card.title}</h3>
                  <ul className="hp-list-clean">
                    {card.items.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                  <div className="hp-mini-panel" style={{ marginTop: 'auto', background: 'var(--hp-bg)' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--hp-navy)' }}>{card.sampleHeader}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--hp-muted)', marginTop: 4 }}>{card.sampleDetail}</div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 12. SECURITY & BUSINESS CONTROLS */}
        <section id="security" className="hp-section hp-section-navy" aria-labelledby="security-heading">
          <div className="hp-container">
            <div className="hp-section-head">
              <span className="hp-eyebrow">{t.security.eyebrow}</span>
              <h2 id="security-heading" className="hp-h2">{t.security.title}</h2>
              <p className="hp-lead">{t.security.subtitle}</p>
            </div>
            <div className="hp-grid-3">
              {t.security.items.map((sec, idx) => (
                <article
                  key={idx}
                  className="hp-card"
                  style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.14)', color: '#FFFFFF' }}
                >
                  <h3 className="hp-h3" style={{ color: '#6CE5D7' }}>{sec.title}</h3>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: '#D2DFEC' }}>{sec.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 13. INTEGRATIONS */}
        <section id="integrations" className="hp-section hp-section-alt" aria-labelledby="integrations-heading">
          <div className="hp-container">
            <div className="hp-section-head">
              <span className="hp-eyebrow">{t.integrations.eyebrow}</span>
              <h2 id="integrations-heading" className="hp-h2">{t.integrations.title}</h2>
              <p className="hp-lead">{t.integrations.subtitle}</p>
            </div>

            <div className="hp-grid-2">
              {integrationGroups.map((grp) => {
                const items = INTEGRATIONS_REGISTRY.filter((i) => i.group === grp);
                return (
                  <div key={grp} className="hp-card">
                    <h3 className="hp-h3" style={{ borderBottom: '1px solid var(--hp-border)', paddingBottom: 10 }}>
                      {t.integrations.groups[grp]}
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      {items.map((item) => (
                        <div key={item.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '0.94rem', color: 'var(--hp-navy)' }}>
                              {pickText(item.name, locale)}
                            </strong>
                            <span
                              className={`hp-badge ${
                                item.status === 'available'
                                  ? 'hp-badge-ok'
                                  : item.status === 'requires_config'
                                  ? 'hp-badge-warn'
                                  : 'hp-badge-neutral'
                              }`}
                            >
                              {t.integrations.statusLabels[item.status]}
                            </span>
                          </div>
                          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--hp-muted)' }}>
                            {pickText(item.description, locale)}
                          </p>
                        </div>
                      ))}
                    </div>
                    <div style={{ marginTop: 'auto', paddingTop: 10 }}>
                      <button
                        type="button"
                        className="hp-btn hp-btn-sm hp-btn-outline"
                        onClick={() => openDemoModal('business', `integration_${grp}`)}
                      >
                        {t.integrations.enquireBtn}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 14. ONBOARDING & IMPLEMENTATION */}
        <section id="onboarding" className="hp-section" aria-labelledby="onboarding-heading">
          <div className="hp-container">
            <div className="hp-section-head">
              <span className="hp-eyebrow">{t.onboarding.eyebrow}</span>
              <h2 id="onboarding-heading" className="hp-h2">{t.onboarding.title}</h2>
              <p className="hp-lead">{t.onboarding.subtitle}</p>
            </div>
            <ol className="hp-timeline" style={{ listStyle: 'none', padding: 0, margin: '0 0 28px' }}>
              {t.onboarding.steps.map((step) => (
                <li key={step.num} className="hp-card">
                  <span className="hp-step-num">{step.num}</span>
                  <h3 className="hp-h3">{step.title}</h3>
                  <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--hp-muted)' }}>{step.desc}</p>
                </li>
              ))}
            </ol>
            <button
              type="button"
              className="hp-btn hp-btn-navy"
              onClick={() => openDemoModal('enterprise', 'onboarding_requirements', ['M01', 'M04', 'M15'])}
            >
              {t.onboarding.cta}
            </button>
          </div>
        </section>

        {/* 15. CREDIBILITY & PRODUCT WALKTHROUGH (No fictional testimonials/ratings) */}
        <section className="hp-section hp-section-alt" aria-labelledby="credibility-heading">
          <div className="hp-container">
            <div className="hp-section-head">
              <span className="hp-eyebrow">{t.credibility.eyebrow}</span>
              <h2 id="credibility-heading" className="hp-h2">{t.credibility.title}</h2>
              <p className="hp-lead">{t.credibility.subtitle}</p>
            </div>
            <div className="hp-grid-3">
              {t.credibility.cards.map((card, i) => (
                <article key={i} className="hp-card">
                  <h3 className="hp-h3">{card.title}</h3>
                  <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--hp-muted)' }}>{card.desc}</p>
                </article>
              ))}
            </div>
            <div style={{ marginTop: 24 }}>
              <a href="/app" className="hp-btn hp-btn-outline">
                {t.credibility.walkthroughCta}
              </a>
            </div>
          </div>
        </section>

        {/* 16. FREQUENTLY ASKED QUESTIONS */}
        <section id="faq" className="hp-section" aria-labelledby="faq-heading">
          <div className="hp-container">
            <div className="hp-section-head hp-section-head-center">
              <span className="hp-eyebrow">{t.faq.eyebrow}</span>
              <h2 id="faq-heading" className="hp-h2">{t.faq.title}</h2>
            </div>

            <div className="hp-faq-list">
              {HOMEPAGE_FAQS.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div key={faq.id} className="hp-faq-item">
                    <h3 style={{ margin: 0 }}>
                      <button
                        type="button"
                        className="hp-faq-trigger"
                        aria-expanded={isOpen}
                        aria-controls={`faq-panel-${faq.id}`}
                        onClick={() => setOpenFaqId(isOpen ? '' : faq.id)}
                      >
                        <span>{pickText(faq.question, locale)}</span>
                        <span aria-hidden="true" style={{ fontSize: '1.2rem', color: 'var(--hp-teal-dark)' }}>
                          {isOpen ? '−' : '+'}
                        </span>
                      </button>
                    </h3>
                    {isOpen && (
                      <div id={`faq-panel-${faq.id}`} className="hp-faq-panel">
                        <p style={{ margin: 0 }}>{pickText(faq.answer, locale)}</p>
                        {faq.hasCorporateLink && (
                          <p style={{ margin: '8px 0 0' }}>
                            <a
                              href={SITE_CONFIG.corporateUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ fontWeight: 700, color: 'var(--hp-teal-dark)' }}
                              onClick={() => trackConversionEvent('value_plus_website_selected', { location: `faq_${faq.id}` })}
                            >
                              {SITE_CONFIG.corporateDisplay} ↗
                            </a>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 17. FINAL CONVERSION SECTION */}
        <section className="hp-section hp-section-navy" aria-labelledby="final-cta-heading">
          <div className="hp-container" style={{ textAlign: 'center', maxWidth: 820 }}>
            <h2 id="final-cta-heading" className="hp-h2" style={{ fontSize: 'clamp(1.9rem, 3.6vw, 2.75rem)' }}>
              {t.finalCta.headline}
            </h2>
            <p className="hp-lead" style={{ marginBottom: 28 }}>
              {t.finalCta.supporting}
            </p>
            <div className="hp-cta-row" style={{ justifyContent: 'center' }}>
              <button
                type="button"
                className="hp-btn hp-btn-lg hp-btn-primary"
                onClick={() => openTrialModal('starter', 'final_cta_trial')}
              >
                {t.finalCta.primary}
              </button>
              <button
                type="button"
                className="hp-btn hp-btn-lg hp-btn-outline-light"
                onClick={() => openDemoModal('business', 'final_cta_demo')}
              >
                {t.finalCta.secondary}
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* 18. FOOTER & VALUE PLUS OWNERSHIP */}
      <footer className="hp-footer">
        <div className="hp-container">
          <div className="hp-footer-grid">
            <div>
              <ErpPlusLogo href="#top" inverted label="ERP+" />
              <p style={{ margin: '14px 0 12px', fontSize: '0.88rem', lineHeight: 1.65 }}>
                {t.footer.description}
              </p>
              <p style={{ margin: 0, fontWeight: 700, color: '#FFFFFF', fontSize: '0.9rem' }}>
                {t.footer.ownership}
              </p>
              <a
                href={SITE_CONFIG.corporateUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ display: 'inline-block', marginTop: 4, color: '#6CE5D7', fontWeight: 700, fontSize: '0.9rem' }}
                onClick={() => trackConversionEvent('value_plus_website_selected', { location: 'footer' })}
              >
                {SITE_CONFIG.corporateDisplay}
              </a>
            </div>

            <div>
              <h4>{t.footer.colProduct}</h4>
              <ul>
                <li><a href="#preview">{t.nav.product}</a></li>
                <li><a href="#solutions">{t.nav.solutions}</a></li>
                <li><a href="#workflows">{isAr ? 'سير العمل المترابط' : 'Connected Workflows'}</a></li>
                <li><a href="#pricing">{t.nav.pricing}</a></li>
                <li><a href="#security">{isAr ? 'الأمان والضوابط' : 'Security & Controls'}</a></li>
              </ul>
            </div>

            <div>
              <h4>{t.footer.colModules}</h4>
              <ul>
                <li><a href="#modules" onClick={() => setActiveModuleGroup('financial')}>{isAr ? 'المالية والمحاسبة' : 'Finance & Accounting'}</a></li>
                <li><a href="#modules" onClick={() => setActiveModuleGroup('sales')}>{isAr ? 'المبيعات والعملاء' : 'CRM & Sales'}</a></li>
                <li><a href="#modules" onClick={() => setActiveModuleGroup('supply_chain')}>{isAr ? 'المشتريات والمخزون' : 'Procurement & Inventory'}</a></li>
                <li><a href="#modules" onClick={() => setActiveModuleGroup('people_projects')}>{isAr ? 'الموارد البشرية والمشاريع' : 'HR, Payroll & Projects'}</a></li>
                <li><a href="#modules" onClick={() => setActiveModuleGroup('intelligence_governance')}>{isAr ? 'المجموعة والمؤسسات' : 'Group & Enterprise'}</a></li>
              </ul>
            </div>

            <div>
              <h4>{t.footer.colResources}</h4>
              <ul>
                <li><a href="#integrations">{isAr ? 'التكاملات' : 'Integrations'}</a></li>
                <li><a href="#onboarding">{t.footer.support}</a></li>
                <li><a href="#faq">{t.nav.resources}</a></li>
                <li><a href="/privacy">{t.footer.privacy}</a></li>
                <li><a href="/terms">{t.footer.terms}</a></li>
              </ul>
            </div>

            <div>
              <h4>{t.footer.colCompany}</h4>
              <ul>
                <li>
                  <a
                    href={SITE_CONFIG.corporateUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackConversionEvent('value_plus_website_selected', { location: 'footer_company_col' })}
                  >
                    {SITE_CONFIG.corporateDisplay} ↗
                  </a>
                </li>
                <li>
                  <a
                    href="#contact"
                    onClick={(e) => {
                      e.preventDefault();
                      openContactModal();
                    }}
                  >
                    {t.footer.contact}
                  </a>
                </li>
                <li><a href="/app">{t.footer.workspace}</a></li>
                <li>
                  <button
                    type="button"
                    className="hp-btn hp-btn-sm hp-btn-outline-light"
                    style={{ marginTop: 6 }}
                    onClick={() => setLocale((cur) => (cur === 'en' ? 'ar' : 'en'))}
                  >
                    {t.nav.langSwitch}
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="hp-footer-bottom">
            <span>
              © {currentYear} {t.footer.copyright}
            </span>
            <span>
              {t.footer.ownership}{' '}
              <a
                href={SITE_CONFIG.corporateUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#6CE5D7' }}
                onClick={() => trackConversionEvent('value_plus_website_selected', { location: 'footer_bottom' })}
              >
                {SITE_CONFIG.corporateDisplay}
              </a>
            </span>
          </div>
        </div>
      </footer>

      {/* Consent Banner */}
      {consent === 'unknown' && (
        <div className="hp-consent-bar" role="region" aria-label={isAr ? 'تفضيلات التحليلات' : 'Analytics Preferences'}>
          <span>{t.consent.text}</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="hp-btn hp-btn-sm hp-btn-outline-light"
              onClick={() => {
                setAnalyticsConsent('declined');
                setConsent('declined');
              }}
            >
              {t.consent.decline}
            </button>
            <button
              type="button"
              className="hp-btn hp-btn-sm hp-btn-primary"
              onClick={() => {
                setAnalyticsConsent('accepted');
                setConsent('accepted');
              }}
            >
              {t.consent.accept}
            </button>
          </div>
        </div>
      )}

      {/* Working Conversion Modals */}
      <ConversionModals
        mode={modalMode}
        locale={locale}
        initialPlan={selectedPlan}
        initialInterval={billingInterval}
        initialModules={selectedModules}
        sourceCta={sourceCta}
        onClose={() => setModalMode(null)}
      />
    </div>
  );
}
