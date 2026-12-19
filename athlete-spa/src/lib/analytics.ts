import { useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';

/**
 * Google Analytics 4 for the web build, only after the visitor agrees: until
 * then nothing is loaded from Google and no cookie is set. The answer comes
 * from AnalyticsConsentBanner and can be changed in the settings.
 *
 * gtag's own page tracking does not fit this app: routes live in the URL hash,
 * which GA drops from the page path, and the hash can carry values that must
 * not leave the app (the Google login `code`, conversation and user ids). So
 * page views are sent by hand, with an address built here.
 */

const MEASUREMENT_ID = 'G-24HRJP2EEE';

/** Campaign parameters — the only part of the query string GA gets to see. */
const CAMPAIGN_PARAM = /^(utm_\w+|gclid)$/;

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

/** Production web only: local work would skew the numbers, and the mobile app is not a web stream. */
export const isAnalyticsAvailable = import.meta.env.PROD && !Capacitor.isNativePlatform();

export type AnalyticsConsent = 'granted' | 'denied';

const CONSENT_KEY = 'athlete-spa:analytics-consent';
/** gtag.js checks this flag on `window` before every hit. */
const DISABLE_FLAG = `ga-disable-${MEASUREMENT_ID}`;

function readConsent(): AnalyticsConsent | null {
  try {
    const stored = localStorage.getItem(CONSENT_KEY);
    return stored === 'granted' || stored === 'denied' ? stored : null;
  } catch {
    return null;
  }
}

/** `null` until the visitor has answered. */
let consent = readConsent();
const listeners = new Set<() => void>();

let started = false;
let lastPath: string | null = null;

function gtag(..._args: unknown[]) {
  // gtag.js only understands the `arguments` object here, not a plain array.
  (window.dataLayer ??= []).push(arguments);
}

/** `/athlete/history/665f1c…` → `/athlete/history/:id`: no record ids, one row per screen in reports. */
function screenPath(pathname: string): string {
  return pathname
    .split('/')
    .map(segment => (/\d/.test(segment) || segment.length >= 20 ? ':id' : segment))
    .join('/');
}

function pageLocation(path: string, search: string): string {
  const campaign = new URLSearchParams();
  for (const source of [window.location.search, search]) {
    new URLSearchParams(source).forEach((value, key) => {
      if (CAMPAIGN_PARAM.test(key)) campaign.set(key, value);
    });
  }
  const query = campaign.toString();
  return `${window.location.origin}${path}${query ? `?${query}` : ''}`;
}

function start() {
  started = true;
  // The visitor agrees to visit statistics, not to advertising.
  gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  gtag('js', new Date());
  gtag('config', MEASUREMENT_ID, { send_page_view: false });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
  document.head.appendChild(script);
}

/** GA puts its cookies on the widest domain it can, so each parent domain is tried. */
function deleteCookies() {
  const names = document.cookie.split('; ').map(entry => entry.split('=')[0]).filter(name => /^_ga(_|$)/.test(name));
  const labels = window.location.hostname.split('.');
  for (const name of names) {
    const expired = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    document.cookie = expired;
    labels.forEach((_, i) => {
      document.cookie = `${expired}; domain=${labels.slice(i).join('.')}`;
    });
  }
}

function applyConsent(next: AnalyticsConsent | null) {
  consent = next;
  (window as unknown as Record<string, unknown>)[DISABLE_FLAG] = next !== 'granted';
  if (next !== 'granted') {
    lastPath = null;
    deleteCookies();
  }
  listeners.forEach(listener => listener());
}

export function setAnalyticsConsent(next: AnalyticsConsent) {
  try {
    localStorage.setItem(CONSENT_KEY, next);
  } catch {
    // Storage unavailable: the answer lasts until the app restarts.
  }
  applyConsent(next);
}

if (isAnalyticsAvailable) {
  // The answer was changed in another tab.
  window.addEventListener('storage', event => {
    if (event.key === CONSENT_KEY || event.key === null) applyConsent(readConsent());
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAnalyticsConsent(): AnalyticsConsent | null {
  return useSyncExternalStore(subscribe, () => consent);
}

/** Reports a screen; repeated calls for the same one (a changed tab or filter) count once. */
export function trackPageView(pathname: string, search: string) {
  if (!isAnalyticsAvailable || consent !== 'granted') return;
  const path = screenPath(pathname);
  if (path === lastPath) return;
  lastPath = path;

  // Set before `config`, so events GA collects on its own (scrolls, outbound
  // clicks) carry the cleaned address too, never the raw one.
  gtag('set', { page_location: pageLocation(path, search) });
  if (!started) start();
  gtag('event', 'page_view');
}
