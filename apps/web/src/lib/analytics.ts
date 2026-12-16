export type ConsentState = 'unknown' | 'accepted' | 'declined';

export type ConversionEventName =
  | 'trial_cta_selected'
  | 'demo_cta_selected'
  | 'plan_selected'
  | 'module_explored'
  | 'trial_registration_completed'
  | 'demo_request_submitted'
  | 'value_plus_website_selected';

const CONSENT_KEY = 'erp_plus_analytics_consent_v1';

export function getAnalyticsConsent(): ConsentState {
  if (typeof window === 'undefined') return 'unknown';
  const stored = window.localStorage.getItem(CONSENT_KEY);
  if (stored === 'accepted' || stored === 'declined') return stored;
  return 'unknown';
}

export function setAnalyticsConsent(state: 'accepted' | 'declined'): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CONSENT_KEY, state);
}

/**
 * Consent-gated conversion event tracker.
 * Never transmits personal form values (names, emails, phones, messages).
 */
export function trackConversionEvent(
  event: ConversionEventName,
  metadata: Record<string, string | boolean | number> = {},
): void {
  if (typeof window === 'undefined') return;
  if (getAnalyticsConsent() !== 'accepted') return;

  const payload = {
    event,
    timestamp: new Date().toISOString(),
    path: window.location.pathname,
    ...metadata,
  };

  // Push to window.dataLayer if an approved analytics container is attached
  const w = window as unknown as { dataLayer?: Array<Record<string, unknown>> };
  if (Array.isArray(w.dataLayer)) {
    w.dataLayer.push(payload);
  }
}
