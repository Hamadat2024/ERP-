import type { Metadata } from 'next';
import React from 'react';
import { ErpPlusLogo } from '@/components/ErpPlusLogo';
import { SITE_CONFIG } from '@/content/homepage';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'ERP+ Subscription Terms, Trial Policy, and Data Preservation — operated by Value Plus Ltd.',
  alternates: { canonical: '/terms' },
};

export default function TermsOfServicePage() {
  return (
    <div className="hp-root">
      <header className="hp-header">
        <div className="hp-container hp-header-inner">
          <ErpPlusLogo href="/" label="ERP+ Home" />
          <a href="/" className="hp-btn hp-btn-sm hp-btn-outline">
            Back to Homepage
          </a>
        </div>
      </header>
      <main className="hp-container" style={{ paddingBlock: 56, maxWidth: 860 }}>
        <span className="hp-eyebrow">Commercial & Subscription Terms</span>
        <h1 className="hp-h1" style={{ fontSize: '2.2rem' }}>ERP+ Terms of Service</h1>
        <p className="hp-lead" style={{ marginBottom: 28 }}>
          Terms Version: {SITE_CONFIG.termsVersion} · {SITE_CONFIG.operatorStatementEn}{' '}
          <a className="ltr-inline" href={SITE_CONFIG.corporateUrl} target="_blank" rel="noopener noreferrer">
            {SITE_CONFIG.corporateDisplay}
          </a>{' '}
          ·{' '}
          <a className="ltr-inline" href={SITE_CONFIG.contactMailto}>
            {SITE_CONFIG.contactEmail}
          </a>
        </p>

        <section className="hp-card" style={{ marginBottom: 18 }}>
          <h2 className="hp-h3">1. Trials, Packages & Quotas</h2>
          <p style={{ margin: 0, color: 'var(--hp-muted)' }}>
            ERP+ provides a default 14-day trial aligned with your chosen package (Starter, Business, or
            Enterprise). Paid service activation requires verified payment settlement or an approved
            commercial agreement with Value Plus. Each package includes defined limits for internal users,
            employee self-service seats, external portal seats, legal entities, branches, and storage.
          </p>
        </section>

        <section className="hp-card" style={{ marginBottom: 18 }}>
          <h2 className="hp-h3">2. Package Changes & Record Preservation</h2>
          <p style={{ margin: 0, color: 'var(--hp-muted)' }}>
            Upgrades and downgrades preview feature, dependency, and quota effects before confirmation.
            Disabling a module or changing packages does not silently delete historical financial or
            operational records. After a 7-day grace period on overdue subscriptions, write access is
            suspended while authorised read and export access remains available under our retention policy.
          </p>
        </section>

        <section className="hp-card" style={{ marginBottom: 18 }}>
          <h2 className="hp-h3">3. Country Configurations & Statutory Scope</h2>
          <p style={{ margin: 0, color: 'var(--hp-muted)' }}>
            Payroll statutory deductions, local tax rules, and electronic invoicing depend on supported and
            validated country configurations. Value Plus does not claim automatic statutory compliance for
            jurisdictions without an activated, validated country pack.
          </p>
        </section>

        <section className="hp-card">
          <h2 className="hp-h3">4. Platform Operator</h2>
          <p style={{ margin: 0, color: 'var(--hp-muted)' }}>
            {SITE_CONFIG.operatorStatementEn} Visit{' '}
            <a className="ltr-inline" href={SITE_CONFIG.corporateUrl} target="_blank" rel="noopener noreferrer">
              {SITE_CONFIG.corporateDisplay}
            </a>{' '}
            or email{' '}
            <a className="ltr-inline" href={SITE_CONFIG.contactMailto}>
              {SITE_CONFIG.contactEmail}
            </a>{' '}
            for corporate information and enterprise contracting.
          </p>
        </section>
      </main>
    </div>
  );
}
