import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import { apiFetch } from '@/lib/api-client';
import { t } from '@/i18n';

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY;
const NATIVE_TOKEN_KEY = 'athlete-spa:native-push-token';
/** Must match `android.notification.channelId` in the backend's FCM payload. */
export const NATIVE_PUSH_CHANNEL_ID = 'default';

/** The high-importance Android channel FCM messages target (heads-up banners). Idempotent. */
export async function ensureNativePushChannel(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return;
  await PushNotifications.createChannel({
    id: NATIVE_PUSH_CHANNEL_ID,
    name: t('Powiadomienia'),
    importance: 4,
    visibility: 1,
  });
}

export interface TrayNotification {
  /** Same id again replaces the entry already in the tray. */
  id: number;
  title: string;
  body: string;
  /** App path opened when the entry is tapped (PetNotificationsBridge). */
  url?: string;
}

/**
 * Puts notifications in the system tray right away, on the channel the backend's
 * pushes use. Needs the OS notification permission; without it, nothing happens.
 * The permission is asked for in the settings and in chat, not here.
 */
export async function postToTray(items: TrayNotification[]): Promise<void> {
  const visible = items.filter((item) => item.title || item.body);
  if (visible.length === 0) return;
  try {
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;

    await ensureNativePushChannel();
    await LocalNotifications.schedule({
      notifications: visible.map((item) => ({
        id: item.id,
        title: item.title,
        body: item.body,
        channelId: NATIVE_PUSH_CHANNEL_ID,
        extra: { url: item.url },
      })),
    });
  } catch (error) {
    console.warn('Could not show a notification in the tray:', error);
  }
}

/** Whether this phone is registered for native push, i.e. the backend can reach it with the app closed. */
export function hasNativePushToken(): boolean {
  return window.localStorage.getItem(NATIVE_TOKEN_KEY) !== null;
}

async function sendNativeTokenToBackend(token: string): Promise<boolean> {
  window.localStorage.setItem(NATIVE_TOKEN_KEY, token);
  const response = await apiFetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      platform: Capacitor.getPlatform(),
      token,
      userAgent: navigator.userAgent,
    }),
  });
  return response.ok;
}

/**
 * Web Push (service worker + Push API) — the path for a regular browser tab.
 * Only about what the browser can do; whether the server has a VAPID key is a
 * separate question answered by `getVapidPublicKey`.
 */
export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/**
 * Why a Web Push subscription attempt ended the way it did:
 * - `unsupported`: this browser lacks the Push API (or the page isn't HTTPS)
 * - `not-configured`: the server has no VAPID key — nothing the user can fix
 * - `failed`: transient (network, push service) — worth retrying later
 */
export type PushSubscribeResult = 'ok' | 'unsupported' | 'not-configured' | 'failed';

let vapidKeyPromise: Promise<string | null> | null = null;

/**
 * The server's VAPID public key: the build-time env value when present,
 * otherwise asked from the backend (the single source of truth). Resolves
 * null when the server has none; throws when the backend can't be reached.
 */
function getVapidPublicKey(): Promise<string | null> {
  if (VAPID_PUBLIC_KEY) return Promise.resolve(VAPID_PUBLIC_KEY);
  if (!vapidKeyPromise) {
    vapidKeyPromise = (async () => {
      const response = await apiFetch('/api/push/vapid-public-key');
      if (response.status === 503 || response.status === 404) return null;
      if (!response.ok) throw new Error(`VAPID key request failed: ${response.status}`);
      const { publicKey } = (await response.json()) as { publicKey?: string };
      return publicKey || null;
    })();
    // Don't cache a failure — the next attempt should ask again.
    vapidKeyPromise.catch(() => {
      vapidKeyPromise = null;
    });
  }
  return vapidKeyPromise;
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const bytes = new Uint8Array(a);
  return bytes.length === b.length && bytes.every((byte, i) => byte === b[i]);
}

/**
 * Native push (FCM on Android / APNs on iOS) via the Capacitor plugin — the
 * path required inside the wrapped app. The in-page `Notification` API a
 * plain browser uses doesn't reflect the real OS notification permission
 * here and can't deliver anything while the WebView isn't running, so this
 * must go through `@capacitor/push-notifications` instead.
 */
export function isNativePushSupported(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('PushNotifications');
}

/** True when the OS already granted native notifications (e.g. Android <= 12 or previously allowed). */
export async function hasGrantedNativePushPermission(): Promise<boolean> {
  if (!isNativePushSupported()) return false;
  try {
    const permission = await PushNotifications.checkPermissions();
    return permission.receive === 'granted';
  } catch {
    return false;
  }
}

/** Web Push wants the VAPID key as a Uint8Array, not the base64url string it's handed out as. */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

/**
 * Registers the service worker (idempotent) and subscribes it to Web Push,
 * then hands the subscription to the backend so an admin can target this
 * device. The result says why it didn't work, so the UI can tell a browser
 * limitation from a server misconfiguration from a passing network error.
 */
export async function subscribeToPush(): Promise<PushSubscribeResult> {
  if (!isPushSupported()) return 'unsupported';

  try {
    const vapidKey = await getVapidPublicKey();
    if (!vapidKey) return 'not-configured';
    const applicationServerKey = urlBase64ToUint8Array(vapidKey);

    const registration = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    // A subscription made under a different VAPID key (rotated since) can
    // never be delivered to, and subscribing over it throws — drop it first.
    if (subscription && !sameKey(subscription.options.applicationServerKey, applicationServerKey)) {
      await subscription.unsubscribe();
      subscription = null;
    }
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey as BufferSource,
      });
    }

    const json = subscription.toJSON();
    const response = await apiFetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: json.keys,
        userAgent: navigator.userAgent,
      }),
    });

    return response.ok ? 'ok' : 'failed';
  } catch (error) {
    console.error('Push subscribe failed:', error);
    return 'failed';
  }
}

