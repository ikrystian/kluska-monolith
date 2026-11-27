import { useEffect, useState } from 'react';
import { Bell, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  hasPushNotificationsPreference,
  isBrowserNotificationSupported,
  isPushNotificationsEnabled,
  PUSH_PREFERENCE_CHANGED_EVENT,
  setPushNotificationsEnabled,
} from '@/lib/app-permissions';
import { isNativePushSupported, subscribeToNativePushWithStatus, subscribeToPush } from '@/lib/push';
import { t } from '@/i18n';

let promptedThisSession = false;

export function ChatPushBanner() {
  const { toast } = useToast();
  const [pushOn, setPushOn] = useState(() => isPushNotificationsEnabled());
  const [isEnabling, setIsEnabling] = useState(false);

  const nativeSupported = isNativePushSupported();
  const pushSupported = nativeSupported || isBrowserNotificationSupported();

  useEffect(() => {
    const sync = () => setPushOn(isPushNotificationsEnabled());
    window.addEventListener(PUSH_PREFERENCE_CHANGED_EVENT, sync);
    return () => window.removeEventListener(PUSH_PREFERENCE_CHANGED_EVENT, sync);
  }, []);

  // On native Android/iOS, prompt once when opening Chat if the user hasn't
  // made a push notification choice yet so new chat messages arrive as push.
  useEffect(() => {
    if (!nativeSupported || pushOn || hasPushNotificationsPreference() || promptedThisSession) return;
    promptedThisSession = true;
    void subscribeToNativePushWithStatus().then((result) => {
      if (result === 'ok') {
        setPushNotificationsEnabled(true);
      } else if (result === 'denied') {
        setPushNotificationsEnabled(false);
      }
    });
  }, [nativeSupported, pushOn]);

  if (!pushSupported || pushOn) return null;

  const handleEnable = async () => {
    setIsEnabling(true);
    try {
      if (nativeSupported) {
        const result = await subscribeToNativePushWithStatus();
        const subscribed = result === 'ok';
        setPushNotificationsEnabled(subscribed);
        if (result === 'denied' || result === 'unsupported') {
          toast({
            title: t('Brak zgody na powiadomienia'),
            description: t('Włącz powiadomienia dla aplikacji w ustawieniach systemowych telefonu.'),
            variant: 'destructive',
          });
        } else if (result === 'failed') {
          toast({
            title: t('Nie udało się aktywować powiadomień'),
            description: t('Nie udało się połączyć z usługą powiadomień. Spróbuj ponownie za chwilę.'),
            variant: 'destructive',
          });
        }
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setPushNotificationsEnabled(false);
        toast({
          title: t('Brak zgody na powiadomienia'),
          description: t('Włącz powiadomienia dla aplikacji w ustawieniach systemowych.'),
          variant: 'destructive',
        });
        return;
      }

      const result = await subscribeToPush();
      const subscribed = result === 'ok';
      setPushNotificationsEnabled(subscribed);
      if (!subscribed) {
        toast({
          title: t('Nie udało się aktywować powiadomień'),
          description: t('Nie udało się połączyć z usługą powiadomień. Spróbuj ponownie za chwilę.'),
          variant: 'destructive',
        });
      }
    } finally {
      setIsEnabling(false);
    }
  };

  return (
    <div className="shrink-0 border-b border-border/50 bg-secondary/40 px-4 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
            <Bell className="h-4 w-4" />
          </span>
          <p className="text-xs leading-snug text-muted-foreground">
            {t('Włącz powiadomienia push, aby dostawać alerty o nowych wiadomościach.')}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={handleEnable}
          disabled={isEnabling}
          className="h-8 shrink-0 rounded-full px-3 text-xs font-semibold"
        >
          {isEnabling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t('Włącz')}
        </Button>
      </div>
    </div>
  );
}
