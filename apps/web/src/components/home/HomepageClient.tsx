'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Locale } from '@erp-plus/shared';
import { ErpPlusLogo } from '@/components/ErpPlusLogo';
import {
  HOMEPAGE_FAQS,
  HOMEPAGE_PACKAGES,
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

const InteractivePreview = dynamic(
  () => import('./InteractivePreview').then((m) => m.InteractivePreview),
  {
    ssr: false,
    loading: () => (
      <div className="hp-preview-card" style={{ minHeight: 340, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--hp-muted)' }}>
        Loading interactive platform explorer…
      </div>
    ),
  },
);

function resolveApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL !== undefined && process.env.NEXT_PUBLIC_API_URL !== '') {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') {
      return '';
    }
  }
  return 'http://localhost:4000';
}

export function HomepageClient() {
  const [locale, setLocale] = useState<Locale>('en');
  const [heroBranch, setHeroBranch] = useState<'hq' | 'north'>('hq');
  const [activeModuleGroup, setActiveModuleGroup] = useState<ModuleGroupKey>('finance');
  const [activePortalTab, setActivePortalTab] = useState<'customer' | 'supplier' | 'employee'>('customer');
  const [showCompareTable, setShowCompareTable] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string>('what-is');
  const [consent, setConsent] = useState<ConsentState>('accepted');

  // Conversion modal state
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [selectedPlan, setSelectedPlan] = useState<'starter' | 'business' | 'enterprise'>('starter');
  const [selectedModules, setSelectedModules] = useState<string[]>(['M01', 'M02', 'M04']);
  const [sourceCta, setSourceCta] = useState<string>('hero_trial');

  // Inline contact form state
  const [cName, setCName] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cCompany, setCCompany] = useState('');
  const [cTopic, setCTopic] = useState('ERP+ Consultation & Packages');
  const [cMessage, setCMessage] = useState('');
  const [cHoneypot, setCHoneypot] = useState('');
  const [cSubmitting, setCSubmitting] = useState(false);
  const [cError, setCError] = useState<string | null>(null);
  const [cResult, setCResult] = useState<{ referenceId: string; recipient: string } | null>(null);
  const contactIdemRef = useRef<string>(`contact-${Date.now()}`);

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

  async function handleInlineContact(e: React.FormEvent) {
    e.preventDefault();
    if (cSubmitting) return;
    setCSubmitting(true);
    setCError(null);
    try {
      const res = await fetch(`${resolveApiBase()}/v1/public/contact`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-idempotency-key': contactIdemRef.current,
        },
        body: JSON.stringify({
          fullName: cName,
          workEmail: cEmail,
          companyName: cCompany,
          topic: cTopic,
          message: cMessage,
          locale,
          website: cHoneypot,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Unable to submit enquiry.');
      }
      setCResult({
        referenceId: String(data.referenceId),
        recipient: data.notificationRouting?.recipient || SITE_CONFIG.contactEmail,
      });
      contactIdemRef.current = `contact-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      trackConversionEvent('demo_request_submitted', { source: 'inline_contact', locale });
    } catch (err) {
      setCError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setCSubmitting(false);
    }
  }

  const activePortal = t.portals.tabs.find((p) => p.id === activePortalTab) || t.portals.tabs[0];
  const heroData =
    heroBranch === 'hq'
      ? {
          cash: '$92,150',
          revenue: '$148,400',
          orders: '24',
          alertStock: isAr ? 'تنبيه مخزون: صمامات صناعية (متبقي 18 وحدة)' : 'Stock Alert: Industrial Valves (18 units left)',
        }
      : {
          cash: '$38,920',
          revenue: '$64,200',
          orders: '11',
          alertStock: isAr ? 'تنبيه مخزون: عبوات تغليف (متبقي 24 وحدة)' : 'Stock Alert: Packaging Crates (24 units left)',
        };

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
        onSelectModuleGroup={(g) => setActiveModuleGroup(g)}
      />

      <main id="main-content">
        {/* 6 & 7. ASYMMETRIC HERO & SUBSTANTIAL PRODUCT COMPOSITION */}
        <section className="hp-hero" aria-labelledby="hero-heading">
          <div className="hp-container hp-hero-grid">
            <div>
              <div className="hp-owner-pill">
                <span className="hp-owner-dot" aria-hidden="true" />
                <span>{t.hero.operatorBadge}</span>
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
                <a href="#preview" className="hp-btn hp-btn-lg hp-btn-outline">
                  {t.hero.secondaryCta}
                </a>
              </div>

              <p
                style={{
                  marginTop: 24,
                  paddingTop: 20,
                  borderTop: '1px solid var(--hp-border)',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                  color: 'var(--hp-navy)',
                }}
              >
                {t.hero.benefitsLine}
              </p>
            </div>

            {/* Substantial ERP+ Product Composition */}
            <div className="hp-hero-visual">
              <div className="hp-mockup-frame">
                <div className="hp-mockup-chrome">
                  <div className="hp-mockup-dots" aria-hidden="true">
                    <span /><span /><span />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <label htmlFor="hero-branch-select" className="hp-honeypot">
                      {isAr ? 'اختر الفرع' : 'Select Branch'}
                    </label>
                    <select
                      id="hero-branch-select"
                      value={heroBranch}
                      onChange={(e) => setHeroBranch(e.target.value as 'hq' | 'north')}
                      style={{
                        background: 'rgba(255,255,255,0.14)',
                        color: '#FFFFFF',
                        border: '1px solid rgba(255,255,255,0.28)',
                        borderRadius: 6,
                        padding: '3px 8px',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                      }}
                    >
                      <option value="hq" style={{ color: '#142B45' }}>
                        {isAr ? 'شركة النور — المركز الرئيسي' : 'Al-Noor Trading — Main HQ'}
                      </option>
                      <option value="north" style={{ color: '#142B45' }}>
                        {isAr ? 'شركة النور — فرع الشمال' : 'Al-Noor Trading — North Branch'}
                      </option>
                    </select>
                  </div>
                  <span className="hp-badge hp-badge-ok" style={{ fontSize: '0.68rem' }}>
                    {isAr ? 'معاينة توضيحية' : 'Demo Preview'}
                  </span>
                </div>

                <div className="hp-mockup-body">
                  <div className="hp-kpi-strip">
                    <div className="hp-kpi-box">
                      <div className="hp-kpi-label">{isAr ? 'الموقف النقدي' : 'Cash Position'}</div>
                      <div className="hp-kpi-value hp-num ltr-inline">{heroData.cash}</div>
                      <div className="hp-kpi-meta">{isAr ? 'حسابات مسوّاة' : 'Reconciled'}</div>
                    </div>
                    <div className="hp-kpi-box">
                      <div className="hp-kpi-label">{isAr ? 'إيرادات الفترة' : 'Period Revenue'}</div>
                      <div className="hp-kpi-value hp-num ltr-inline">{heroData.revenue}</div>
                      <div className="hp-kpi-meta">{isAr ? 'أستاذ عام متوازن' : 'Balanced GL'}</div>
                    </div>
                    <div className="hp-kpi-box">
                      <div className="hp-kpi-label">{isAr ? 'أوامر البيع النشطة' : 'Sales Orders'}</div>
                      <div className="hp-kpi-value hp-num ltr-inline">{heroData.orders}</div>
                      <div className="hp-kpi-meta">{isAr ? 'المخزون محجوز' : 'Stock Reserved'}</div>
                    </div>
                  </div>

                  <div className="hp-mockup-split">
                    <div className="hp-mini-panel">
                      <div className="hp-mini-panel-title">
                        <span>{isAr ? 'اتجاه الإيرادات والمصروفات' : 'Revenue vs. Expense Trend'}</span>
                        <span className="ltr-inline" style={{ color: 'var(--hp-teal-dark)' }}>M01</span>
                      </div>
                      <svg viewBox="0 0 260 92" width="100%" height="92" role="img" aria-label={isAr ? 'رسم بياني توضيحي للإيرادات والمصروفات' : 'Illustrative revenue and expense trend chart'}>
                        <rect x="0" y="0" width="260" height="92" rx="8" fill="#F7F9FC" />
                        <rect x="18" y="40" width="16" height="40" rx="3" fill="#142B45" />
                        <rect x="38" y="54" width="16" height="26" rx="3" fill="#16B8A6" />
                        <rect x="74" y="30" width="16" height="50" rx="3" fill="#142B45" />
                        <rect x="94" y="48" width="16" height="32" rx="3" fill="#16B8A6" />
                        <rect x="130" y="24" width="16" height="56" rx="3" fill="#142B45" />
                        <rect x="150" y="44" width="16" height="36" rx="3" fill="#16B8A6" />
                        <rect x="186" y="16" width="16" height="64" rx="3" fill="#142B45" />
                        <rect x="206" y="38" width="16" height="42" rx="3" fill="#7565D8" />
                      </svg>
                    </div>
                    <div className="hp-mini-panel">
                      <div className="hp-mini-panel-title">
                        <span>{isAr ? 'أحدث المعاملات' : 'Recent Activity'}</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: '0.78rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                          <span className="ltr-inline" style={{ fontWeight: 700 }}>SO-0418</span>
                          <span className="hp-badge hp-badge-ok">{isAr ? 'مفوترة' : 'Invoiced'}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                          <span className="ltr-inline" style={{ fontWeight: 700 }}>PO-0194</span>
                          <span className="hp-badge hp-badge-warn">{isAr ? 'اعتماد' : 'Approval'}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                          <span className="ltr-inline" style={{ fontWeight: 700 }}>PR-2026-12</span>
                          <span className="hp-badge hp-badge-violet">{isAr ? 'اعتماد مزدوج' : 'Dual Auth'}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2 Restrained Contextual Overlays */}
              <div className="hp-hero-overlays">
                <div className="hp-overlay-card">
                  <span style={{ fontWeight: 600, color: 'var(--hp-navy)' }}>
                    {isAr ? 'موافقة مطلوبة: أمر شراء PO-0194' : 'Approval Ready: Purchase Order PO-0194'}
                  </span>
                  <span className="hp-badge hp-badge-violet">{isAr ? 'موافقة' : 'Review'}</span>
                </div>
                <div className="hp-overlay-card">
                  <span style={{ fontWeight: 600, color: 'var(--hp-navy)' }}>{heroData.alertStock}</span>
                  <span className="hp-badge hp-badge-warn">{isAr ? 'مخزون' : 'Stock'}</span>
                </div>
              </div>
              <p className="hp-preview-caption">{t.hero.previewNote}</p>
            </div>
          </div>
        </section>

        {/* 8. INTERACTIVE PLATFORM EXPLORATION */}
        <section id="preview" className="hp-section hp-section-alt" aria-labelledby="preview-heading">
          <div className="hp-container">
            <div className="hp-section-head">
              <span className="hp-eyebrow">{t.preview.eyebrow}</span>
              <h2 id="preview-heading" className="hp-h2">{t.preview.title}</h2>
              <p className="hp-lead">{t.preview.subtitle}</p>
            </div>
            <InteractivePreview locale={locale} onExploreGroup={(g) => setActiveModuleGroup(g)} />
          </div>
        </section>

        {/* 9. BUSINESS VALUE THROUGH 3 ALTERNATING VISUAL STORIES */}
        <section className="hp-section" aria-labelledby="stories-heading">
          <div className="hp-container">
            <span className="hp-eyebrow">{t.stories.eyebrow}</span>
            <h2 id="stories-heading" className="hp-honeypot">
              {t.stories.eyebrow}
            </h2>

            {t.stories.items.map((story, idx) => (
              <div key={story.id} className={`hp-story-row ${idx === 1 ? 'hp-story-row-reverse' : ''}`}>
                <div className="hp-story-copy">
                  <span className="hp-badge hp-badge-violet" style={{ marginBottom: 12 }}>{story.tag}</span>
                  <h3 className="hp-h2" style={{ fontSize: 'clamp(1.45rem, 2.5vw, 2rem)' }}>{story.title}</h3>
                  <p className="hp-lead" style={{ marginBottom: 22 }}>{story.body}</p>
                  {'targetGroup' in story && story.targetGroup ? (
                    <a
                      href="#modules"
                      className="hp-btn hp-btn-outline"
                      onClick={() => setActiveModuleGroup(story.targetGroup)}
                    >
                      {story.cta}
                    </a>
                  ) : (
                    <a href={'href' in story ? story.href : '#pricing'} className="hp-btn hp-btn-outline">
                      {story.cta}
                    </a>
                  )}
                </div>

                <div className="hp-story-visual">
                  {idx === 0 && (
                    <div className="hp-preview-card" style={{ padding: 22 }}>
                      <div className="hp-mini-panel-title">
                        <span>{isAr ? 'ميزان المراجعة الحي (عينة)' : 'Live Trial Balance Snapshot (Sample)'}</span>
                        <span className="hp-badge hp-badge-ok">{isAr ? 'متطابق 0.00' : 'Variance $0.00'}</span>
                      </div>
                      <div className="hp-table-wrap">
                        <table className="hp-table">
                          <thead>
                            <tr>
                              <th>{isAr ? 'الحساب' : 'Account'}</th>
                              <th>{isAr ? 'مدين' : 'Debit'}</th>
                              <th>{isAr ? 'دائن' : 'Credit'}</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td>{isAr ? 'النقد والبنوك (1010)' : 'Cash & Bank (1010)'}</td>
                              <td className="hp-num ltr-inline">$92,150.00</td>
                              <td className="hp-num ltr-inline">$0.00</td>
                            </tr>
                            <tr>
                              <td>{isAr ? 'المخزون (1200)' : 'Inventory Asset (1200)'}</td>
                              <td className="hp-num ltr-inline">$112,600.00</td>
                              <td className="hp-num ltr-inline">$0.00</td>
                            </tr>
                            <tr>
                              <td>{isAr ? 'إيرادات المبيعات (4000)' : 'Sales Revenue (4000)'}</td>
                              <td className="hp-num ltr-inline">$0.00</td>
                              <td className="hp-num ltr-inline">$148,400.00</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {idx === 1 && (
                    <div className="hp-preview-card" style={{ padding: 22, background: 'var(--hp-bg)' }}>
                      <div className="hp-mini-panel-title">
                        <span>{isAr ? 'سلسلة مستندات مترابطة' : 'Shared Cross-Department Record Chain'}</span>
                        <span className="hp-badge hp-badge-violet ltr-inline">M02 → M04 → M01</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {[
                          { code: 'SO-2026-0418', desc: isAr ? 'أمر بيع معتمد — حجز 120 وحدة' : 'Sales Order Confirmed — 120 units reserved', badge: 'M02' },
                          { code: 'DN-2026-0418', desc: isAr ? 'صرف مخزني — تحديث المتوسط المرجح' : 'Warehouse Dispatch — Weighted average COGS', badge: 'M04' },
                          { code: 'GL-2026-9041', desc: isAr ? 'قيد ذمم مدينة وإيرادات مرحّل ومتوازن' : 'Balanced Receivable & Revenue Journal Posted', badge: 'M01' },
                        ].map((row) => (
                          <div key={row.code} className="hp-overlay-card">
                            <div>
                              <strong className="ltr-inline" style={{ display: 'block', color: 'var(--hp-navy)' }}>{row.code}</strong>
                              <span style={{ color: 'var(--hp-muted)' }}>{row.desc}</span>
                            </div>
                            <span className="hp-badge hp-badge-ok ltr-inline">{row.badge}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {idx === 2 && (
                    <div className="hp-preview-card" style={{ padding: 22 }}>
                      <div className="hp-mini-panel-title">
                        <span>{isAr ? 'توسع السعات والباقات' : 'Modular Capacity Progression'}</span>
                        <span className="hp-badge hp-badge-ok">{isAr ? 'دون فقدان للسجلات' : 'Records Preserved'}</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        {[
                          { label: isAr ? 'الأساسية · 5 مستخدمين · 1 فرع' : 'Starter · 5 Users · 1 Branch · 1 Entity', pct: 25, color: '#16B8A6' },
                          { label: isAr ? 'الأعمال · 25 مستخدماً · 5 فروع · 3 كيانات' : 'Business · 25 Users · 5 Branches · 3 Entities', pct: 60, color: '#7565D8' },
                          { label: isAr ? 'المؤسسات · 100 مستخدم · 30 فرعاً · 10 كيانات + M15' : 'Enterprise · 100 Users · 30 Branches · 10 Entities + M15', pct: 100, color: '#142B45' },
                        ].map((bar, i) => (
                          <div key={i}>
                            <div style={{ fontSize: '0.84rem', fontWeight: 700, marginBottom: 5, color: 'var(--hp-navy)' }}>{bar.label}</div>
                            <div style={{ height: 10, borderRadius: 999, background: 'var(--hp-surface-alt)', overflow: 'hidden' }}>
                              <div style={{ width: `${bar.pct}%`, height: '100%', background: bar.color, borderRadius: 999 }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 10. MODULE EXPLORER */}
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
              onRequestModuleDemo={(code) => openDemoModal('business', `module_${code}`, [code])}
            />
          </div>
        </section>

        {/* 11. SOLUTIONS BY BUSINESS SIZE */}
        <section id="solutions" className="hp-section" aria-labelledby="solutions-heading">
          <div className="hp-container">
            <div className="hp-section-head hp-section-head-center">
              <span className="hp-eyebrow">{t.solutions.eyebrow}</span>
              <h2 id="solutions-heading" className="hp-h2">{t.solutions.title}</h2>
              <p className="hp-lead">{t.solutions.subtitle}</p>
            </div>
            <div className="hp-grid-3">
              {t.solutions.items.map((sol) => (
                <article key={sol.id} className={`hp-card ${sol.planCode === 'business' ? 'hp-card-highlight' : ''}`}>
                  <span className="hp-badge hp-badge-violet" style={{ alignSelf: 'flex-start' }}>{sol.subtitle}</span>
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

        {/* 12. CONNECTED WORKFLOW DEMONSTRATION */}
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

        {/* 13. PACKAGES & PRICING + EXPANDABLE COMPARISON MATRIX */}
        <section id="pricing" className="hp-section" aria-labelledby="pricing-heading">
          <div className="hp-container">
            <div className="hp-section-head hp-section-head-center">
              <span className="hp-eyebrow">{t.pricing.eyebrow}</span>
              <h2 id="pricing-heading" className="hp-h2">{t.pricing.title}</h2>
              <p className="hp-lead">{t.pricing.subtitle}</p>
            </div>

            <div className="hp-grid-3">
              {HOMEPAGE_PACKAGES.map((pkg) => (
                <article key={pkg.code} className={`hp-card ${pkg.highlighted ? 'hp-card-highlight' : ''}`}>
                  <div>
                    <span className="hp-badge hp-badge-neutral">{pickText(pkg.audience, locale)}</span>
                    <h3 className="hp-h3" style={{ fontSize: '1.45rem', marginTop: 10 }}>
                      {pickText(pkg.name, locale)}
                    </h3>
                    <p style={{ margin: '0 0 12px', fontSize: '0.9rem', color: 'var(--hp-muted)' }}>
                      {pickText(pkg.summary, locale)}
                    </p>
                    <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--hp-navy)' }}>
                      {t.pricing.contactSales}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--hp-muted)' }}>
                      {pickText(pkg.billingPeriods, locale)}
                    </div>
                  </div>

                  <div className="hp-quota-table">
                    <div className="hp-quota-row">
                      <span>{t.pricing.usersLabel}</span>
                      <strong className="hp-num">{pkg.quotas.internalUsers}</strong>
                    </div>
                    <div className="hp-quota-row">
                      <span>{t.pricing.entitiesLabel} / {t.pricing.branchesLabel}</span>
                      <strong className="hp-num">{pkg.quotas.legalEntities} / {pkg.quotas.branches}</strong>
                    </div>
                    <div className="hp-quota-row">
                      <span>{t.pricing.storageLabel}</span>
                      <strong className="hp-num ltr-inline">{pkg.quotas.storageGb} GB</strong>
                    </div>
                    <div className="hp-quota-row">
                      <span>{t.pricing.trialLabel}</span>
                      <strong className="hp-num">{pkg.trialDays} {t.pricing.daysUnit}</strong>
                    </div>
                  </div>

                  <div style={{ fontSize: '0.84rem', color: 'var(--hp-muted)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div>
                      <strong style={{ color: 'var(--hp-navy)' }}>{t.pricing.addonsLabel}:</strong> {pickText(pkg.addons, locale)}
                    </div>
                    <div>
                      <strong style={{ color: 'var(--hp-navy)' }}>{t.pricing.supportLabel}:</strong> {pickText(pkg.support, locale)}
                    </div>
                  </div>

                  <div style={{ marginTop: 'auto', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <button
                      type="button"
                      className={`hp-btn ${pkg.highlighted ? 'hp-btn-primary' : 'hp-btn-navy'}`}
                      onClick={() => {
                        trackConversionEvent('plan_selected', { planCode: pkg.code, locale });
                        if (pkg.ctaAction === 'trial') {
                          openTrialModal(pkg.code, `pricing_${pkg.code}`);
                        } else {
                          openDemoModal(pkg.code, `pricing_${pkg.code}`, pkg.includedModules.slice(0, 6));
                        }
                      }}
                    >
                      {pickText(pkg.ctaLabel, locale)}
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <div style={{ textAlign: 'center', marginTop: 26 }}>
              <button
                type="button"
                className="hp-btn hp-btn-outline"
                aria-expanded={showCompareTable}
                aria-controls="detailed-package-table"
                onClick={() => setShowCompareTable((v) => !v)}
              >
                {showCompareTable ? t.pricing.expandTableHide : t.pricing.expandTableShow}
              </button>
            </div>

            {showCompareTable && (
              <div id="detailed-package-table" className="hp-preview-card" style={{ marginTop: 20, padding: 20 }}>
                <div className="hp-table-wrap">
                  <table className="hp-table">
                    <thead>
                      <tr>
                        <th>{isAr ? 'المعيار / القدرة' : 'Capability / Allowance'}</th>
                        <th>{isAr ? 'الأساسية (Starter)' : 'Starter'}</th>
                        <th>{isAr ? 'الأعمال (Business)' : 'Business'}</th>
                        <th>{isAr ? 'المؤسسات (Enterprise)' : 'Enterprise'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>{t.pricing.usersLabel}</td>
                        <td className="hp-num">5</td>
                        <td className="hp-num">25</td>
                        <td className="hp-num">100</td>
                      </tr>
                      <tr>
                        <td>{t.pricing.essLabel}</td>
                        <td className="hp-num">10</td>
                        <td className="hp-num">100</td>
                        <td className="hp-num">500</td>
                      </tr>
                      <tr>
                        <td>{t.pricing.portalLabel}</td>
                        <td className="hp-num">20</td>
                        <td className="hp-num">100</td>
                        <td className="hp-num">500</td>
                      </tr>
                      <tr>
                        <td>{t.pricing.entitiesLabel} / {t.pricing.branchesLabel}</td>
                        <td className="hp-num">1 / 1</td>
                        <td className="hp-num">3 / 5</td>
                        <td className="hp-num">10 / 30</td>
                      </tr>
                      <tr>
                        <td>{t.pricing.storageLabel}</td>
                        <td className="hp-num ltr-inline">10 GB</td>
                        <td className="hp-num ltr-inline">100 GB</td>
                        <td className="hp-num ltr-inline">500 GB</td>
                      </tr>
                      <tr>
                        <td>{t.pricing.modulesLabel}</td>
                        <td className="ltr-inline">M01, M02, M03, M04, M13, M14, M16</td>
                        <td className="ltr-inline">+ M05, M07, M10, M12</td>
                        <td className="ltr-inline">+ M06*, M09, M15 (Group & SSO)</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <p style={{ textAlign: 'center', fontSize: '0.85rem', color: 'var(--hp-muted)', maxWidth: 780, margin: '20px auto 0' }}>
              {t.pricing.pricingPolicyNote}
            </p>
          </div>
        </section>

        {/* 14. PORTALS & RESPONSIVE WEB EXPERIENCE (DESKTOP + PHONE COMPOSITION) */}
        <section id="portals" className="hp-section hp-section-alt" aria-labelledby="portals-heading">
          <div className="hp-container">
            <div className="hp-section-head">
              <span className="hp-eyebrow">{t.portals.eyebrow}</span>
              <h2 id="portals-heading" className="hp-h2">{t.portals.title}</h2>
              <p className="hp-lead">{t.portals.subtitle}</p>
            </div>

            <div className="hp-tablist" role="tablist" aria-label={t.portals.eyebrow}>
              {t.portals.tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activePortalTab === tab.id}
                  className="hp-tab"
                  onClick={() => setActivePortalTab(tab.id as 'customer' | 'supplier' | 'employee')}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="hp-portal-stage">
              {/* Desktop Responsive Web Frame */}
              <div className="hp-mockup-frame">
                <div className="hp-mockup-chrome">
                  <div className="hp-mockup-dots" aria-hidden="true"><span /><span /><span /></div>
                  <span>{activePortal.desktopTitle}</span>
                  <span className="hp-badge hp-badge-ok" style={{ fontSize: '0.68rem' }}>{activePortal.badge}</span>
                </div>
                <div className="hp-mockup-body">
                  <ul className="hp-list-clean" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 }}>
                    {activePortal.items.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                  <div className="hp-table-wrap">
                    <table className="hp-table">
                      <thead>
                        <tr>
                          <th>{isAr ? 'المرجع' : 'Reference'}</th>
                          <th>{isAr ? 'الوصف' : 'Description'}</th>
                          <th>{isAr ? 'القيمة' : 'Amount / Date'}</th>
                          <th>{isAr ? 'الحالة' : 'Status'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activePortal.desktopRows.map((r) => (
                          <tr key={r.ref}>
                            <td className="ltr-inline" style={{ fontWeight: 700 }}>{r.ref}</td>
                            <td>{r.label}</td>
                            <td className="hp-num ltr-inline" style={{ fontWeight: 700 }}>{r.val}</td>
                            <td><span className="hp-badge hp-badge-ok">{r.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Mobile Responsive Web Companion Frame */}
              <div className="hp-phone-frame" aria-label={isAr ? 'معاينة ويب متجاوبة للجوال' : 'Responsive mobile web preview'}>
                <div style={{ textAlign: 'center', fontSize: '0.7rem', color: '#9FB4C9', marginBottom: 8 }}>
                  {isAr ? 'متصفح الجوال · ويب متجاوب' : 'Mobile Web · Responsive'}
                </div>
                <div className="hp-phone-screen">
                  <span className="hp-badge hp-badge-violet" style={{ alignSelf: 'flex-start' }}>{activePortal.label}</span>
                  <strong style={{ fontSize: '0.96rem', color: 'var(--hp-navy)' }}>{activePortal.mobileTitle}</strong>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--hp-muted)' }}>{activePortal.mobileSubtitle}</p>
                  <div style={{ borderTop: '1px solid var(--hp-border)', paddingTop: 10, fontSize: '0.76rem', color: 'var(--hp-teal-dark)', fontWeight: 700 }}>
                    {isAr ? 'وصول آمن حسب الدور والصلاحية' : 'Role-scoped & tenant-isolated'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 15 & 16. TRUST & BUSINESS CONTROLS + ONBOARDING & IMPLEMENTATION */}
        <section id="security" className="hp-section hp-section-navy" aria-labelledby="trust-heading">
          <div className="hp-container">
            <div className="hp-section-head">
              <span className="hp-eyebrow">{t.trust.eyebrow}</span>
              <h2 id="trust-heading" className="hp-h2">{t.trust.title}</h2>
              <p className="hp-lead">{t.trust.subtitle}</p>
            </div>

            <div className="hp-grid-3" style={{ marginBottom: 56 }}>
              {t.trust.controls.map((ctrl, idx) => (
                <article
                  key={idx}
                  className="hp-card"
                  style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.14)', color: '#FFFFFF' }}
                >
                  <h3 className="hp-h3" style={{ color: '#6CE5D7' }}>{ctrl.title}</h3>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: '#D2DFEC' }}>{ctrl.desc}</p>
                </article>
              ))}
            </div>

            <div id="onboarding" style={{ paddingTop: 40, borderTop: '1px solid rgba(255,255,255,0.14)' }}>
              <div className="hp-section-head" style={{ marginBottom: 28 }}>
                <h3 className="hp-h2" style={{ color: '#FFFFFF' }}>{t.trust.onboardingTitle}</h3>
                <p className="hp-lead">{t.trust.onboardingSubtitle}</p>
              </div>
              <ol className="hp-timeline" style={{ listStyle: 'none', padding: 0, margin: '0 0 28px' }}>
                {t.trust.steps.map((s) => (
                  <li
                    key={s.num}
                    className="hp-card"
                    style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.14)', color: '#FFFFFF' }}
                  >
                    <span className="hp-step-num" style={{ color: '#6CE5D7' }}>{s.num}</span>
                    <strong style={{ fontSize: '0.98rem' }}>{s.title}</strong>
                    <span style={{ fontSize: '0.86rem', color: '#D2DFEC' }}>{s.desc}</span>
                  </li>
                ))}
              </ol>
              <button
                type="button"
                className="hp-btn hp-btn-primary"
                onClick={() => openDemoModal('enterprise', 'onboarding_requirements', ['M01', 'M04', 'M15'])}
              >
                {t.trust.onboardingCta}
              </button>
            </div>
          </div>
        </section>

        {/* 17. FAQs */}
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
                        {faq.isOperatorFaq && (
                          <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 16 }}>
                            <a
                              className="ltr-inline"
                              href={SITE_CONFIG.corporateUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ fontWeight: 700, color: 'var(--hp-teal-dark)' }}
                              onClick={() => trackConversionEvent('value_plus_website_selected', { location: `faq_${faq.id}` })}
                            >
                              {SITE_CONFIG.corporateDisplay} ↗
                            </a>
                            <a
                              className="ltr-inline"
                              href={SITE_CONFIG.contactMailto}
                              style={{ fontWeight: 700, color: 'var(--hp-navy)' }}
                            >
                              {SITE_CONFIG.contactEmail}
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 18. DEDICATED CONTACT SECTION */}
        <section id="contact" className="hp-section hp-section-alt" aria-labelledby="contact-heading">
          <div className="hp-container">
            <div className="hp-grid-2" style={{ alignItems: 'start', gap: 36 }}>
              <div>
                <span className="hp-eyebrow">{t.contact.eyebrow}</span>
                <h2 id="contact-heading" className="hp-h2">{t.contact.title}</h2>
                <p className="hp-lead" style={{ marginBottom: 24 }}>{t.contact.subtitle}</p>

                <div className="hp-card" style={{ gap: 14 }}>
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--hp-muted)' }}>
                      {t.contact.operatorLabel}
                    </div>
                    <strong style={{ fontSize: '1.05rem', color: 'var(--hp-navy)' }}>{SITE_CONFIG.operatorName}</strong>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--hp-muted)' }}>
                      {t.contact.websiteLabel}
                    </div>
                    <a
                      className="ltr-inline"
                      href={SITE_CONFIG.corporateUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontWeight: 700, color: 'var(--hp-teal-dark)' }}
                      onClick={() => trackConversionEvent('value_plus_website_selected', { location: 'contact_section' })}
                    >
                      {SITE_CONFIG.corporateDisplay} ↗
                    </a>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--hp-muted)' }}>
                      {t.contact.emailLabel}
                    </div>
                    <a className="ltr-inline" href={SITE_CONFIG.contactMailto} style={{ fontWeight: 700, color: 'var(--hp-navy)' }}>
                      {SITE_CONFIG.contactEmail}
                    </a>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, paddingTop: 8 }}>
                    <button type="button" className="hp-btn hp-btn-sm hp-btn-primary" onClick={() => openTrialModal('starter', 'contact_trial')}>
                      {t.nav.startTrial}
                    </button>
                    <button type="button" className="hp-btn hp-btn-sm hp-btn-outline" onClick={() => openDemoModal('business', 'contact_demo')}>
                      {t.nav.bookDemo}
                    </button>
                  </div>
                </div>
              </div>

              <div className="hp-card" style={{ padding: 28 }}>
                {cError && (
                  <div className="hp-alert hp-alert-error" role="alert">
                    {cError}
                  </div>
                )}
                {cResult ? (
                  <div className="hp-alert hp-alert-ok" role="status">
                    <strong>
                      {isAr
                        ? 'تم استلام وحفظ استفسارك لدى شركة Value Plus Ltd بنجاح.'
                        : 'Your enquiry has been saved for Value Plus Ltd.'}
                    </strong>
                    <div style={{ marginTop: 8, fontSize: '0.86rem' }}>
                      <div>
                        <strong>{isAr ? 'الرقم المرجعي:' : 'Reference ID:'}</strong>{' '}
                        <code className="ltr-inline">{cResult.referenceId}</code>
                      </div>
                      <div>
                        <strong>{isAr ? 'جهة التوجيه:' : 'Enquiry Routing:'}</strong>{' '}
                        <span className="ltr-inline">{cResult.recipient}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="hp-btn hp-btn-sm hp-btn-outline"
                      style={{ marginTop: 12 }}
                      onClick={() => {
                        setCResult(null);
                        setCMessage('');
                      }}
                    >
                      {isAr ? 'إرسال استفسار آخر' : 'Send Another Enquiry'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleInlineContact} noValidate>
                    <div className="hp-honeypot" aria-hidden="true">
                      <label htmlFor="contact-hp">Website</label>
                      <input id="contact-hp" tabIndex={-1} autoComplete="off" value={cHoneypot} onChange={(e) => setCHoneypot(e.target.value)} />
                    </div>
                    <div className="hp-field-row">
                      <div className="hp-field">
                        <label htmlFor="c-name">{isAr ? 'الاسم الكامل *' : 'Full Name *'}</label>
                        <input id="c-name" required value={cName} onChange={(e) => setCName(e.target.value)} />
                      </div>
                      <div className="hp-field">
                        <label htmlFor="c-email">{isAr ? 'البريد الإلكتروني للعمل *' : 'Work Email *'}</label>
                        <input id="c-email" type="email" required value={cEmail} onChange={(e) => setCEmail(e.target.value)} placeholder="name@company.com" />
                      </div>
                    </div>
                    <div className="hp-field-row">
                      <div className="hp-field">
                        <label htmlFor="c-company">{isAr ? 'اسم الشركة' : 'Company Name'}</label>
                        <input id="c-company" value={cCompany} onChange={(e) => setCCompany(e.target.value)} />
                      </div>
                      <div className="hp-field">
                        <label htmlFor="c-topic">{isAr ? 'الموضوع *' : 'Topic *'}</label>
                        <input id="c-topic" required value={cTopic} onChange={(e) => setCTopic(e.target.value)} />
                      </div>
                    </div>
                    <div className="hp-field">
                      <label htmlFor="c-msg">{isAr ? 'كيف يمكننا مساعدتك؟ *' : 'How can we help? *'}</label>
                      <textarea id="c-msg" rows={4} required minLength={10} value={cMessage} onChange={(e) => setCMessage(e.target.value)} />
                    </div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--hp-muted)', margin: '0 0 14px' }}>{t.contact.notice}</p>
                    <button type="submit" className="hp-btn hp-btn-primary" disabled={cSubmitting}>
                      {cSubmitting ? (isAr ? 'جاري الإرسال...' : 'Sending...') : (isAr ? 'إرسال الاستفسار' : 'Send Enquiry')}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 19. FINAL CONVERSION SECTION */}
        <section className="hp-section hp-section-navy" aria-labelledby="final-cta-heading">
          <div className="hp-container" style={{ textAlign: 'center', maxWidth: 800 }}>
            <h2 id="final-cta-heading" className="hp-h2" style={{ fontSize: 'clamp(1.9rem, 3.6vw, 2.75rem)' }}>
              {t.finalCta.headline}
            </h2>
            <p className="hp-lead" style={{ marginBottom: 28 }}>{t.finalCta.supporting}</p>
            <div className="hp-cta-row" style={{ justifyContent: 'center' }}>
              <button type="button" className="hp-btn hp-btn-lg hp-btn-primary" onClick={() => openTrialModal('starter', 'final_cta_trial')}>
                {t.finalCta.primary}
              </button>
              <button type="button" className="hp-btn hp-btn-lg hp-btn-outline-light" onClick={() => openDemoModal('business', 'final_cta_demo')}>
                {t.finalCta.secondary}
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* 20. FOOTER & OPERATOR ATTRIBUTION */}
      <footer className="hp-footer">
        <div className="hp-container">
          <div className="hp-footer-grid">
            <div>
              <ErpPlusLogo href="#top" inverted label="ERP+" />
              <p style={{ margin: '14px 0 12px', fontSize: '0.88rem', lineHeight: 1.65 }}>{t.footer.description}</p>
              <p style={{ margin: 0, fontWeight: 700, color: '#FFFFFF', fontSize: '0.9rem' }}>
                {t.footer.operatorStatement}
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
                <a
                  className="ltr-inline"
                  href={SITE_CONFIG.corporateUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#6CE5D7', fontWeight: 700, fontSize: '0.88rem' }}
                  onClick={() => trackConversionEvent('value_plus_website_selected', { location: 'footer' })}
                >
                  {SITE_CONFIG.corporateDisplay}
                </a>
                <a className="ltr-inline" href={SITE_CONFIG.contactMailto} style={{ color: '#D2DFEC', fontSize: '0.88rem' }}>
                  {SITE_CONFIG.contactEmail}
                </a>
              </div>
            </div>

            <div>
              <h4>{t.footer.colProduct}</h4>
              <ul>
                <li><a href="#preview">{t.nav.product}</a></li>
                <li><a href="#solutions">{t.nav.solutions}</a></li>
                <li><a href="#workflows">{isAr ? 'سير العمل' : 'Workflows'}</a></li>
                <li><a href="#pricing">{t.nav.pricing}</a></li>
                <li><a href="#security">{isAr ? 'الثقة والأمان' : 'Trust & Security'}</a></li>
              </ul>
            </div>

            <div>
              <h4>{t.footer.colModules}</h4>
              <ul>
                <li><a href="#modules" onClick={() => setActiveModuleGroup('finance')}>{isAr ? 'المالية' : 'Finance'}</a></li>
                <li><a href="#modules" onClick={() => setActiveModuleGroup('customers')}>{isAr ? 'العملاء' : 'Customers'}</a></li>
                <li><a href="#modules" onClick={() => setActiveModuleGroup('operations')}>{isAr ? 'العمليات' : 'Operations'}</a></li>
                <li><a href="#modules" onClick={() => setActiveModuleGroup('people_projects')}>{isAr ? 'الموارد والمشاريع' : 'People & Projects'}</a></li>
                <li><a href="#modules" onClick={() => setActiveModuleGroup('enterprise')}>{isAr ? 'المؤسسات' : 'Enterprise'}</a></li>
              </ul>
            </div>

            <div>
              <h4>{t.footer.colResources}</h4>
              <ul>
                <li><a href="#portals">{isAr ? 'البوابات' : 'Portals'}</a></li>
                <li><a href="#onboarding">{isAr ? 'التهيئة والتنفيذ' : 'Onboarding'}</a></li>
                <li><a href="#faq">{t.nav.resources}</a></li>
                <li><a href="/privacy">{t.footer.privacy}</a></li>
                <li><a href="/terms">{t.footer.terms}</a></li>
              </ul>
            </div>

            <div>
              <h4>{t.footer.colOperator}</h4>
              <ul>
                <li>
                  <a
                    className="ltr-inline"
                    href={SITE_CONFIG.corporateUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackConversionEvent('value_plus_website_selected', { location: 'footer_operator_col' })}
                  >
                    {SITE_CONFIG.corporateDisplay} ↗
                  </a>
                </li>
                <li>
                  <a className="ltr-inline" href={SITE_CONFIG.contactMailto}>
                    {SITE_CONFIG.contactEmail}
                  </a>
                </li>
                <li><a href="#contact">{t.nav.contact}</a></li>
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
            <span>{t.footer.operatorStatement}</span>
            <span>{t.footer.copyright.replace('{year}', String(currentYear))}</span>
          </div>
        </div>
      </footer>

      {consent === 'unknown' && (
        <div className="hp-consent-bar" role="region" aria-label={isAr ? 'تفضيلات التحليلات' : 'Analytics Preferences'}>
          <span>{t.consent.text}</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="hp-btn hp-btn-sm hp-btn-outline-light" onClick={() => { setAnalyticsConsent('declined'); setConsent('declined'); }}>
              {t.consent.decline}
            </button>
            <button type="button" className="hp-btn hp-btn-sm hp-btn-primary" onClick={() => { setAnalyticsConsent('accepted'); setConsent('accepted'); }}>
              {t.consent.accept}
            </button>
          </div>
        </div>
      )}

      <ConversionModals
        mode={modalMode}
        locale={locale}
        initialPlan={selectedPlan}
        initialInterval="monthly"
        initialModules={selectedModules}
        sourceCta={sourceCta}
        onClose={() => setModalMode(null)}
      />
    </div>
  );
}
