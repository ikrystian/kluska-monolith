import { useEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Camera as CameraPlugin } from '@capacitor/camera';
import { useTheme } from 'next-themes';
import { BarChart3, Bell, CalendarClock, Camera, Eye, Globe, Languages, Lightbulb, Lock, Mail, MapPin, Monitor, Moon, Palette, RotateCcw, Smartphone, Sun, SwatchBook, TimerOff, TrendingUp, Users, Vibrate, Volume2, VolumeX, Watch, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { ColorSchemePicker } from '@/components/color-scheme-picker';
import { SegmentedControl } from '@/components/ui/segmented';
import { useToast } from '@/hooks/use-toast';
import { haptic, isHapticsEnabled, isHapticsSupported, setHapticsEnabled } from '@/lib/haptics';
import {
  isBrowserNotificationSupported,
  isLocationSharingEnabled,
  isPushNotificationsEnabled,
  getRestCue,
  isWeeklySummaryEnabled,
  isWorkoutRemindersEnabled,
  setLocationSharingEnabled,
  setPushNotificationsEnabled,
  setRestCue,
  type RestCue,
  setWeeklySummaryEnabled,
  setWorkoutRemindersEnabled,
} from '@/lib/app-permissions';
import { isAnalyticsAvailable, setAnalyticsConsent, useAnalyticsConsent } from '@/lib/analytics';
import { isKeepAwakeEnabled, isKeepAwakeSupported, setKeepAwakeEnabled } from '@/lib/keep-awake';
import { resyncLocalReminders } from '@/lib/local-reminders';
import {
  isNativePushSupported,
  subscribeToNativePushWithStatus,
  subscribeToPush,
  unsubscribeFromNativePush,
  unsubscribeFromPush,
} from '@/lib/push';
import { isNativeCueAudioAvailable, playVibrationCue } from '@/lib/cue-audio';
import {
  isWorkoutNotificationEnabled,
  isWorkoutNotificationSupported,
  requestWorkoutNotificationPermission,
  setWorkoutNotificationEnabled,
} from '@/lib/workout-notification';
import { useDoc, useUser } from '@/lib/db-hooks';
import type { ProfileVisibility, UserProfile } from '@/models/types';
import { areToursEnabled, saveTourPrefs } from '@/lib/tours/storage';
import { saveProfileFields, saveProfileFieldsNow } from '@/lib/profile-fields';
import { getLanguage, LANGUAGES, setLanguage, t, tc, type Language } from '@/i18n';
import { SettingsGroup, SettingsRow } from './profile-ui';
import { TourAnchor } from '@/components/tour/TourAnchor';

const THEME_OPTIONS = [
  { id: 'light', label: t('Jasny'), icon: Sun },
  { id: 'dark', label: t('Ciemny'), icon: Moon },
  { id: 'system', label: t('System'), icon: Monitor },
] as const;

const C = {
  language: 'hsl(var(--chart-2))',
  theme: 'hsl(var(--chart-4))',
  scheme: 'hsl(var(--primary))',
  haptics: 'hsl(var(--primary))',
  keepAwake: 'hsl(var(--chart-4))',
  sound: 'hsl(var(--chart-2))',
  location: '#0EA5E9',
  camera: '#8B5CF6',
  notify: 'hsl(var(--chart-5))',
  tours: 'hsl(var(--volt))',
  analytics: 'hsl(var(--chart-2))',
  visibility: 'hsl(var(--primary))',
};

/** Icon, title and description of a settings row whose control sits underneath. */
function PickerHeader({
  icon: RowIcon,
  color,
  title,
  description,
}: {
  icon: LucideIcon;
  color: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <span
        className="grid w-6 shrink-0 place-items-center"
        style={{ color }}
      >
        <RowIcon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold leading-snug">{title}</p>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
    </div>
  );
}

/** A settings row whose control is a segmented choice between a few options. */
function ChoicePicker<T extends string>({
  icon,
  color,
  title,
  description,
  ariaLabel,
  options,
  value,
  onChange,
}: {
  icon: LucideIcon;
  color: string;
  title: string;
  description?: string;
  ariaLabel: string;
  options: readonly { id: T; label: string; icon?: LucideIcon }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="py-3.5">
      <PickerHeader icon={icon} color={color} title={title} description={description} />
      <SegmentedControl
        label={ariaLabel}
        options={options.map(({ id, label, icon: optionIcon }) => ({ value: id, label, icon: optionIcon }))}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}

/**
 * App language. The names are each language's own, so the row is readable
 * whatever language the app is in; picking one restarts the app in it.
 */
function LanguagePicker() {
  return (
    <ChoicePicker<Language>
      icon={Languages}
      color={C.language}
      title={t('Język')}
      description={t('Po zmianie aplikacja uruchomi się ponownie.')}
      ariaLabel={t('Język aplikacji')}
      options={LANGUAGES}
      value={getLanguage()}
      onChange={(next) => {
        haptic('tap');
        setLanguage(next);
      }}
    />
  );
}

function ThemePicker() {
  const { theme, setTheme } = useTheme();
  return (
    <ChoicePicker
      icon={Palette}
      color={C.theme}
      title={t('Motyw')}
      ariaLabel={t('Motyw aplikacji')}
      options={THEME_OPTIONS}
      value={(theme ?? 'dark') as (typeof THEME_OPTIONS)[number]['id']}
      onChange={setTheme}
    />
  );
}

/** The two accent colours of the app; applies at once and stays on this device. */
function ColorSchemeRow() {
  return (
    <div className="py-3.5">
      <PickerHeader icon={SwatchBook} color={C.scheme} title={t('Barwy')} description={t('Kolor przycisków i postępów.')} />
      <ColorSchemePicker />
    </div>
  );
}

const VISIBILITY_OPTIONS = [
  { id: 'everyone', label: tc('kto widzi profil', 'Wszyscy'), icon: Globe },
  { id: 'friends', label: t('Znajomi'), icon: Users },
  { id: 'nobody', label: tc('kto widzi profil', 'Nikt'), icon: Lock },
] as const satisfies readonly { id: ProfileVisibility; label: string; icon: LucideIcon }[];

const VISIBILITY_HINT: Record<ProfileVisibility, string> = {
  everyone: t('Treningi, rekordy i statystyki zobaczy każdy, kto ma link do profilu, także bez konta.'),
  friends: t('Treningi, rekordy i statystyki zobaczą tylko znajomi. Nie ma Cię też w rankingu.'),
  nobody: t('Treningów, rekordów i statystyk nie zobaczą nawet znajomi. Nie ma Cię też w rankingu.'),
};

/** Who sees the athlete's training. A failed save goes back to the old choice and says so. */
function ProfileVisibilityPicker({ uid, value }: { uid: string; value: ProfileVisibility }) {
  const { toast } = useToast();
  const [saving, setSaving] = useState<ProfileVisibility | null>(null);
  const shown = saving ?? value;

  const change = async (next: ProfileVisibility) => {
    if (saving || next === value) return;
    haptic('tap');
    setSaving(next);
    const saved = await saveProfileFieldsNow(uid, { profileVisibility: next });
    setSaving(null);
    if (saved) return;
    toast({
      title: t('Nie udało się zmienić ustawienia'),
      description: t('Profil widzą te same osoby co dotąd. Sprawdź połączenie i spróbuj ponownie.'),
      variant: 'destructive',
    });
  };

  return (
    <ChoicePicker<ProfileVisibility>
      icon={Eye}
      color={C.visibility}
      title={t('Kto widzi Twój profil')}
      description={VISIBILITY_HINT[shown]}
      ariaLabel={t('Kto widzi Twój profil')}
      options={VISIBILITY_OPTIONS}
      value={shown}
      onChange={change}
    />
  );
}

const REST_CUE_OPTIONS = [
  { id: 'sound', label: t('Dźwięk'), icon: Volume2 },
  { id: 'vibration', label: t('Wibracje'), icon: Vibrate },
  { id: 'none', label: tc('sygnał końca przerwy', 'Brak'), icon: VolumeX },
] as const satisfies readonly { id: RestCue; label: string; icon: LucideIcon }[];

export function AppSettingsSections() {
  const { toast } = useToast();
  const hapticsSupported = useMemo(() => isHapticsSupported(), []);
  const pushSupported = useMemo(() => isNativePushSupported() || isBrowserNotificationSupported(), []);
  const [hapticsOn, setHapticsOn] = useState(() => isHapticsEnabled());
  const keepAwakeSupported = useMemo(() => isKeepAwakeSupported(), []);
  const [keepAwakeOn, setKeepAwakeOn] = useState(() => isKeepAwakeEnabled());
  const analyticsConsent = useAnalyticsConsent();
  const account = useUser().user;
  const uid = account?.uid;
  const { data: profile } = useDoc<UserProfile>('users', uid ?? null);
  const toursOn = areToursEnabled(profile);
  // On unless switched off; guests have no address to write to.
  const emailUpdatesOn = profile?.emailProductUpdates !== false;
  const canGetEmail = Boolean(uid) && !account?.isGuest;
  const hasPublicProfile = profile?.role === 'athlete';
  const [restCue, setRestCueState] = useState<RestCue>(() => getRestCue());
  // Natively the rest-over vibration doesn't go through navigator.vibrate.
  const restVibrationSupported = useMemo(() => hapticsSupported || isNativeCueAudioAvailable(), [hapticsSupported]);
  const [locationSharingOn, setLocationSharingOn] = useState(() => isLocationSharingEnabled());
  const [isRequestingLocation, setIsRequestingLocation] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [isRequestingCamera, setIsRequestingCamera] = useState(false);
  const [pushOn, setPushOn] = useState(() => isPushNotificationsEnabled());
  const [workoutRemindersOn, setWorkoutRemindersOn] = useState(() => isWorkoutRemindersEnabled());
  const [weeklySummaryOn, setWeeklySummaryOn] = useState(() => isWeeklySummaryEnabled());
  const workoutNotificationSupported = useMemo(() => isWorkoutNotificationSupported(), []);
  const [workoutNotificationOn, setWorkoutNotificationOn] = useState(() => isWorkoutNotificationEnabled());

  // Keeps the server-side subscription in sync with a previously-granted
  // preference — covers a fresh app restart or the push subscription having
  // expired, both of which should resubscribe silently without re-prompting
  // (permission is already granted at this point, so neither call below
  // shows the user anything).
  useEffect(() => {
    if (!pushOn) return;
    // A transient failure (offline at launch) keeps the preference — the
    // next launch retries — instead of silently switching notifications off.
    const resubscribe = isNativePushSupported()
      ? subscribeToNativePushWithStatus().then((result) => result === 'ok' || result === 'failed')
      : subscribeToPush().then((result) => result === 'ok' || result === 'failed');
    resubscribe.then((subscribed) => {
      if (!subscribed) {
        setPushOn(false);
        setPushNotificationsEnabled(false);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The camera switch mirrors the real OS permission (no local preference), so re-read it on mount
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      CameraPlugin.checkPermissions()
        .then((status) => setCameraOn(status.camera === 'granted'))
        .catch(() => undefined);
    } else if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'camera' as PermissionName })
        .then((status) => {
          setCameraOn(status.state === 'granted');
          status.onchange = () => setCameraOn(status.state === 'granted');
        })
        .catch(() => undefined);
    }
  }, []);

  const handleCameraToggle = async (checked: boolean) => {
    if (!checked) {
      // An app can't revoke its own OS permission — point the user to system settings
      toast({
        title: t('Wyłączanie dostępu do aparatu'),
        description: Capacitor.isNativePlatform()
          ? t('Cofnij uprawnienie aparatu w ustawieniach systemowych: Aplikacje → LeniwaKluska → Uprawnienia.')
          : t('Cofnij uprawnienie aparatu w ustawieniach przeglądarki (ikona kłódki/ustawień strony przy pasku adresu).'),
      });
      return;
    }
    setIsRequestingCamera(true);
    try {
      if (Capacitor.isNativePlatform()) {
        const status = await CameraPlugin.requestPermissions({ permissions: ['camera'] });
        const granted = status.camera === 'granted';
        setCameraOn(granted);
        if (!granted) {
          toast({
            title: t('Brak dostępu do aparatu'),
            description: t('Włącz uprawnienie aparatu dla aplikacji w ustawieniach systemowych, aby skanować kody produktów.'),
            variant: 'destructive',
          });
        }
      } else {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('getUserMedia not supported in this environment');
        }
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach((track) => track.stop());
        setCameraOn(true);
      }
    } catch {
      setCameraOn(false);
      toast({
        title: t('Błąd!'),
        description: t('Nie udało się poprosić o dostęp do aparatu.'),
        variant: 'destructive',
      });
    } finally {
      setIsRequestingCamera(false);
    }
  };

  const handleLocationSharingToggle = async (checked: boolean) => {
    if (!checked) {
      setLocationSharingOn(false);
      setLocationSharingEnabled(false);
      return;
    }
    setIsRequestingLocation(true);
    try {
      const status = await Geolocation.requestPermissions();
      const granted = status.location === 'granted' || status.coarseLocation === 'granted';
      setLocationSharingOn(granted);
      setLocationSharingEnabled(granted);
      if (!granted) {
        toast({
          title: t('Brak dostępu do lokalizacji'),
          description: t('Włącz uprawnienie lokalizacji dla aplikacji w ustawieniach systemowych, aby śledzić trasy biegowe GPS.'),
          variant: 'destructive',
        });
      }
    } catch {
      setLocationSharingOn(false);
      setLocationSharingEnabled(false);
      toast({
        title: t('Błąd!'),
        description: t('Nie udało się poprosić o dostęp do lokalizacji.'),
        variant: 'destructive',
      });
    } finally {
      setIsRequestingLocation(false);
    }
  };

  // Without the system permission the notification never shows, so switching it on asks for that first.
  const handleWorkoutNotificationToggle = async (checked: boolean) => {
    if (checked && !(await requestWorkoutNotificationPermission())) {
      toast({
        title: t('Brak zgody na powiadomienia'),
        description: t('Zezwól aplikacji na powiadomienia w ustawieniach telefonu.'),
        variant: 'destructive',
      });
      return;
    }
    setWorkoutNotificationEnabled(checked);
    setWorkoutNotificationOn(checked);
  };

  const handlePushToggle = async (checked: boolean) => {
    if (!checked) {
      setPushOn(false);
      setPushNotificationsEnabled(false);
      if (isNativePushSupported()) void unsubscribeFromNativePush();
      else void unsubscribeFromPush();
      return;
    }
    if (!pushSupported) {
      toast({
        title: t('Niedostępne'),
        description: t('Ta przeglądarka/urządzenie nie obsługuje powiadomień.'),
        variant: 'destructive',
      });
      return;
    }

    // Inside the Capacitor app, the real OS permission dialog (and FCM/APNs
    // registration) has to go through the native plugin — the in-page
    // `Notification` API below doesn't reflect the actual system permission
    // there and can't deliver anything once the WebView isn't running.
    if (isNativePushSupported()) {
      try {
        const result = await subscribeToNativePushWithStatus();
        const subscribed = result === 'ok';
        setPushOn(subscribed);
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
      } catch {
        setPushOn(false);
        setPushNotificationsEnabled(false);
      }
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setPushOn(false);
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
      setPushOn(subscribed);
      setPushNotificationsEnabled(subscribed);
      if (!subscribed) {
        toast({
          title: t('Nie udało się aktywować powiadomień'),
          description:
            result === 'unsupported'
              ? t('Ta przeglądarka nie obsługuje subskrypcji push.')
              : result === 'not-configured'
                ? t('Powiadomienia push nie są jeszcze skonfigurowane na serwerze.')
                : t('Nie udało się połączyć z usługą powiadomień. Spróbuj ponownie za chwilę.'),
          variant: 'destructive',
        });
      }
    } catch {
      setPushOn(false);
      setPushNotificationsEnabled(false);
    }
  };

  return (
    <>
      <SettingsGroup title={t('Aplikacja')} tour="settings-app">
        <TourAnchor name="settings-language">
          <LanguagePicker />
        </TourAnchor>
        <TourAnchor name="settings-theme">
          <ThemePicker />
        </TourAnchor>
        <ColorSchemeRow />
        <ChoicePicker
          icon={TimerOff}
          color={C.sound}
          title={t('Koniec przerwy')}
          description={t('Sygnał po odpoczynku między seriami.')}
          ariaLabel={t('Sygnał końca przerwy')}
          options={REST_CUE_OPTIONS.filter((o) => o.id !== 'vibration' || restVibrationSupported)}
          value={restCue}
          onChange={(next) => {
            setRestCue(next);
            setRestCueState(next);
            // Let the athlete feel what they picked.
            if (next === 'vibration') playVibrationCue();
          }}
        />
        {hapticsSupported && (
          <SettingsRow
            icon={Vibrate}
            color={C.haptics}
            htmlFor="haptics"
            title={t('Wibracje')}
            description={t('Przy zatwierdzaniu serii i końcu przerwy.')}
            control={
              <Switch
                id="haptics"
                checked={hapticsOn}
                onCheckedChange={(checked) => {
                  setHapticsEnabled(checked);
                  setHapticsOn(checked);
                  if (checked) haptic('impact');
                }}
              />
            }
          />
        )}
        {keepAwakeSupported && (
          <SettingsRow
            icon={Smartphone}
            color={C.keepAwake}
            htmlFor="keep-awake"
            title={t('Nie wygaszaj ekranu')}
            description={t('Ekran pozostaje włączony podczas używania aplikacji.')}
            control={
              <Switch
                id="keep-awake"
                checked={keepAwakeOn}
                onCheckedChange={(checked) => {
                  setKeepAwakeEnabled(checked);
                  setKeepAwakeOn(checked);
                }}
              />
            }
          />
        )}
      </SettingsGroup>

      {uid && (
        <SettingsGroup
          title={t('Samouczek')}
          tour="settings-tutorial"
          footer={t('Krótkie wskazówki przy pierwszym wejściu na ekran. Każdą możesz pominąć.')}
        >
          <SettingsRow
            icon={Lightbulb}
            color={C.tours}
            htmlFor="screen-tours"
            title={t('Wskazówki na nowych ekranach')}
            description={t('Pokazuj, co gdzie jest, gdy otwierasz ekran pierwszy raz.')}
            control={
              <Switch
                id="screen-tours"
                checked={toursOn}
                onCheckedChange={(checked) => {
                  void saveTourPrefs(uid, current => ({ ...current, toursDisabled: !checked }));
                }}
              />
            }
          />
          <SettingsRow
            icon={RotateCcw}
            color={C.tours}
            title={t('Pokaż wskazówki od nowa')}
            description={t('Każdy ekran przedstawi się jeszcze raz.')}
            control={
              <Button
                variant="secondary"
                size="sm"
                className="shrink-0"
                onClick={() => {
                  void saveTourPrefs(uid, current => ({ ...current, seenTours: {}, toursDisabled: false }));
                  haptic('tap');
                  toast({
                    title: t('Wskazówki włączone od nowa'),
                    description: t('Zobaczysz je przy kolejnym wejściu na każdy ekran.'),
                  });
                }}
              >
                {t('Przywróć')}
              </Button>
            }
          />
        </SettingsGroup>
      )}

      <SettingsGroup title={t('Powiadomienia')} tour="settings-notifications">
        {canGetEmail && (
          <SettingsRow
            icon={Mail}
            color={C.notify}
            htmlFor="email-product-updates"
            title={t('Nowości e-mailem')}
            description={t('Wiadomość, gdy w aplikacji pojawi się nowa funkcja.')}
            control={
              <Switch
                id="email-product-updates"
                checked={emailUpdatesOn}
                onCheckedChange={(checked) => {
                  if (uid) void saveProfileFields(uid, { emailProductUpdates: checked });
                }}
              />
            }
          />
        )}
        <SettingsRow
          icon={Bell}
          color={C.notify}
          htmlFor="push-notifications"
          title={t('Powiadomienia push')}
          description={pushSupported ? t('Zezwól aplikacji na wysyłanie powiadomień.') : t('Niedostępne na tym urządzeniu.')}
          disabled={!pushSupported}
          control={
            <Switch id="push-notifications" checked={pushOn} disabled={!pushSupported} onCheckedChange={handlePushToggle} />
          }
        />
        <SettingsRow
          icon={CalendarClock}
          color={C.notify}
          htmlFor="workout-reminders"
          title={t('Przypomnienia o treningu')}
          description={t('Przed zaplanowanymi treningami.')}
          disabled={!pushOn}
          control={
            <Switch
              id="workout-reminders"
              checked={workoutRemindersOn}
              disabled={!pushOn}
              onCheckedChange={(checked) => {
                setWorkoutRemindersOn(checked);
                setWorkoutRemindersEnabled(checked);
                resyncLocalReminders();
              }}
            />
          }
        />
        <SettingsRow
          icon={TrendingUp}
          color={C.notify}
          htmlFor="weekly-summary"
          title={t('Tygodniowe podsumowanie')}
          description={t('Twoje postępy raz w tygodniu.')}
          disabled={!pushOn}
          control={
            <Switch
              id="weekly-summary"
              checked={weeklySummaryOn}
              disabled={!pushOn}
              onCheckedChange={(checked) => {
                setWeeklySummaryOn(checked);
                setWeeklySummaryEnabled(checked);
                resyncLocalReminders();
              }}
            />
          }
        />
        {workoutNotificationSupported && (
          <SettingsRow
            icon={Watch}
            color={C.notify}
            htmlFor="workout-notification"
            title={t('Trening na zegarku')}
            description={t('Powiadomienie z przyciskiem zatwierdzenia serii i sygnałem końca przerwy. Sparowany zegarek, np. Galaxy Watch, pokazuje je razem z przyciskami.')}
            control={
              <Switch
                id="workout-notification"
                checked={workoutNotificationOn}
                onCheckedChange={handleWorkoutNotificationToggle}
              />
            }
          />
        )}
      </SettingsGroup>

      <SettingsGroup title={t('Uprawnienia')} tour="settings-permissions">
        <SettingsRow
          icon={MapPin}
          color={C.location}
          htmlFor="location-sharing"
          title={t('Lokalizacja GPS')}
          description={t('Do śledzenia tras biegowych na żywo.')}
          control={
            <Switch
              id="location-sharing"
              checked={locationSharingOn}
              disabled={isRequestingLocation}
              onCheckedChange={handleLocationSharingToggle}
            />
          }
        />
        <SettingsRow
          icon={Camera}
          color={C.camera}
          htmlFor="camera-access"
          title={t('Aparat')}
          description={t('Do skanowania kodów produktów w dzienniku kalorii.')}
          control={
            <Switch id="camera-access" checked={cameraOn} disabled={isRequestingCamera} onCheckedChange={handleCameraToggle} />
          }
        />
      </SettingsGroup>

      {(hasPublicProfile || isAnalyticsAvailable) && (
        <SettingsGroup
          title={t('Prywatność')}
          tour="settings-privacy"
          footer={
            hasPublicProfile
              ? t('Trener zawsze widzi Twoje treningi. Wagę widzicie tylko Ty i trener. Nick, zdjęcie i posty widzą wszyscy.')
              : undefined
          }
        >
          {uid && hasPublicProfile && <ProfileVisibilityPicker uid={uid} value={profile.profileVisibility ?? 'everyone'} />}
          {isAnalyticsAvailable && (
            <SettingsRow
              icon={BarChart3}
              color={C.analytics}
              htmlFor="analytics-consent"
              title={t('Statystyki odwiedzin')}
              description={t('Pliki cookie Google Analytics. Pokazują nam, które ekrany są używane.')}
              control={
                <Switch
                  id="analytics-consent"
                  checked={analyticsConsent === 'granted'}
                  onCheckedChange={(checked) => setAnalyticsConsent(checked ? 'granted' : 'denied')}
                />
              }
            />
          )}
        </SettingsGroup>
      )}
    </>
  );
}
