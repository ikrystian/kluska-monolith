import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Bell, MessageCircle } from 'lucide-react';
import { RowChevron } from '@/components/ui/pill';
import { useAuth } from '@/contexts/AuthContext';
import {
  hasPushNotificationsPreference,
  isPushNotificationsEnabled,
  PUSH_PREFERENCE_CHANGED_EVENT,
  setPushNotificationsEnabled,
} from '@/lib/app-permissions';
import { invalidateMatching } from '@/lib/cache-invalidation';
import { announcePushedNotification } from '@/lib/list-notifications';
import { trayId } from '@/lib/new-notifications';
import {
  hasGrantedNativePushPermission,
  isNativePushSupported,
  postToTray,
  startNativePushSession,
} from '@/lib/push';

function normalizeNotificationUrl(url: string | undefined): string | null {
  if (!url || !url.startsWith('/')) return null;
  if (url.startsWith('/trainer/chat')) {
    return `/athlete/chat${url.slice('/trainer/chat'.length)}`;
  }
  return url;
}

function conversationIdFromNotification(data: Record<string, string>, url: string | null): string | null {
  if (data.conversationId) return data.conversationId;
  if (!url?.startsWith('/athlete/chat')) return null;
  const queryIndex = url.indexOf('?');
  if (queryIndex < 0) return null;
  return new URLSearchParams(url.slice(queryIndex + 1)).get('conversationId');
}

/**
 * Tray ids for foreground pushes that aren't list entries (list entries use `trayId`).
 * Kept above trayId's range and clear of the fixed reminder ids.
 */
function foregroundPushTrayId(): number {
  return 2_000_000_000 + (Date.now() % 100_000_000);
}

function isViewingConversation(conversationId: string | null): boolean {
  if (!conversationId || typeof window === 'undefined') return false;
  const hash = window.location.hash;
  if (!hash.includes('/athlete/chat')) return false;
  const queryIndex = hash.indexOf('?');
  if (queryIndex < 0) return false;
  return new URLSearchParams(hash.slice(queryIndex + 1)).get('conversationId') === conversationId;
}

/**
 * Keeps native push alive for the whole logged-in session (not only while the
 * profile page is open): auto-registers when OS permission is already granted,
 * keeps FCM token synced, shows clickable foreground notifications (updating
 * chat state immediately) and, as well, a local notification in the tray while
 * the app is open, and deep-links when a tray notification is tapped.
 */
export function NativePushBridge() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const userId = user?.uid;
  // Bumped when the profile toggle switches push on or off, so the session
  // starts (or stops) right away instead of on the next app launch.
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const bump = () => setRevision((value) => value + 1);
    window.addEventListener(PUSH_PREFERENCE_CHANGED_EVENT, bump);
    return () => window.removeEventListener(PUSH_PREFERENCE_CHANGED_EVENT, bump);
  }, []);

  // If the user has never explicitly toggled push off and the OS already allows
  // notifications (e.g. Android <= 12 or previously granted), turn it on
  // automatically so incoming chat messages can be pushed immediately.
  useEffect(() => {
    if (!userId || isPushNotificationsEnabled() || hasPushNotificationsPreference() || !isNativePushSupported()) {
      return;
    }
    let cancelled = false;
    void hasGrantedNativePushPermission().then((granted) => {
      if (!cancelled && granted) {
        setPushNotificationsEnabled(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || !isPushNotificationsEnabled()) return;

    let cleanup: (() => void) | undefined;
    let cancelled = false;

    startNativePushSession({
      onForeground: ({ title, body, data }) => {
        const targetUrl = normalizeNotificationUrl(data.url);

        // An entry of the notification list: the bell catches up, and the tray gets it too.
        // Same id as showNewNotifications uses, so the entry isn't shown twice.
        if (data.notificationId) {
          announcePushedNotification(data.notificationId);
          void postToTray([
            {
              id: trayId(data.notificationId),
              title: title ?? '',
              body: body ?? '',
              url: targetUrl ?? undefined,
            },
          ]);
          return;
        }

        const isChat = data.type === 'chat' || Boolean(targetUrl?.startsWith('/athlete/chat'));
        if (isChat) {
          invalidateMatching((key) => key.startsWith('/api/conversations'));
          const conversationId = conversationIdFromNotification(data, targetUrl);
          if (isViewingConversation(conversationId)) return;
        }

        // The app is open, so the in-app banner below is the main notice; the tray entry
        // makes sure the message is also seen when the user is elsewhere on the phone.
        void postToTray([
          {
            id: foregroundPushTrayId(),
            title: title ?? '',
            body: body ?? '',
            url: targetUrl ?? undefined,
          },
        ]);

        const Icon = isChat ? MessageCircle : Bell;
        if (targetUrl) {
          toast.custom(
            (tInstance) => (
              <button
                type="button"
                onClick={() => {
                  toast.dismiss(tInstance.id);
                  navigate(targetUrl);
                }}
                className="flex w-full max-w-[92vw] items-start gap-3 rounded-2xl border border-border bg-popover px-4 py-3 text-left text-popover-foreground shadow-lg press-card"
              >
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md text-primary border border-border">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  {title && <span className="block truncate text-sm font-semibold">{title}</span>}
                  {body && <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{body}</span>}
                </span>
                <RowChevron className="self-center" />
              </button>
            ),
            { id: isChat ? `push-chat-${data.conversationId ?? 'msg'}` : undefined, duration: 6000 }
          );
          return;
        }

        toast(`${title ? `${title}\n` : ''}${body ?? ''}`.trim(), { icon: '🔔', duration: 6000 });
      },
      onTap: (data) => {
        const targetUrl = normalizeNotificationUrl(data.url);
        if (data.type === 'chat' || targetUrl?.startsWith('/athlete/chat')) {
          invalidateMatching((key) => key.startsWith('/api/conversations'));
        }
        if (targetUrl) navigate(targetUrl);
      },
    }).then((stop) => {
      if (cancelled) stop();
      else cleanup = stop;
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [userId, navigate, revision]);

  return null;
}
