'use client';

import React, { useEffect, useState } from 'react';
import { AuthAudience, CapabilitiesResponse, Locale } from '@erp-plus/shared';
import { ErpPlusLogo } from '@/components/ErpPlusLogo';
import { DICTIONARY } from '@/lib/i18n';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface DemoAccount {
  labelEn: string;
  labelAr: string;
  email: string;
  audience: AuthAudience;
  tenantCode?: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  { labelEn: 'Provider Super Admin', labelAr: 'المدير الأعلى للمزود', email: 'superadmin@erpplus.local', audience: 'provider' },
  { labelEn: 'Alpha Trading — Owner (Starter)', labelAr: 'ألفا للتجارة — مالك الحساب (الأساسية)', email: 'owner@alpha.local', audience: 'tenant', tenantCode: 'alpha-trading' },
  { labelEn: 'Alpha Trading — HR Officer (Masked Salary)', labelAr: 'ألفا للتجارة — الموارد البشرية (راتب محجوب)', email: 'hr@alpha.local', audience: 'tenant', tenantCode: 'alpha-trading' },
  { labelEn: 'Beta Enterprise — Payroll Officer (Full)', labelAr: 'بيتا للمؤسسات — مسؤول الرواتب (كامل)', email: 'payroll@beta.local', audience: 'tenant', tenantCode: 'beta-enterprise' },
];