export async function unsubscribeFromPush(): Promise<void> {
  try {
    if (!('serviceWorker' in navigator)) return;
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    const subscription = await registration?.pushManager.getSubscription();
    const endpoint = subscription?.endpoint;

    await subscription?.unsubscribe();
    await apiFetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint }),
    });
  } catch (error) {
    console.error('Push unsubscribe failed:', error);
  }
}

/**
 * Outcome of a native FCM/APNs push subscription attempt:
 * - `ok`: permission granted, token obtained, and backend accepted it
 * - `unsupported`: not a native Capacitor platform or plugin unavailable
 * - `denied`: OS notification permission was not granted
 * - `failed`: transient registration or network error — worth keeping the preference and retrying later
 */
export type NativePushSubscribeResult = 'ok' | 'unsupported' | 'denied' | 'failed';

/**
 * Asks the OS for native notification permission (the system dialog, not
 * the web `Notification` prompt) and, once granted, registers this device
 * for FCM/APNs and hands the resulting token to the backend.
 */
export async function subscribeToNativePushWithStatus(): Promise<NativePushSubscribeResult> {
  if (!isNativePushSupported()) return 'unsupported';

  try {
    let permission = await PushNotifications.checkPermissions();
    if (permission.receive === 'prompt' || permission.receive === 'prompt-with-rationale') {
      permission = await PushNotifications.requestPermissions();
    }
    if (permission.receive !== 'granted') return 'denied';

    await ensureNativePushChannel();

    return await new Promise<NativePushSubscribeResult>((resolve) => {
      let settled = false;

      const finish = (result: NativePushSubscribeResult) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        void registrationHandle.then((l) => l.remove());
        void errorHandle.then((l) => l.remove());
        resolve(result);
      };

      const registrationHandle = PushNotifications.addListener('registration', async (token) => {
        try {
          finish((await sendNativeTokenToBackend(token.value)) ? 'ok' : 'failed');
        } catch {
          finish('failed');
        }
      });

      const errorHandle = PushNotifications.addListener('registrationError', (error) => {
        console.error('Native push registration error:', error);
        finish('failed');
      });

      const timeoutId = setTimeout(() => finish('failed'), 10_000);
      void PushNotifications.register();
    });
  } catch (error) {
    console.error('Native push subscribe failed:', error);
    return 'failed';
  }
}

export async function subscribeToNativePush(): Promise<boolean> {
  return (await subscribeToNativePushWithStatus()) === 'ok';
}

/**
 * Takes this device off the account: drops the token on the backend and
 * unregisters from FCM/APNs so nothing more is delivered. Also the logout
 * path — it reads the auth token synchronously, so call it before the
 * session is cleared. Does nothing if this device never registered.
 */
export async function unsubscribeFromNativePush(): Promise<void> {
  try {
    const token = window.localStorage.getItem(NATIVE_TOKEN_KEY);
    if (!token) return;
    window.localStorage.removeItem(NATIVE_TOKEN_KEY);
    const request = apiFetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    await Promise.allSettled([
      request,
      isNativePushSupported() ? PushNotifications.unregister() : Promise.resolve(),
    ]);
  } catch (error) {
    console.error('Native push unsubscribe failed:', error);
  }
}

export interface NativePushHandlers {
  /** A push arrived while the app is open. The plugin doesn't show it in the tray (no `alert` in `presentationOptions`); the handler decides, via `postToTray`. */
  onForeground: (notification: { title?: string; body?: string; data: Record<string, string> }) => void;
  /** The user tapped a notification in the tray. */
  onTap: (data: Record<string, string>) => void;
}

/**
 * Long-lived native push wiring, meant to run once per logged-in session:
 * creates the high-importance Android channel (heads-up banners), keeps the
 * backend in sync when FCM rotates the token, and surfaces foreground and
 * tapped notifications. Does nothing unless the OS permission is already
 * granted — the permission prompt stays in the profile toggle. Returns a
 * cleanup function.
 */
export async function startNativePushSession(handlers: NativePushHandlers): Promise<() => void> {
  if (!isNativePushSupported()) return () => {};

  try {
    const permission = await PushNotifications.checkPermissions();
    if (permission.receive !== 'granted') return () => {};

    await ensureNativePushChannel();

    const handles = await Promise.all([
      PushNotifications.addListener('registration', (token) => {
        sendNativeTokenToBackend(token.value).catch(() => {});
      }),
      PushNotifications.addListener('registrationError', (error) => {
        console.error('Native push registration error:', error);
      }),
      PushNotifications.addListener('pushNotificationReceived', (notification) => {
        handlers.onForeground({
          title: notification.title,
          body: notification.body,
          data: (notification.data ?? {}) as Record<string, string>,
        });
      }),
      PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
        handlers.onTap((action.notification.data ?? {}) as Record<string, string>);
      }),
    ]);

    // Emits the current token via the `registration` listener above.
    await PushNotifications.register();

    return () => {
      handles.forEach((handle) => void handle.remove());
    };
  } catch (error) {
    console.error('Native push session failed:', error);
    return () => {};
  }
}
