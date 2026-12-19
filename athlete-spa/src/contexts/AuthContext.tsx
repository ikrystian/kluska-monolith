import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { collectClientInfo } from '@/lib/client-info';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import {
  apiFetch,
  apiFetchRemote,
  clearStoredToken,
  getApiBaseUrl,
  getRememberMePreference,
  getStoredToken,
  setRememberMePreference,
  setUnauthorizedHandler,
  storeToken,
} from '@/lib/api-client';
import { getDeviceId } from '@/lib/device-id';
import { clearPersistedCache } from '@/lib/swr-cache';
import { clearMemoryCache, invalidateAfterMutation, invalidateMatching } from '@/lib/cache-invalidation';
import { clearOfflineQueue } from '@/lib/offline-queue';
import { clearOfflineExerciseData } from '@/lib/offline-exercises';
import { clearPetWidget } from '@/lib/pet-widget';
import { unsubscribeFromNativePush } from '@/lib/push';
import { cancelLocalReminders } from '@/lib/local-reminders';
import { cancelPetNotifications } from '@/lib/pet-notifications';
import { clearHealthLocalState } from '@/lib/health-sync';
import { t } from '@/i18n';

/**
 * Set while the app is used in guest mode, so an expired guest token can be
 * silently re-issued from the device id on the next launch (guests have no
 * password to log back in with).
 */
const GUEST_MODE_KEY = 'athlete-spa:guest-mode';

/**
 * Marks that this session entered through one of the two flows that should see
 * the intro wizard: choosing "continue as guest" on the login screen, or a
 * brand-new account's first login. `AthleteLayout` routes to
 * `/athlete/onboarding` only while this is set and the profile isn't complete —
 * so pre-existing accounts that never had `onboardingCompleted` are left alone.
 * Cleared once onboarding is submitted, and on logout.
 */
export const ONBOARDING_PENDING_KEY = 'athlete-spa:onboarding-pending';

/**
 * Set when the athlete skips the onboarding wizard. The dashboard then shows a
 * reminder card that reopens the wizard. Cleared on completion and on logout.
 */
export const ONBOARDING_SKIPPED_KEY = 'athlete-spa:onboarding-skipped';

export interface AuthUser {
  uid: string;
  email: string;
  name: string;
  role: 'athlete' | 'trainer' | 'admin';
  isGuest?: boolean;
}

interface TokenPayload {
  sub: string;
  email: string;
  name: string;
  role: 'athlete' | 'trainer' | 'admin';
  isGuest?: boolean;
  exp: number;
}

function decodeToken(token: string): TokenPayload | null {
  try {
    const payload = token.split('.')[1];
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64));
  } catch {
    return null;
  }
}

function userFromToken(token: string): AuthUser | null {
  const payload = decodeToken(token);
  if (!payload) return null;
  if (payload.exp * 1000 < Date.now()) return null;

  return {
    uid: payload.sub,
    email: payload.email,
    name: payload.name,
    role: payload.role,
    isGuest: payload.isGuest,
  };
}

export class AuthError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
  }
}