export default function HomePage() {
  const [locale, setLocale] = useState<Locale>('en');
  const t = DICTIONARY[locale];

  const [token, setToken] = useState<string | null>(null);
  const [audience, setAudience] = useState<AuthAudience>('provider');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Provider state
  const [providerOverview, setProviderOverview] = useState<Record<string, unknown> | null>(null);
  const [catalogue, setCatalogue] = useState<Record<string, unknown> | null>(null);
  const [billingOverview, setBillingOverview] = useState<Record<string, unknown> | null>(null);

  // Tenant state
  const [capabilities, setCapabilities] = useState<CapabilitiesResponse | null>(null);
  const [employees, setEmployees] = useState<Array<Record<string, unknown>>>([]);
  const [org, setOrg] = useState<{ entities: Array<Record<string, unknown>>; branches: Array<Record<string, unknown>> } | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('accountant');

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  async function apiFetch(path: string, opts: RequestInit = {}, authToken?: string) {
    const res = await fetch(`${API_URL}${path}`, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(opts.headers || {}),
      },
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(`${data.code || res.status}: ${data.message || 'Request failed'}`);
    }
    return data;
  }

  async function handleDemoLogin(acc: DemoAccount) {
    setLoading(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const loginRes = await apiFetch('/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: acc.email,
          password: 'DemoPass123!',
          audience: acc.audience,
          tenantCode: acc.tenantCode,
        }),
      });
      setToken(loginRes.accessToken);
      setAudience(acc.audience);

      if (acc.audience === 'provider') {
        const [ov, cat, bill] = await Promise.all([
          apiFetch('/v1/control/overview', {}, loginRes.accessToken),
          apiFetch('/v1/control/catalogue', {}, loginRes.accessToken),
          apiFetch('/v1/control/billing/overview', {}, loginRes.accessToken).catch(() => null),
        ]);
        setProviderOverview(ov);
        setCatalogue(cat);
        setBillingOverview(bill);
        setCapabilities(null);
      } else {
        const [caps, orgData, empData] = await Promise.all([
          apiFetch('/v1/me/capabilities', {}, loginRes.accessToken),
          apiFetch('/v1/erp/organisation', {}, loginRes.accessToken),
          apiFetch('/v1/erp/employees', {}, loginRes.accessToken).catch(() => ({ employees: [] })),
        ]);
        setCapabilities(caps);
        setOrg(orgData);
        setEmployees(empData.employees || []);
        setProviderOverview(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    if (token) {
      await apiFetch('/v1/auth/logout', { method: 'POST' }, token).catch(() => {});
    }
    setToken(null);
    setProviderOverview(null);
    setCatalogue(null);
    setCapabilities(null);
    setEmployees([]);
    setOrg(null);
    setFeedbackMsg(null);
    setErrorMsg(null);
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !inviteEmail) return;
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await apiFetch(
        '/v1/erp/invitations',
        {
          method: 'POST',
          body: JSON.stringify({
            email: inviteEmail,
            roleKey: inviteRole,
            seatClass: 'internal_user',
            idempotencyKey: `ui-${Date.now()}`,
          }),
        },
        token,
      );
      setFeedbackMsg(`Seat reserved: ${res.reservation.email} (expires ${res.reservation.expiresAt})`);
      setInviteEmail('');
      const caps = await apiFetch('/v1/me/capabilities', {}, token);
      setCapabilities(caps);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleTestPayroll() {
    if (!token) return;
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await apiFetch('/v1/erp/payroll/runs', {}, token);
      setFeedbackMsg(`M06 Payroll API allowed: ${res.note}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  }

  const isProviderMode = Boolean(token && audience === 'provider');

  return (
    <div>
      <div className="sandbox-banner" role="status">
        {t.sandboxBanner}
      </div>

      <header className={`topbar ${isProviderMode ? 'topbar-provider' : 'topbar-tenant'}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <ErpPlusLogo inverted={isProviderMode} label={t.brandTagline} />
          <span className={`badge ${isProviderMode ? 'badge-warn' : 'badge-ok'}`}>
            {token ? (isProviderMode ? t.providerConsole : t.tenantWorkspace) : t.brandTagline}
          </span>
        </div>

        <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="btn"
            onClick={() => setLocale(locale === 'en' ? 'ar' : 'en')}
          >
            {t.switchLanguage}
          </button>
          {token && (
            <button type="button" className="btn btn-primary" onClick={handleSignOut}>
              {t.signOut}
            </button>
          )}
        </div>
      </header>

      <main className="container" id="overview">
        {errorMsg && (
          <div className="alert-danger" role="alert">
            <strong>{t.accessDenied}:</strong> <span className="ltr-inline">{errorMsg}</span>
          </div>
        )}
        {feedbackMsg && (
          <div className="alert-ok" role="status">
            {feedbackMsg}
          </div>
        )}

        {!token && (
          <section className="card">
            <h1 style={{ marginTop: 0 }}>{t.demoAccounts}</h1>
            <p style={{ color: 'var(--muted)' }}>
              {locale === 'en'
                ? 'Select a seeded Provider or Tenant role to verify Stage 1 isolation, entitlements, quotas, and server-side sensitive field masking.'
                : 'اختر دوراً تجريبياً من المزود أو أحد المستأجرين للتحقق من عزل البيانات، الاستحقاقات، الحصص، وإخفاء الحقول الحساسة من الخادم.'}
            </p>
            <div className="grid grid-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className="btn"
                  style={{ justifyContent: 'space-between', padding: '14px 16px' }}
                  disabled={loading}
                  onClick={() => handleDemoLogin(acc)}
                >
                  <span>{locale === 'ar' ? acc.labelAr : acc.labelEn}</span>
                  <span className="ltr-inline" style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>
                    {acc.email}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {isProviderMode && providerOverview && (
          <div className="grid" style={{ gap: 20 }}>
            <section className="grid grid-4">
              {(() => {
                const s = providerOverview.summary as Record<string, string | number>;
                return (
                  <>
                    <div className="card">
                      <div style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>{t.activeTenants}</div>
                      <div style={{ fontSize: '1.8rem', fontWeight: 800 }}>{s.activeSubscriptions}</div>
                    </div>
                    <div className="card">
                      <div style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>{t.trialTenants}</div>
                      <div style={{ fontSize: '1.8rem', fontWeight: 800 }}>{s.trialTenants}</div>
                    </div>
                    <div className="card">
                      <div style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>{t.suspendedTenants}</div>
                      <div style={{ fontSize: '1.8rem', fontWeight: 800 }}>{s.suspendedTenants}</div>
                    </div>
                    <div className="card">
                      <div style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>{t.mrrUsd}</div>
                      <div className="ltr-inline" style={{ fontSize: '1.8rem', fontWeight: 800 }}>
                        ${s.mrrUsd}
                      </div>
                    </div>
                  </>
                );
              })()}
            </section>

            <section className="card">
              <h2 style={{ marginTop: 0 }}>{t.tenants}</h2>
              <div style={{ overflowX: 'auto' }}>
                <table>
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Name</th>
                      <th>{t.plan}</th>
                      <th>{t.status}</th>
                      <th>MRR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {((providerOverview.tenants as Array<Record<string, unknown>>) || []).map((ten) => (
                      <tr key={String(ten.id)}>
                        <td className="ltr-inline">{String(ten.code)}</td>
                        <td>{String(ten.name)}</td>
                        <td>{String(ten.plan_code)}</td>
                        <td>
                          <span className="badge badge-ok">{String(ten.status)}</span>
                        </td>
                        <td className="ltr-inline">
                          {String(ten.billing_currency)} {Number(ten.contracted_price).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {billingOverview && (
              <section className="card">
                <h2 style={{ marginTop: 0 }}>{t.billingAging}</h2>
                {(() => {
                  const aging = billingOverview.agingBuckets as Record<string, string>;
                  return (
                    <div className="grid grid-4" style={{ marginBottom: 12 }}>
                      <div className="badge badge-ok ltr-inline">Current: ${Number(aging.current).toFixed(2)}</div>
                      <div className="badge badge-warn ltr-inline">1-30d: ${Number(aging.days_1_30).toFixed(2)}</div>
                      <div className="badge badge-warn ltr-inline">31-60d: ${Number(aging.days_31_60).toFixed(2)}</div>
                      <div className="badge badge-danger ltr-inline">60+d: ${(Number(aging.days_61_90) + Number(aging.days_90_plus)).toFixed(2)}</div>
                    </div>
                  );
                })()}
              </section>
            )}

            {catalogue && (
              <section className="card" id="modules">
                <h2 style={{ marginTop: 0 }}>{t.catalogue}</h2>
                <div style={{ overflowX: 'auto' }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Module</th>
                        <th>{t.readiness}</th>
                        <th>{t.availability}</th>
                        <th>{t.dependencies}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {((catalogue.modules as Array<Record<string, unknown>>) || []).map((m) => (
                        <tr key={String(m.module_key)}>
                          <td>
                            <strong className="ltr-inline">{String(m.module_key)}</strong> —{' '}
                            {locale === 'ar' ? String(m.name_ar) : String(m.name_en)}
                          </td>
                          <td>
                            <span className="badge badge-neutral">{String(m.readiness)}</span>
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                m.commercial_availability === 'ga'
                                  ? 'badge-ok'
                                  : m.commercial_availability === 'preview'
                                    ? 'badge-warn'
                                    : 'badge-danger'
                              }`}
                            >
                              {String(m.commercial_availability)}
                            </span>
                          </td>
                          <td className="ltr-inline">
                            {((m.dependencies as string[]) || []).join(', ') || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}

        {token && audience === 'tenant' && capabilities && (
          <div className="grid" style={{ gap: 20 }}>
            {capabilities.tenant?.readOnlyMode && (
              <div className="alert-danger" role="alert">
                {t.readOnlyNotice}
              </div>
            )}

            <section className="grid grid-2">
              <div className="card">
                <h2 style={{ marginTop: 0 }}>{capabilities.tenant?.name}</h2>
                <p>
                  <strong>{capabilities.user.fullName}</strong> ({capabilities.roles.join(', ')})
                </p>
                <p>
                  {t.plan}: <span className="badge badge-ok">{capabilities.tenant?.planCode}</span>{' '}
                  {t.status}: <span className="badge badge-ok">{capabilities.tenant?.status}</span>
                </p>
                <div style={{ marginTop: 12 }}>
                  <strong>{t.entitledModules}:</strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    {capabilities.entitledModules.map((m) => (
                      <span key={m} className="badge badge-neutral ltr-inline">
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
                <div style={{ marginTop: 14 }}>
                  <button type="button" className="btn btn-teal" onClick={handleTestPayroll}>
                    {t.testPayrollBtn}
                  </button>
                </div>
              </div>

              <div className="card">
                <h2 style={{ marginTop: 0 }}>{t.quotas}</h2>
                <table>
                  <thead>
                    <tr>
                      <th>Resource</th>
                      <th>Used</th>
                      <th>Reserved</th>
                      <th>Limit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {capabilities.quotas.map((q) => (
                      <tr key={q.resourceKey}>
                        <td className="ltr-inline">{q.resourceKey}</td>
                        <td className="ltr-inline">{q.usedValue}</td>
                        <td className="ltr-inline">{q.reservedValue}</td>
                        <td className="ltr-inline">{q.limitValue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {org && (
              <section className="card">
                <h2 style={{ marginTop: 0 }}>{t.organisation}</h2>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  {org.entities.map((ent) => (
                    <div key={String(ent.id)} className="badge badge-neutral">
                      <span className="ltr-inline">{String(ent.code)}</span> —{' '}
                      {locale === 'ar' ? String(ent.name_ar) : String(ent.name_en)} (
                      <span className="ltr-inline">{String(ent.functional_currency)}</span>)
                    </div>
                  ))}
                </div>
              </section>
            )}

            {capabilities.permissions.includes('users.invite') && (
              <section className="card no-print">
                <h2 style={{ marginTop: 0 }}>{t.invitations}</h2>
                <form onSubmit={handleInvite} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="email"
                    required
                    placeholder="colleague@company.local"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', minWidth: 240 }}
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                  >
                    <option value="accountant">Accountant</option>
                    <option value="sales_crm">Sales & CRM</option>
                    <option value="hr_officer">HR Officer</option>
                  </select>
                  <button type="submit" className="btn btn-primary">
                    {t.sendInvite}
                  </button>
                </form>
              </section>
            )}

            <section className="card">
              <h2 style={{ marginTop: 0 }}>{t.employees}</h2>
              {employees.length === 0 ? (
                <p style={{ color: 'var(--muted)' }}>{t.noData}</p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Name</th>
                        <th>{t.salaryCol}</th>
                        <th>{t.ibanCol}</th>
                        <th>{t.nationalIdCol}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {employees.map((emp) => (
                        <tr key={String(emp.id)}>
                          <td className="ltr-inline">{String(emp.employeeCode)}</td>
                          <td>{locale === 'ar' ? String(emp.fullNameAr) : String(emp.fullNameEn)}</td>
                          <td className="ltr-inline">
                            {emp.baseSalary !== undefined ? (
                              `${String(emp.currency)} ${Number(emp.baseSalary).toFixed(2)}`
                            ) : (
                              <span className="badge badge-warn">{t.redacted}</span>
                            )}
                          </td>
                          <td className="ltr-inline">{String(emp.bankIban)}</td>
                          <td className="ltr-inline">{String(emp.nationalId)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
