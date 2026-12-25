import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
// Puts the athlete's colour scheme on <html> before the first render.
import '@/lib/color-scheme';
// Reapplies the "keep the screen on" setting (Android).
import '@/lib/keep-awake';
import App from './App';
import { AnimateReveal } from '@/components/animate-reveal';
import { AppMotionConfig } from '@/components/motion';
// Installs the local reader for the downloaded exercise library before the first fetch.
import '@/lib/offline-exercises';
import { t } from '@/i18n';

// Lets globals.css switch off effects the Android WebView paints slowly.
if (Capacitor.getPlatform() === 'android') document.documentElement.classList.add('native-android');

document.title = t('Kluska - Panel Sportowca');

// Old path-style links (bookmarks, installed PWAs, push notifications) still
// arrive as /athlete/...; move them into the hash so the router sees them.
const { pathname, search, hash } = window.location;
if (pathname !== '/' && !pathname.endsWith('/index.html') && !hash) {
  window.history.replaceState(null, '', `/#${pathname}${search}`);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <AppMotionConfig>
        <App />
        <AnimateReveal />
      </AppMotionConfig>
    </HashRouter>
  </StrictMode>
);
