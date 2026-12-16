import type { Metadata } from 'next';
import React from 'react';
import { ErpPlusLogo } from '@/components/ErpPlusLogo';
import { SITE_CONFIG } from '@/content/homepage';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'ERP+ Privacy Policy and tenant data protection standards — operated by Value Plus Ltd.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPolicyPage() {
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
        <span className="hp-eyebrow">Legal & Data Protection</span>
        <h1 className="hp-h1" style={{ fontSize: '2.2rem' }}>ERP+ Privacy Policy</h1>
        <p className="hp-lead" style={{ marginBottom: 28 }}>
          Effective Version: {SITE_CONFIG.termsVersion} · {SITE_CONFIG.operatorStatementEn}{' '}
          <a className="ltr-inline" href={SITE_CONFIG.corporateUrl} target="_blank" rel="noopener noreferrer">
            {SITE_CONFIG.corporateDisplay}
          </a>{' '}
          ·{' '}
          <a className="ltr-inline" href={SITE_CONFIG.contactMailto}>
            {SITE_CONFIG.contactEmail}
          </a>
        </p>

        <section className="hp-card" style={{ marginBottom: 18 }}>
          <h2 className="hp-h3">1. Tenant Data Separation</h2>
          <p style={{ margin: 0, color: 'var(--hp-muted)' }}>
            ERP+ isolates each subscribing organisation’s operational data using PostgreSQL Row-Level Security
            (FORCE RLS) under a non-owner runtime role. Tenant ERP records are never shared with other tenants
            or exposed on the public homepage.
          </p>
        </section>

        <section className="hp-card" style={{ marginBottom: 18 }}>
          <h2 className="hp-h3">2. Information Collected on Public Forms</h2>
          <p style={{ margin: 0, color: 'var(--hp-muted)' }}>
            When you register for a trial, submit a demo enquiry, or contact Value Plus, we collect only the
            fields you provide (such as name, work email, company name, country, and selected package/modules)
            to provision your trial workspace or respond to your enquiry. Personal form values are never sent
            to analytics events.
          </p>
        </section>

        <section className="hp-card" style={{ marginBottom: 18 }}>
          <h2 className="hp-h3">3. Sensitive Field Protection & Auditability</h2>
          <p style={{ margin: 0, color: 'var(--hp-muted)' }}>
            Inside ERP+ workspaces, sensitive employee fields (such as salary, IBAN, and national ID) are
            masked or omitted on the server for unauthorised roles. Access changes, approvals, and financial
            postings are recorded in immutable audit logs.
          </p>
        </section>

        <section className="hp-card">
          <h2 className="hp-h3">4. Contact Value Plus</h2>
          <p style={{ margin: 0, color: 'var(--hp-muted)' }}>
            For privacy enquiries, data export requests, or retention questions, contact Value Plus via{' '}
            <a href={SITE_CONFIG.corporateUrl} target="_blank" rel="noopener noreferrer">
              {SITE_CONFIG.corporateDisplay}
            </a>
            .
          </p>
        </section>
      </main>
    </div>
  );
}
