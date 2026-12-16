'use client';

import React, { useEffect, useState } from 'react';
import { Locale } from '@erp-plus/shared';
import { ErpPlusLogo } from '@/components/ErpPlusLogo';
import { MODULE_GROUPS, ModuleGroupKey, UI_COPY, pickText } from '@/content/homepage';

interface SiteHeaderProps {
  locale: Locale;
  onToggleLocale: () => void;
  onOpenTrial: (planCode?: 'starter' | 'business' | 'enterprise', source?: string) => void;
  onOpenDemo: (planCode?: 'starter' | 'business' | 'enterprise', source?: string) => void;
  onOpenContact: () => void;
  onSelectModuleGroup: (group: ModuleGroupKey | 'all') => void;
}

export function SiteHeader({
  locale,
  onToggleLocale,
  onOpenTrial,
  onOpenDemo,
  onOpenContact,
  onSelectModuleGroup,
}: SiteHeaderProps) {
  const t = UI_COPY[locale].nav;
  const sol = UI_COPY[locale].solutions.items;
  const [openMenu, setOpenMenu] = useState<'modules' | 'solutions' | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setDrawerOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header className="hp-header">
      <div className="hp-container hp-header-inner">
        <ErpPlusLogo href="#top" label={locale === 'ar' ? 'الصفحة الرئيسية ERP+' : 'ERP+ Home'} />

        <nav className="hp-nav-desktop" aria-label={locale === 'ar' ? 'التنقل الرئيسي' : 'Primary Navigation'}>
          <a className="hp-nav-link" href="#preview" onClick={() => setOpenMenu(null)}>
            {t.product}
          </a>

          <div
            className="hp-nav-item"
            onMouseLeave={() => setOpenMenu((cur) => (cur === 'modules' ? null : cur))}
          >
            <button
              type="button"
              className="hp-nav-trigger"
              aria-expanded={openMenu === 'modules'}
              aria-controls="mega-modules"
              onClick={() => setOpenMenu((cur) => (cur === 'modules' ? null : 'modules'))}
            >
              {t.modules}
              <span aria-hidden="true">▾</span>
            </button>
            {openMenu === 'modules' && (
              <div id="mega-modules" className="hp-mega-menu" role="region" aria-label={t.modules}>
                <div className="hp-mega-grid">
                  {MODULE_GROUPS.filter((g) => g.key !== 'all').map((g) => (
                    <a
                      key={g.key}
                      href="#modules"
                      className="hp-mega-card"
                      onClick={() => {
                        onSelectModuleGroup(g.key);
                        setOpenMenu(null);
                      }}
                    >
                      <strong>{pickText(g.label, locale)}</strong>
                      <span>
                        {locale === 'ar' ? 'استعرض الوحدات والصلاحيات' : 'Explore modules & package eligibility'}
                      </span>
                    </a>
                  ))}
                  <a
                    href="#modules"
                    className="hp-mega-card"
                    onClick={() => {
                      onSelectModuleGroup('all');
                      setOpenMenu(null);
                    }}
                  >
                    <strong>{locale === 'ar' ? 'عرض جميع الوحدات (16)' : 'View All 16 Modules'}</strong>
                    <span>{locale === 'ar' ? 'دليل الوحدات الكامل M01–M16' : 'Full M01–M16 ERP+ module catalogue'}</span>
                  </a>
                </div>
              </div>
            )}
          </div>

          <div
            className="hp-nav-item"
            onMouseLeave={() => setOpenMenu((cur) => (cur === 'solutions' ? null : cur))}
          >
            <button
              type="button"
              className="hp-nav-trigger"
              aria-expanded={openMenu === 'solutions'}
              aria-controls="mega-solutions"
              onClick={() => setOpenMenu((cur) => (cur === 'solutions' ? null : 'solutions'))}
            >
              {t.solutions}
              <span aria-hidden="true">▾</span>
            </button>
            {openMenu === 'solutions' && (
              <div id="mega-solutions" className="hp-mega-menu" role="region" aria-label={t.solutions}>
                <div className="hp-mega-grid">
                  {sol.map((item) => (
                    <a
                      key={item.id}
                      href="#solutions"
                      className="hp-mega-card"
                      onClick={() => setOpenMenu(null)}
                    >
                      <strong>{item.title}</strong>
                      <span>{item.subtitle}</span>
                    </a>
                  ))}
                  <a href="#workflows" className="hp-mega-card" onClick={() => setOpenMenu(null)}>
                    <strong>{locale === 'ar' ? 'سير العمل المترابط' : 'Connected Workflows'}</strong>
                    <span>{locale === 'ar' ? 'من عرض السعر للتحصيل والمشتريات والرواتب' : 'Quote-to-cash, procure-to-pay & payroll'}</span>
                  </a>
                </div>
              </div>
            )}
          </div>

          <a className="hp-nav-link" href="#pricing" onClick={() => setOpenMenu(null)}>
            {t.pricing}
          </a>
          <a className="hp-nav-link" href="#faq" onClick={() => setOpenMenu(null)}>
            {t.resources}
          </a>
          <button
            type="button"
            className="hp-nav-trigger"
            onClick={() => {
              setOpenMenu(null);
              onOpenContact();
            }}
          >
            {t.contact}
          </button>
        </nav>

        <div className="hp-header-actions">
          <button
            type="button"
            className="hp-btn hp-btn-sm hp-btn-outline"
            onClick={onToggleLocale}
            aria-label={locale === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
          >
            {t.langSwitch}
          </button>
          <a href="/app" className="hp-btn hp-btn-sm hp-btn-ghost hp-desktop-only">
            {t.signIn}
          </a>
          <button
            type="button"
            className="hp-btn hp-btn-sm hp-btn-outline hp-desktop-only"
            onClick={() => onOpenDemo(undefined, 'header_demo')}
          >
            {t.bookDemo}
          </button>
          <button
            type="button"
            className="hp-btn hp-btn-sm hp-btn-primary hp-desktop-only"
            onClick={() => onOpenTrial('starter', 'header_trial')}
          >
            {t.startTrial}
          </button>

          <button
            type="button"
            className="hp-mobile-toggle"
            aria-label={drawerOpen ? t.closeMenu : t.openMenu}
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((v) => !v)}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              {drawerOpen ? (
                <path d="M18 6L6 18M6 6l12 12" />
              ) : (
                <>
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </>
              )}
            </svg>
          </button>
        </div>
      </div>

      {drawerOpen && (
        <div
          className="hp-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={locale === 'ar' ? 'قائمة التنقل' : 'Mobile Navigation'}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="hp-drawer">
            <div className="hp-drawer-head">
              <ErpPlusLogo href="#top" label="ERP+" />
              <button
                type="button"
                className="hp-btn hp-btn-sm hp-btn-outline"
                onClick={() => setDrawerOpen(false)}
                aria-label={t.closeMenu}
              >
                ✕
              </button>
            </div>
            <div className="hp-drawer-links">
              <a href="#preview" onClick={() => setDrawerOpen(false)}>{t.product}</a>
              <a href="#modules" onClick={() => setDrawerOpen(false)}>{t.modules}</a>
              <a href="#solutions" onClick={() => setDrawerOpen(false)}>{t.solutions}</a>
              <a href="#workflows" onClick={() => setDrawerOpen(false)}>
                {locale === 'ar' ? 'سير العمل' : 'Workflows'}
              </a>
              <a href="#pricing" onClick={() => setDrawerOpen(false)}>{t.pricing}</a>
              <a href="#integrations" onClick={() => setDrawerOpen(false)}>
                {locale === 'ar' ? 'التكاملات' : 'Integrations'}
              </a>
              <a href="#faq" onClick={() => setDrawerOpen(false)}>{t.resources}</a>
              <a
                href="#contact"
                onClick={(e) => {
                  e.preventDefault();
                  setDrawerOpen(false);
                  onOpenContact();
                }}
              >
                {t.contact}
              </a>
              <a href="/app" onClick={() => setDrawerOpen(false)}>{t.signIn}</a>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 'auto' }}>
              <button
                type="button"
                className="hp-btn hp-btn-primary"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenTrial('starter', 'mobile_trial');
                }}
              >
                {t.startTrial}
              </button>
              <button
                type="button"
                className="hp-btn hp-btn-outline"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenDemo(undefined, 'mobile_demo');
                }}
              >
                {t.bookDemo}
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
