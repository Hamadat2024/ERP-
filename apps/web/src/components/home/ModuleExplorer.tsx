'use client';

import React, { useState } from 'react';
import { Locale } from '@erp-plus/shared';
import {
  HOMEPAGE_MODULES,
  HomepageModule,
  MODULE_GROUPS,
  ModuleGroupKey,
  UI_COPY,
  pickText,
} from '@/content/homepage';
import { ModuleIcon } from './ModuleIcon';
import { trackConversionEvent } from '@/lib/analytics';

interface ModuleExplorerProps {
  locale: Locale;
  activeGroup: ModuleGroupKey;
  onSelectGroup: (group: ModuleGroupKey) => void;
  onRequestModuleDemo: (catalogueCode: string) => void;
}

export function ModuleExplorer({
  locale,
  activeGroup,
  onSelectGroup,
  onRequestModuleDemo,
}: ModuleExplorerProps) {
  const t = UI_COPY[locale].modules;
  const [selectedModule, setSelectedModule] = useState<HomepageModule | null>(null);

  const visibleModules = HOMEPAGE_MODULES.filter((m) => m.group === activeGroup);
  const currentGroupMeta = MODULE_GROUPS.find((g) => g.key === activeGroup);

  function renderAvailabilityBadge(mod: HomepageModule) {
    if (mod.availability === 'country_config') {
      return <span className="hp-badge hp-badge-warn">{t.badgeCountry}</span>;
    }
    if (mod.availability === 'enterprise') {
      return <span className="hp-badge hp-badge-violet">{t.badgeEnterprise}</span>;
    }
    return <span className="hp-badge hp-badge-ok">{t.badgeAvailable}</span>;
  }

  return (
    <div>
      <div className="hp-tablist" role="tablist" aria-label={t.eyebrow}>
        {MODULE_GROUPS.map((g) => (
          <button
            key={g.key}
            type="button"
            role="tab"
            aria-selected={activeGroup === g.key}
            className="hp-tab"
            onClick={() => onSelectGroup(g.key)}
          >
            {pickText(g.label, locale)}
          </button>
        ))}
      </div>

      {currentGroupMeta && (
        <p style={{ margin: '0 0 20px', color: 'var(--hp-muted)', fontSize: '0.95rem', fontWeight: 600 }}>
          {pickText(currentGroupMeta.summary, locale)}
        </p>
      )}

      <div className="hp-grid-2">
        {visibleModules.map((mod) => (
          <article key={mod.key} className="hp-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="hp-icon-box">
                  <ModuleIcon name={mod.icon} />
                </div>
                <div>
                  <span className="ltr-inline" style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--hp-violet-dark)' }}>
                    {mod.catalogueCode}
                  </span>
                  <h3 className="hp-h3" style={{ margin: 0 }}>{pickText(mod.name, locale)}</h3>
                </div>
              </div>
              {renderAvailabilityBadge(mod)}
            </div>

            <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--hp-muted)' }}>
              {pickText(mod.description, locale)}
            </p>

            <ul className="hp-list-clean">
              {mod.capabilities.map((cap, i) => (
                <li key={i}>{pickText(cap, locale)}</li>
              ))}
            </ul>

            <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--hp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--hp-navy)' }}>
                {pickText(mod.packageEligibility, locale)}
              </span>
              <button
                type="button"
                className="hp-btn hp-btn-sm hp-btn-outline"
                onClick={() => {
                  setSelectedModule(mod);
                  trackConversionEvent('module_explored', { moduleKey: mod.catalogueCode, locale });
                }}
              >
                {t.exploreBtn}
              </button>
            </div>
          </article>
        ))}
      </div>

      <div
        className="hp-card"
        style={{
          marginTop: 22,
          background: 'var(--hp-surface)',
          flexDirection: 'row',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          padding: '16px 20px',
        }}
      >
        <span className="hp-badge hp-badge-warn">{locale === 'ar' ? 'نطاق الدول' : 'Country Scope'}</span>
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--hp-navy)', fontWeight: 600 }}>
          {t.countryNotice}
        </p>
      </div>

      {selectedModule && (
        <div
          className="hp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="module-detail-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedModule(null);
          }}
        >
          <div className="hp-modal">
            <div className="hp-modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="hp-icon-box">
                  <ModuleIcon name={selectedModule.icon} size={22} />
                </div>
                <div>
                  <span className="ltr-inline" style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--hp-violet-dark)' }}>
                    {selectedModule.catalogueCode}
                  </span>
                  <h3 id="module-detail-title" className="hp-h3" style={{ margin: 0 }}>
                    {pickText(selectedModule.name, locale)}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                className="hp-btn hp-btn-sm hp-btn-outline"
                onClick={() => setSelectedModule(null)}
                aria-label={locale === 'ar' ? 'إغلاق' : 'Close'}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {renderAvailabilityBadge(selectedModule)}
              <span className="hp-badge hp-badge-neutral">{pickText(selectedModule.packageEligibility, locale)}</span>
            </div>

            <p style={{ margin: '0 0 16px', color: 'var(--hp-muted)' }}>
              {pickText(selectedModule.description, locale)}
            </p>

            <ul className="hp-list-clean" style={{ marginBottom: 16 }}>
              {selectedModule.capabilities.map((cap, idx) => (
                <li key={idx}>{pickText(cap, locale)}</li>
              ))}
            </ul>

            {selectedModule.dependencies.length > 0 && (
              <p style={{ fontSize: '0.84rem', color: 'var(--hp-muted)', margin: '0 0 16px' }}>
                <strong>{locale === 'ar' ? 'الاعتمادات المطلوبة:' : 'Module Dependencies:'}</strong>{' '}
                <span className="ltr-inline">{selectedModule.dependencies.join(', ')}</span>
              </p>
            )}

            {selectedModule.requiresCountryConfig && (
              <div className="hp-alert" style={{ background: '#FEF3C7', color: '#92400E', border: '1px solid #FDE68A' }}>
                {t.countryNotice}
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="hp-btn hp-btn-outline" onClick={() => setSelectedModule(null)}>
                {locale === 'ar' ? 'إغلاق' : 'Close'}
              </button>
              <button
                type="button"
                className="hp-btn hp-btn-primary"
                onClick={() => {
                  const code = selectedModule.catalogueCode;
                  setSelectedModule(null);
                  onRequestModuleDemo(code);
                }}
              >
                {locale === 'ar' ? 'اطلب عرضاً لهذه الوحدة' : 'Request Demo for This Module'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
