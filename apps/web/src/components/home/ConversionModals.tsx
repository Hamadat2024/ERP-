'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Locale } from '@erp-plus/shared';
import { HOMEPAGE_MODULES, SITE_CONFIG, pickText } from '@/content/homepage';
import { trackConversionEvent } from '@/lib/analytics';

export type ModalMode = 'trial' | 'demo' | 'contact' | null;

interface ConversionModalsProps {
  mode: ModalMode;
  locale: Locale;
  initialPlan: 'starter' | 'business' | 'enterprise';
  initialInterval: 'monthly' | 'annual';
  initialModules: string[];
  sourceCta: string;
  onClose: () => void;
}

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

function makeIdemKey(prefix: string): string {
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${rand}`;
}

export function ConversionModals({
  mode,
  locale,
  initialPlan,
  initialInterval,
  initialModules,
  sourceCta,
  onClose,
}: ConversionModalsProps) {
  const isAr = locale === 'ar';
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Record<string, unknown> | null>(null);
  const idemKeyRef = useRef<string>('');

  // Shared fields
  const [fullName, setFullName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [country, setCountry] = useState('SD');
  const [honeypot, setHoneypot] = useState('');

  // Trial fields
  const [password, setPassword] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [planCode, setPlanCode] = useState<'starter' | 'business' | 'enterprise'>(initialPlan);
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'annual'>(initialInterval);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Demo fields
  const [companySize, setCompanySize] = useState<'small' | 'medium' | 'enterprise'>('medium');
  const [interestedModules, setInterestedModules] = useState<string[]>(initialModules);
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');

  // Contact fields
  const [topic, setTopic] = useState(isAr ? 'استفسار عن الباقات والتنفيذ' : 'Packages & Implementation');

  useEffect(() => {
    if (!mode) return;
    setErrorMsg(null);
    setConfirmation(null);
    setSubmitting(false);
    setPlanCode(initialPlan);
    setBillingInterval(initialInterval);
    setInterestedModules(initialModules);
    idemKeyRef.current = makeIdemKey(mode);
  }, [mode, initialPlan, initialInterval, initialModules]);

  useEffect(() => {
    if (!mode) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, onClose]);

  if (!mode) return null;

  function toggleModule(key: string) {
    setInterestedModules((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const apiBase = resolveApiBase();
      let endpoint = '/v1/public/trials';
      let payload: Record<string, unknown> = {};

      if (mode === 'trial') {
        endpoint = '/v1/public/trials';
        payload = {
          fullName,
          workEmail,
          companyName,
          password,
          country,
          currency,
          planCode,
          billingInterval,
          acceptedTerms,
          termsVersion: SITE_CONFIG.termsVersion,
          locale,
          website: honeypot,
        };
      } else if (mode === 'demo') {
        endpoint = '/v1/public/demo-requests';
        payload = {
          fullName,
          workEmail,
          companyName,
          country,
          companySize,
          planCode,
          billingInterval,
          interestedModules,
          message,
          phone,
          locale,
          sourceCta,
          website: honeypot,
        };
      } else {
        endpoint = '/v1/public/contact';
        payload = {
          fullName,
          workEmail,
          companyName,
          topic,
          message,
          locale,
          website: honeypot,
        };
      }

      const res = await fetch(`${apiBase}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-idempotency-key': idemKeyRef.current,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Unable to process your request.');
      }

      setConfirmation(data);
      if (mode === 'trial') {
        trackConversionEvent('trial_registration_completed', { planCode, billingInterval, locale });
      } else if (mode === 'demo') {
        trackConversionEvent('demo_request_submitted', { planCode, companySize, locale });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  }

  const title =
    mode === 'trial'
      ? isAr
        ? 'ابدأ التجربة المجانية لمدة 14 يوماً'
        : 'Start Your 14-Day Free Trial'
      : mode === 'demo'
      ? isAr
        ? 'احجز عرضاً توضيحياً مع شركة Value Plus Ltd'
        : 'Book a Demo with Value Plus Ltd'
      : isAr
      ? 'تواصل مع شركة Value Plus Ltd'
      : 'Contact Value Plus Ltd';

  return (
    <div
      className="hp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="conversion-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hp-modal">
        <div className="hp-modal-head">
          <div>
            <h2 id="conversion-modal-title" className="hp-h3" style={{ fontSize: '1.3rem', margin: 0 }}>
              {title}
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: 'var(--hp-muted)' }}>
              {mode === 'trial'
                ? isAr
                  ? 'سيتم تجهيز مساحة عمل معزولة لشركتك وفق الباقة المختارة.'
                  : 'Provisions an isolated ERP+ trial workspace aligned with your selected package.'
                : mode === 'demo'
                ? isAr
                  ? 'يُحفظ طلبك لدى شركة Value Plus Ltd للتواصل معك وتحديد موعد مؤكد.'
                  : 'Saves your demo enquiry with Value Plus Ltd so a consultant can confirm a session time.'
                : isAr
                ? 'أرسل استفسارك مباشرة أو تواصل مع شركة Value Plus Ltd عبر الموقع أو البريد الإلكتروني.'
                : 'Submit your enquiry below or reach Value Plus Ltd directly via website or email.'}
            </p>
          </div>
          <button
            type="button"
            className="hp-btn hp-btn-sm hp-btn-outline"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            ✕
          </button>
        </div>

        {errorMsg && (
          <div className="hp-alert hp-alert-error" role="alert">
            {errorMsg}
          </div>
        )}

        {confirmation ? (
          <div>
            <div className="hp-alert hp-alert-ok" role="status">
              {mode === 'trial' ? (
                <>
                  <strong>{isAr ? 'تم إنشاء مساحة عمل ERP+ التجريبية بنجاح!' : 'Your ERP+ trial workspace is ready!'}</strong>
                  <div style={{ marginTop: 8, fontSize: '0.86rem' }}>
                    <div>
                      <strong>{isAr ? 'رمز مساحة العمل (Tenant Code):' : 'Workspace Code:'}</strong>{' '}
                      <code>{String(confirmation.tenantCode)}</code>
                    </div>
                    <div>
                      <strong>{isAr ? 'الباقة المختارة:' : 'Selected Package:'}</strong>{' '}
                      {String(confirmation.planCode)} ({String(confirmation.billingInterval)})
                    </div>
                    <div>
                      <strong>{isAr ? 'مدة التجربة:' : 'Trial Period:'}</strong> {String(confirmation.trialDays)}{' '}
                      {isAr ? 'يوماً' : 'days'}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <strong>
                    {isAr
                      ? 'تم استلام وحفظ طلبك بنجاح (طلب مسجل — وليس موعداً مؤكداً بعد).'
                      : 'Enquiry received and saved (not yet a confirmed calendar appointment).'}
                  </strong>
                  <div style={{ marginTop: 8, fontSize: '0.86rem' }}>
                    <div>
                      <strong>{isAr ? 'الرقم المرجعي:' : 'Reference ID:'}</strong>{' '}
                      <code>{String(confirmation.referenceId)}</code>
                    </div>
                    <p style={{ margin: '6px 0 0' }}>
                      {isAr
                        ? 'سيتواصل معك مستشار من شركة Value Plus Ltd قريباً لتأكيد الموعد ومناقشة متطلباتك.'
                        : 'A Value Plus Ltd consultant will reach out to confirm a session time and review your requirements.'}
                    </p>
                  </div>
                </>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
              {mode === 'trial' && (
                <a href="/app" className="hp-btn hp-btn-primary">
                  {isAr ? 'تسجيل الدخول إلى مساحة العمل' : 'Sign In to Workspace'}
                </a>
              )}
              <button type="button" className="hp-btn hp-btn-outline" onClick={onClose}>
                {isAr ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            {/* Anti-spam honeypot */}
            <div className="hp-honeypot" aria-hidden="true">
              <label htmlFor="hp-website">Website</label>
              <input
                id="hp-website"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            <div className="hp-field-row">
              <div className="hp-field">
                <label htmlFor="hp-full-name">{isAr ? 'الاسم الكامل *' : 'Full Name *'}</label>
                <input
                  id="hp-full-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={isAr ? 'مثال: سارة أحمد' : 'e.g. Sara Ahmed'}
                />
              </div>
              <div className="hp-field">
                <label htmlFor="hp-work-email">{isAr ? 'البريد الإلكتروني للعمل *' : 'Work Email *'}</label>
                <input
                  id="hp-work-email"
                  type="email"
                  required
                  value={workEmail}
                  onChange={(e) => setWorkEmail(e.target.value)}
                  placeholder="name@company.com"
                />
              </div>
            </div>

            <div className="hp-field-row">
              <div className="hp-field">
                <label htmlFor="hp-company">{isAr ? 'اسم الشركة *' : 'Company Name *'}</label>
                <input
                  id="hp-company"
                  required={mode !== 'contact'}
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder={isAr ? 'اسم المنظمة أو الشركة' : 'Organisation name'}
                />
              </div>
              {mode !== 'contact' ? (
                <div className="hp-field">
                  <label htmlFor="hp-country">{isAr ? 'الدولة *' : 'Country *'}</label>
                  <select id="hp-country" value={country} onChange={(e) => setCountry(e.target.value)}>
                    <option value="SD">{isAr ? 'السودان (SD)' : 'Sudan (SD)'}</option>
                    <option value="SA">{isAr ? 'المملكة العربية السعودية (SA)' : 'Saudi Arabia (SA)'}</option>
                    <option value="AE">{isAr ? 'الإمارات العربية المتحدة (AE)' : 'United Arab Emirates (AE)'}</option>
                    <option value="EG">{isAr ? 'مصر (EG)' : 'Egypt (EG)'}</option>
                    <option value="QA">{isAr ? 'قطر (QA)' : 'Qatar (QA)'}</option>
                    <option value="GB">{isAr ? 'المملكة المتحدة (GB)' : 'United Kingdom (GB)'}</option>
                    <option value="US">{isAr ? 'الولايات المتحدة (US)' : 'United States (US)'}</option>
                    <option value="OTHER">{isAr ? 'دولة أخرى' : 'Other Country'}</option>
                  </select>
                </div>
              ) : (
                <div className="hp-field">
                  <label htmlFor="hp-topic">{isAr ? 'الموضوع *' : 'Topic *'}</label>
                  <input id="hp-topic" required value={topic} onChange={(e) => setTopic(e.target.value)} />
                </div>
              )}
            </div>

            {mode === 'trial' && (
              <>
                <div className="hp-field-row">
                  <div className="hp-field">
                    <label htmlFor="hp-plan">{isAr ? 'الباقة المختارة *' : 'Selected Package *'}</label>
                    <select
                      id="hp-plan"
                      value={planCode}
                      onChange={(e) => setPlanCode(e.target.value as 'starter' | 'business' | 'enterprise')}
                    >
                      <option value="starter">{isAr ? 'الباقة الأساسية (Starter)' : 'Starter (Small business)'}</option>
                      <option value="business">{isAr ? 'باقة الأعمال (Business)' : 'Business (Medium business)'}</option>
                      <option value="enterprise">{isAr ? 'باقة المؤسسات (Enterprise)' : 'Enterprise (Large organisation)'}</option>
                    </select>
                  </div>
                  <div className="hp-field">
                    <label htmlFor="hp-interval">{isAr ? 'دورة الفوترة المفضلة' : 'Preferred Billing Period'}</label>
                    <select
                      id="hp-interval"
                      value={billingInterval}
                      onChange={(e) => setBillingInterval(e.target.value as 'monthly' | 'annual')}
                    >
                      <option value="monthly">{isAr ? 'شهري' : 'Monthly'}</option>
                      <option value="annual">{isAr ? 'سنوي' : 'Annual'}</option>
                    </select>
                  </div>
                </div>

                <div className="hp-field-row">
                  <div className="hp-field">
                    <label htmlFor="hp-password">{isAr ? 'كلمة المرور (8 أحرف على الأقل) *' : 'Password (min 8 chars) *'}</label>
                    <input
                      id="hp-password"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                  <div className="hp-field">
                    <label htmlFor="hp-currency">{isAr ? 'عملة الفوترة' : 'Billing Currency'}</label>
                    <select id="hp-currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                      <option value="USD">USD</option>
                      <option value="SAR">SAR</option>
                      <option value="AED">AED</option>
                      <option value="SDG">SDG</option>
                      <option value="EUR">EUR</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 16 }}>
                  <input
                    id="hp-accept-terms"
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    style={{ marginTop: 4, width: 16, height: 16 }}
                  />
                  <label htmlFor="hp-accept-terms" style={{ fontSize: '0.84rem', color: 'var(--hp-muted)' }}>
                    {isAr ? (
                      <>
                        أوافق على <a href="/terms" target="_blank" rel="noopener noreferrer">شروط الخدمة</a> و{' '}
                        <a href="/privacy" target="_blank" rel="noopener noreferrer">سياسة الخصوصية</a> الخاصة بمنتج ERP+ (الإصدار {SITE_CONFIG.termsVersion}).
                      </>
                    ) : (
                      <>
                        I accept the ERP+ <a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Service</a> and{' '}
                        <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a> (version {SITE_CONFIG.termsVersion}).
                      </>
                    )}
                  </label>
                </div>
              </>
            )}

            {mode === 'demo' && (
              <>
                <div className="hp-field-row">
                  <div className="hp-field">
                    <label htmlFor="hp-size">{isAr ? 'حجم الشركة *' : 'Company Size *'}</label>
                    <select
                      id="hp-size"
                      value={companySize}
                      onChange={(e) => setCompanySize(e.target.value as 'small' | 'medium' | 'enterprise')}
                    >
                      <option value="small">{isAr ? 'شركة صغيرة (1–20 موظفاً)' : 'Small Business (1–20 staff)'}</option>
                      <option value="medium">{isAr ? 'شركة متوسطة (21–150 موظفاً)' : 'Medium Business (21–150 staff)'}</option>
                      <option value="enterprise">{isAr ? 'مؤسسة / مجموعة (150+ موظفاً)' : 'Large Enterprise (150+ staff)'}</option>
                    </select>
                  </div>
                  <div className="hp-field">
                    <label htmlFor="hp-phone">{isAr ? 'رقم التواصل (اختياري)' : 'Contact Number (Optional)'}</label>
                    <input
                      id="hp-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+249 / +966 ..."
                    />
                  </div>
                </div>

                <div className="hp-field">
                  <label>{isAr ? 'الوحدات التي تهمك' : 'Interested Modules'}</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {HOMEPAGE_MODULES.slice(0, 12).map((m) => {
                      const active = interestedModules.includes(m.catalogueCode);
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => toggleModule(m.catalogueCode)}
                          className="hp-badge"
                          style={{
                            cursor: 'pointer',
                            border: '1px solid var(--hp-border)',
                            background: active ? 'var(--hp-navy)' : 'var(--hp-bg)',
                            color: active ? '#FFFFFF' : 'var(--hp-navy)',
                          }}
                        >
                          <span className="ltr-inline">{m.catalogueCode}</span> · {pickText(m.name, locale)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="hp-field">
                  <label htmlFor="hp-demo-msg">{isAr ? 'متطلبات إضافية (اختياري)' : 'Requirements Message (Optional)'}</label>
                  <textarea
                    id="hp-demo-msg"
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={
                      isAr
                        ? 'اذكر عدد الفروع أو الكيانات أو متطلبات الترحيل والتكامل...'
                        : 'Share branch count, legal entities, migration or integration needs...'
                    }
                  />
                </div>
              </>
            )}

            {mode === 'contact' && (
              <>
                <div className="hp-field">
                  <label htmlFor="hp-contact-msg">{isAr ? 'رسالتك *' : 'Message *'}</label>
                  <textarea
                    id="hp-contact-msg"
                    rows={4}
                    required
                    minLength={10}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={isAr ? 'كيف يمكن لفريق Value Plus مساعدتك؟' : 'How can the Value Plus team assist you?'}
                  />
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--hp-muted)', margin: '0 0 14px' }}>
                  {isAr ? 'الجهة المشغّلة:' : 'Operator:'} <strong>{SITE_CONFIG.operatorName}</strong> ·{' '}
                  <a
                    className="ltr-inline"
                    href={SITE_CONFIG.corporateUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackConversionEvent('value_plus_website_selected', { location: 'contact_modal' })}
                  >
                    {SITE_CONFIG.corporateDisplay}
                  </a>{' '}
                  ·{' '}
                  <a className="ltr-inline" href={SITE_CONFIG.contactMailto}>
                    {SITE_CONFIG.contactEmail}
                  </a>
                </p>
              </>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="hp-btn hp-btn-outline" onClick={onClose}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="hp-btn hp-btn-primary" disabled={submitting}>
                {submitting
                  ? isAr
                    ? 'جاري الإرسال...'
                    : 'Submitting...'
                  : mode === 'trial'
                  ? isAr
                    ? 'إنشاء الحساب التجريبي'
                    : 'Create Trial Workspace'
                  : mode === 'demo'
                  ? isAr
                    ? 'إرسال طلب العرض التوضيحي'
                    : 'Submit Demo Request'
                  : isAr
                  ? 'إرسال الرسالة'
                  : 'Send Enquiry'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
