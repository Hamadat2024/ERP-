'use client';

import React, { useState } from 'react';
import { Locale } from '@erp-plus/shared';
import { CONNECTED_WORKFLOWS, UI_COPY, pickText } from '@/content/homepage';

export function WorkflowExplorer({ locale }: { locale: Locale }) {
  const t = UI_COPY[locale].workflows;
  const [selectedId, setSelectedId] = useState<string>(CONNECTED_WORKFLOWS[0].id);
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);

  const current = CONNECTED_WORKFLOWS.find((w) => w.id === selectedId) || CONNECTED_WORKFLOWS[0];
  const step = current.steps[activeStepIdx] || current.steps[0];

  return (
    <div>
      <div className="hp-tablist" role="tablist" aria-label={t.eyebrow}>
        {CONNECTED_WORKFLOWS.map((wf) => (
          <button
            key={wf.id}
            type="button"
            role="tab"
            id={`wf-tab-${wf.id}`}
            aria-selected={selectedId === wf.id}
            aria-controls={`wf-panel-${wf.id}`}
            className="hp-tab"
            onClick={() => {
              setSelectedId(wf.id);
              setActiveStepIdx(0);
            }}
          >
            {pickText(wf.title, locale)}
          </button>
        ))}
      </div>

      <div
        id={`wf-panel-${current.id}`}
        role="tabpanel"
        aria-labelledby={`wf-tab-${current.id}`}
        className="hp-preview-card"
      >
        <h3 className="hp-h3" style={{ fontSize: '1.3rem' }}>{pickText(current.title, locale)}</h3>
        <p style={{ margin: '0 0 8px', color: 'var(--hp-muted)' }}>{pickText(current.summary, locale)}</p>

        {/* Interactive step buttons (horizontal on desktop, vertical on mobile) */}
        <div className="hp-workflow-rail" role="list" aria-label={pickText(current.title, locale)}>
          {current.steps.map((s, idx) => (
            <button
              key={idx}
              type="button"
              role="listitem"
              aria-current={activeStepIdx === idx ? 'step' : undefined}
              className="hp-workflow-step hp-workflow-step-btn"
              onClick={() => setActiveStepIdx(idx)}
            >
              <span className="hp-step-num">
                {locale === 'ar' ? `الخطوة ${idx + 1} · ${s.moduleCode}` : `STEP 0${idx + 1} · ${s.moduleCode}`}
              </span>
              <strong style={{ color: 'var(--hp-navy)', fontSize: '0.96rem' }}>
                {pickText(s.label, locale)}
              </strong>
            </button>
          ))}
        </div>

        {/* Active Step Detail & Interface Snippet */}
        <div className="hp-grid-2" style={{ marginTop: 14 }}>
          <div className="hp-mini-panel" style={{ background: 'var(--hp-bg)', padding: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span className="hp-badge hp-badge-violet ltr-inline">{step.moduleCode}</span>
              <strong style={{ color: 'var(--hp-navy)' }}>{pickText(step.label, locale)}</strong>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: '0.92rem', color: 'var(--hp-muted)', lineHeight: 1.6 }}>
              {pickText(step.explanation, locale)}
            </p>
            <div style={{ fontSize: '0.82rem', color: 'var(--hp-navy)' }}>
              <strong>{t.outcomeLabel}:</strong> {pickText(current.outcome, locale)}
            </div>
          </div>

          <div className="hp-mini-panel" style={{ background: 'var(--hp-navy)', color: '#FFFFFF', padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <span style={{ fontSize: '0.78rem', color: '#9FB4C9', fontWeight: 700 }}>
                {locale === 'ar' ? 'معاينة سجل النظام' : 'ERP+ Record Preview'}
              </span>
              <span className="hp-badge" style={{ background: 'rgba(22,184,166,0.2)', color: '#6CE5D7' }}>
                {pickText(step.uiSnippetStatus, locale)}
              </span>
            </div>
            <div style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: 8 }}>
              {pickText(step.uiSnippetTitle, locale)}
            </div>
            <div className="hp-num ltr-inline" style={{ fontSize: '1.45rem', fontWeight: 800, color: '#6CE5D7' }}>
              {step.uiSnippetValue}
            </div>
            <div style={{ marginTop: 14, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {current.modules.map((m) => (
                <span key={m} className="hp-badge ltr-inline" style={{ background: 'rgba(255,255,255,0.12)', color: '#FFFFFF' }}>
                  {m}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