export interface GoogleAuthResult {
  user: AuthUser;
  isNewAccount: boolean;
  upgradedGuest: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  isUserLoading: boolean;
  userError: null;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<AuthUser>;
  loginAsGuest: () => Promise<AuthUser>;
  startGoogleAuth: (from?: 'login' | 'register') => Promise<void>;
  completeGoogleAuth: (code: string) => Promise<GoogleAuthResult>;
  /** Switches the signed-in athlete's account to a trainer account. One way. */
  becomeTrainer: () => Promise<AuthUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Exchanges this device's identifier for a guest Bearer token. The backend
 * creates the per-device athlete account on first call and reuses it after
 * that, so the guest's data survives app restarts and token expiry.
 */
async function requestGuestToken(): Promise<AuthUser> {
  const deviceId = await getDeviceId();
  const response = await apiFetch('/api/auth/guest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceId }),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}) as { error?: string });
    throw new Error(body.error || t('Nie udało się uruchomić trybu gościa.'));
  }

  const { token } = await response.json();
  const decoded = userFromToken(token);
  if (!decoded) {
    throw new Error(t('Otrzymano nieprawidłowy token logowania.'));
  }

  // Guests can't log back in, so their session is always kept.
  storeToken(token, true);
  localStorage.setItem(GUEST_MODE_KEY, '1');
  return decoded;
}

/**
 * Replaces next-auth's session cookie for this SPA: a JWT Bearer token
 * (from POST /api/auth/token) kept in localStorage, or in sessionStorage
 * when "Zapamiętaj mnie" is off (see api-client.ts). `useUser()` below
 * mirrors the exact shape the ported pages/hooks/contexts already expect
 * from db-hooks.tsx's next-auth-backed `useUser()`, so nothing downstream
 * needs to change.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isUserLoading, setIsUserLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      const token = getStoredToken();
      if (token) {
        const decoded = userFromToken(token);
        if (decoded) {
          setUser(decoded);
          setIsUserLoading(false);
          return;
        }
        clearStoredToken();
      }

      // Guest sessions are bound to the device, not to credentials — when the
      // token is gone or expired, re-issue one for the same device account.
      if (localStorage.getItem(GUEST_MODE_KEY)) {
        try {
          const guestUser = await requestGuestToken();
          if (!cancelled) setUser(guestUser);
        } catch {
          // Backend unreachable — leave the user logged out; the login page
          // offers guest mode again.
        }
      }

      if (!cancelled) setIsUserLoading(false);
    };

    restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = async (email: string, password: string, rememberMe = false): Promise<AuthUser> => {
    const response = await apiFetch('/api/auth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, rememberMe }),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}) as { error?: string; code?: string });
      throw new AuthError(body.error || t('Nieprawidłowy adres e-mail lub hasło.'), body.code);
    }

    const { token } = await response.json();
    const decoded = userFromToken(token);
    if (!decoded) {
      throw new Error(t('Otrzymano nieprawidłowy token logowania.'));
    }

    storeToken(token, rememberMe);
    setRememberMePreference(rememberMe);
    localStorage.removeItem(GUEST_MODE_KEY);
    setUser(decoded);
    return decoded;
  };

  const loginAsGuest = async (): Promise<AuthUser> => {
    const guestUser = await requestGuestToken();
    // Explicit guest sign-in from the login screen — show the intro wizard.
    // (Silent token re-issue on relaunch goes through requestGuestToken
    // directly and deliberately does not set this.)
    localStorage.setItem(ONBOARDING_PENDING_KEY, '1');
    setUser(guestUser);
    return guestUser;
  };

  const startGoogleAuth = async (from: 'login' | 'register' = 'login'): Promise<void> => {
    const params = new URLSearchParams({ from });
    if (user?.isGuest) {
      const token = getStoredToken();
      if (token) params.set('token', token);
    }

    if (Capacitor.isNativePlatform()) {
      params.set('platform', 'capacitor');
      await Browser.open({ url: `${getApiBaseUrl()}/api/auth/google/connect?${params}` });
    } else {
      params.set('returnTo', `${window.location.origin}${window.location.pathname}`);
      window.location.assign(`${getApiBaseUrl()}/api/auth/google/connect?${params}`);
    }
  };

  const completeGoogleAuth = async (code: string): Promise<GoogleAuthResult> => {
    // A new account's consent record (GDPR) gets the device and app it was made on.
    const client = await collectClientInfo().catch(() => undefined);
    const response = await apiFetchRemote('/api/auth/google/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, client }),
    });

    const body = await response.json().catch(() => ({}) as {
      token?: string;
      isNewAccount?: boolean;
      upgradedGuest?: boolean;
      error?: string;
    });

    if (!response.ok || !body.token) {
      throw new AuthError(body.error || t('Nie udało się zalogować przez Google.'));
    }

    const decoded = userFromToken(body.token);
    if (!decoded) {
      throw new AuthError(t('Otrzymano nieprawidłowy token logowania.'));
    }

    const isNewAccount = Boolean(body.isNewAccount);
    const upgradedGuest = Boolean(body.upgradedGuest);
    const wasGuest = Boolean(localStorage.getItem(GUEST_MODE_KEY));

    if (wasGuest && !upgradedGuest) {
      clearPersistedCache();
      clearMemoryCache();
      clearOfflineQueue();
      clearOfflineExerciseData();
      localStorage.removeItem(ONBOARDING_PENDING_KEY);
      localStorage.removeItem(ONBOARDING_SKIPPED_KEY);
    }

    storeToken(body.token, true);
    setRememberMePreference(true);
    localStorage.removeItem(GUEST_MODE_KEY);
    if (isNewAccount) {
      localStorage.setItem(ONBOARDING_PENDING_KEY, '1');
    }

    setUser(decoded);
    if (upgradedGuest) {
      invalidateMatching((key) => key.startsWith('/api/'));
    }

    return { user: decoded, isNewAccount, upgradedGuest };
  };

  const becomeTrainer = async (): Promise<AuthUser> => {
    const path = '/api/account/become-trainer';
    // Not `apiFetch`: it would start re-reading the cache while the athlete
    // token is still the stored one.
    const response = await apiFetchRemote(path, { method: 'POST' });
    const body = await response.json().catch(() => ({}) as { token?: string; error?: string });

    if (!response.ok) {
      throw new AuthError(body.error || t('Nie udało się zmienić typu konta.'));
    }

    // The role is part of the token, so the session continues on a new one.
    const decoded = body.token ? userFromToken(body.token) : null;
    if (!decoded) {
      throw new AuthError(t('Otrzymano nieprawidłowy token logowania.'));
    }

    // Same storage as the token it replaces ("Zapamiętaj mnie" on or off).
    storeToken(body.token, getRememberMePreference());
    setUser(decoded);
    // Everything cached was read as an athlete.
    invalidateAfterMutation(path);
    return decoded;
  };

  const logout = () => {
    const wasGuest = !!localStorage.getItem(GUEST_MODE_KEY);
    // The home-screen widget must not keep showing this account's pet.
    void clearPetWidget();
    // This device must stop receiving the account's pushes and reminders.
    // First, while the auth token is still there for the backend call.
    void unsubscribeFromNativePush();
    void cancelLocalReminders();
    void cancelPetNotifications().catch(() => undefined);

    if (wasGuest) {
      // Preserve the device-id so the hardware binding survives the wipe
      // (Capacitor caches it here; losing it would re-generate a new UUID
      // which could diverge from the native platform identifier).
      const deviceId = localStorage.getItem('athlete-spa:device-id');
      const rememberMe = getRememberMePreference();
      localStorage.clear();
      if (deviceId) {
        localStorage.setItem('athlete-spa:device-id', deviceId);
      }
      setRememberMePreference(rememberMe);
      clearStoredToken();
    } else {
      clearStoredToken();
      localStorage.removeItem(GUEST_MODE_KEY);
      localStorage.removeItem(ONBOARDING_PENDING_KEY);
      localStorage.removeItem(ONBOARDING_SKIPPED_KEY);
    }

    // The persisted SWR snapshot holds the previous account's data; without
    // this the next sign-in on the same device would render it before the
    // first fetch lands.
    clearPersistedCache();
    clearMemoryCache();
    // Pending writes belong to the account that made them; replaying them
    // under whoever signs in next would attribute data to the wrong athlete.
    clearOfflineQueue();
    // The offline exercise pack holds this account's private/trainer exercises.
    clearOfflineExerciseData();
    // This phone must not go on uploading Health Connect data for whoever signs in next.
    clearHealthLocalState();

    setUser(null);
  };

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isUserLoading,
      userError: null,
      login,
      loginAsGuest,
      startGoogleAuth,
      completeGoogleAuth,
      becomeTrainer,
      logout,
    }),
    [user, isUserLoading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

/** Drop-in replacement for db-hooks.tsx's next-auth-backed `useUser()`. */
export function useUser() {
  const { user, isUserLoading, userError } = useAuth();
  return { user, isUserLoading, userError };
}
