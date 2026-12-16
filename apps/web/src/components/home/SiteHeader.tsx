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
  onSelectModuleGroup: (group: ModuleGroupKey) => void;
}

export function SiteHeader({
  locale,
  onToggleLocale,
  onOpenTrial,
  onOpenDemo,
  onSelectModuleGroup,
}: SiteHeaderProps) {
  const t = UI_COPY[locale].nav;
  const [openMenu, setOpenMenu] = useState<'modules' | null>(null);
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
                  {MODULE_GROUPS.map((g) => (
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
                      <span>{pickText(g.summary, locale)}</span>
                    </a>
                  ))}
                  <a href="#workflows" className="hp-mega-card" onClick={() => setOpenMenu(null)}>
                    <strong>{locale === 'ar' ? 'سير العمل المترابط' : 'Connected Workflows'}</strong>
                    <span>
                      {locale === 'ar' ? 'من عرض السعر إلى التحصيل والمشتريات والمشاريع' : 'Quote-to-cash, procure-to-pay & project-to-invoice'}
                    </span>
                  </a>
                </div>
              </div>
            )}
          </div>

          <a className="hp-nav-link" href="#solutions" onClick={() => setOpenMenu(null)}>
            {t.solutions}
          </a>
          <a className="hp-nav-link" href="#pricing" onClick={() => setOpenMenu(null)}>
            {t.pricing}
          </a>
          <a className="hp-nav-link" href="#faq" onClick={() => setOpenMenu(null)}>
            {t.resources}
          </a>
          <a className="hp-nav-link" href="#contact" onClick={() => setOpenMenu(null)}>
            {t.contact}
          </a>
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
            onClick={() => onOpenDemo('business', 'header_demo')}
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
              <a href="#faq" onClick={() => setDrawerOpen(false)}>{t.resources}</a>
              <a href="#contact" onClick={() => setDrawerOpen(false)}>{t.contact}</a>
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
                  onOpenDemo('business', 'mobile_demo');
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
