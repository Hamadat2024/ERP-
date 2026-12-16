'use client';

import React, { useState } from 'react';
import { Locale } from '@erp-plus/shared';
import { CONNECTED_WORKFLOWS, UI_COPY, pickText } from '@/content/homepage';

export function WorkflowExplorer({ locale }: { locale: Locale }) {
  const t = UI_COPY[locale].workflows;
  const [selectedId, setSelectedId] = useState<string>(CONNECTED_WORKFLOWS[0].id);
  const current = CONNECTED_WORKFLOWS.find((w) => w.id === selectedId) || CONNECTED_WORKFLOWS[0];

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
            onClick={() => setSelectedId(wf.id)}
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

        <ol className="hp-workflow-rail" style={{ listStyle: 'none', padding: 0 }}>
          {current.steps.map((step, idx) => (
            <li key={idx} className="hp-workflow-step">
              <span className="hp-step-num">
                {locale === 'ar' ? `الخطوة ${idx + 1}` : `STEP 0${idx + 1}`}
              </span>
              <strong style={{ color: 'var(--hp-navy)', fontSize: '0.96rem' }}>
                {pickText(step, locale)}
              </strong>
            </li>
          ))}
        </ol>

        <div className="hp-grid-2" style={{ marginTop: 12 }}>
          <div className="hp-mini-panel" style={{ background: 'var(--hp-bg)' }}>
            <div className="hp-mini-panel-title">{t.modulesLabel}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {current.modules.map((m) => (
                <span key={m} className="hp-badge hp-badge-violet">{m}</span>
              ))}
            </div>
          </div>
          <div className="hp-mini-panel" style={{ background: 'var(--hp-teal-bg)', borderColor: '#B5ECE5' }}>
            <div className="hp-mini-panel-title" style={{ color: 'var(--hp-teal-dark)' }}>
              {t.outcomeLabel}
            </div>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--hp-navy)' }}>
              {pickText(current.outcome, locale)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
