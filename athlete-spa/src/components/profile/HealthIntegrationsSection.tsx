import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { ChartLine, Download, HeartPulse, Loader2, RefreshCw, Smartphone, Trash2, UserCheck } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants, type ButtonProps } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { HEALTH_API_PREFIX, hasHealthSource, useCanUseHealth, useHealthStatus } from '@/hooks/useHealth';
import { useToast } from '@/hooks/use-toast';
import { formatDate, t } from '@/i18n';
import { expireFreshness } from '@/lib/cache-freshness';
import {
  getGrantedHealthPermissions,
  getHealthConnectStatus,
  isNativeHealthConnectAvailable,
  openHealthConnectInstall,
  openHealthConnectSettings,
} from '@/lib/health-connect';
import {
  confirmGoogleHealth,
  connectGoogleHealth,
  deleteAllHealthData,
  disableHealthConnect,
  disconnectGoogleHealth,
  downloadHealthExport,
  enableHealthConnect,
  getThisHealthConnectDevice,
  hasAnyHealthConnectPermission,
  healthErrorCode,
  missingHealthConnectGroups,
  setHealthSharing,
  syncHealth,
  type HealthConnectPermissionGroup,
  type HealthSyncOutcome,
} from '@/lib/health-sync';
import { cn } from '@/lib/utils';
import type { HealthConnectDeviceStatus, HealthGoogleStatus, HealthScopeKey, HealthSource } from '@/models/types';
import { HEALTH_SOURCE_LABEL, HealthConsentSheet } from './HealthConsentSheet';
import { SettingsGroup, SettingsLinkRow, SettingsRow } from './profile-ui';

const GOOGLE_HEALTH = 'google-health';
const GOOGLE_LABEL = HEALTH_SOURCE_LABEL['google-health'];
const HEALTH_CONNECT_LABEL = HEALTH_SOURCE_LABEL['health-connect'];

const C = {
  google: '#4285F4',
  healthConnect: '#34A853',
  sync: 'hsl(var(--primary))',
  sharing: 'hsl(var(--social))',
  view: 'hsl(var(--chart-2))',
  export: 'hsl(var(--chart-4))',
  delete: 'hsl(var(--destructive))',
};

/** What each Google consent covers, as it reads inside "Brakuje zgody na: …". */
const SCOPE_LABEL: Record<HealthScopeKey, string> = {
  activity: t('aktywność i treningi'),
  sleep: t('sen'),
  metrics: t('tętno, HRV i waga'),
};

const PERMISSION_GROUP_LABEL: Record<HealthConnectPermissionGroup, string> = {
  activity: t('aktywność'),
  sleep: t('sen'),
  heart: t('tętno i HRV'),
  body: t('waga i tkanka tłuszczowa'),
  workouts: t('treningi'),
};

type HealthConnectAvailability = 'available' | 'update_required' | 'unavailable';
type RemovalTarget = HealthSource | 'all';

/** One short sentence for every code the connect flow and the health API can answer with. */
function healthFailureMessage(label: string, code: string | null | undefined): string {
  switch (code) {
    case 'access_denied':
      return t('Anulowano łączenie z {label}.', { label });
    case 'unauthorized':
      return t('Sesja wygasła — zaloguj się ponownie i spróbuj jeszcze raz.');
    case 'expired':
    case 'invalid_state':
    case 'invalid_ticket':
    case 'invalid_code':
      return t('Łączenie trwało zbyt długo. Spróbuj ponownie.');
    case 'no_scopes':
      return t('Nie zaznaczono żadnej zgody. Połącz ponownie i zezwól na odczyt danych.');
    case 'no_refresh_token':
      return t('Google nie przyznał stałego dostępu. Połącz ponownie.');
    case 'no_health_profile':
      return t('To konto Google nie ma jeszcze profilu w {label}. Skonfiguruj aplikację {label} i spróbuj ponownie.', { label });
    case 'legacy_account':
      return t('To konto korzysta ze starego logowania Fitbit. Przenieś je na konto Google i spróbuj ponownie.');
    case 'already_linked':
      return t('To konto Google jest już połączone z innym kontem w aplikacji.');
    case 'capacity_full':
      return t('Lista pilotażowa jest już pełna.');
    case 'config_error':
    case 'not_available':
    case 'health_connect_unavailable':
      return t('Połączenie z {label} jest teraz niedostępne.', { label });
    case 'token_exchange_failed':
    case 'upstream_unavailable':
      return t('{label} chwilowo nie odpowiada. Spróbuj ponownie za kilka minut.', { label });
    case 'consent_required':
      return t('Treść zgody się zmieniła. Spróbuj ponownie.');
    case 'full_account_required':
      return t('Dane o zdrowiu wymagają pełnego konta. Załóż konto i spróbuj ponownie.');
    case 'not_enabled':
      return t('Ten telefon nie jest już połączony z Twoim kontem. Połącz {label} ponownie.', { label });
    case 'rate_limited':
      return t('Za dużo prób. Spróbuj ponownie za kilka minut.');
    case 'network':
      return t('Sprawdź połączenie i spróbuj ponownie.');
    default:
      return t('Nie udało się połączyć z {label}.', { label });
  }
}

function formatWhen(iso: string | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : formatDate(date, 'd MMM, HH:mm');
}

/** The later of the given moments, formatted; `null` when there is none. */
function latestWhen(...moments: Array<string | undefined>): string | null {
  const times = moments.map(iso => (iso ? Date.parse(iso) : NaN)).filter(time => !Number.isNaN(time));
  return times.length > 0 ? formatDate(new Date(Math.max(...times)), 'd MMM, HH:mm') : null;
}

async function closeBrowserSheet() {
  try {
    await Browser.close();
  } catch {
    // Browser sheet might already be closed (or, on Android, closes itself)
  }
}

function ConnectionStatus({ connected, text }: { connected: boolean; text: string }) {
  return (
    <span className="flex items-start gap-1.5">
      {/* Top-aligned with a nudge, so the dot stays on the first line when the text wraps. */}
      <span className={cn('mt-[0.45rem] h-1.5 w-1.5 shrink-0 rounded-full', connected ? 'bg-volt' : 'bg-muted-foreground/50')} />
      {text}
    </span>
  );
}

/** The small rounded button of the integration rows; `color` makes it the row's primary action. */
function PillButton({
  color,
  busy = false,
  variant,
  className,
  disabled,
  children,
  ...props
}: ButtonProps & { color?: string; busy?: boolean }) {
  return (
    <Button
      type="button"
      size="sm"
      variant={variant ?? (color ? 'default' : 'outline')}
      className={cn('h-8 rounded-full', color && 'text-white hover:opacity-90', className)}
      style={color ? { backgroundColor: color } : undefined}
      disabled={disabled || busy}
      {...props}
    >
      {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </Button>
  );
}

/** Extra actions under a row, lined up with its text. */
function RowActions({ children }: { children: ReactNode }) {
  return <div className="-mt-1 flex flex-wrap gap-2 pb-3.5 pl-[4rem] pr-4">{children}</div>;
}

function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  actionLabel,
  busy,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  actionLabel: string;
  busy: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t('Anuluj')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            className={buttonVariants({ variant: 'destructive' })}
            onClick={(event) => {
              // Stay open until the server answers; the caller closes it.
              event.preventDefault();
              onConfirm();
            }}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {actionLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function GoogleHealthRow({
  google,
  confirming,
  suggestHealthConnect,
  onConnect,
  onDisconnect,
}: {
  google: HealthGoogleStatus;
  /** The one-time code from Google is being confirmed. */
  confirming: boolean;
  suggestHealthConnect: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  const row = { icon: HeartPulse, color: C.google, title: GOOGLE_LABEL };

  if (!google.connected) {
    if (confirming) {
      return (
        <SettingsRow
          {...row}
          description={t('Łączenie…')}
          control={<Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        />
      );
    }
    if (google.capacityFull) {
      return (
        <SettingsRow
          {...row}
          disabled
          description={
            suggestHealthConnect
              ? t('Lista pilotażowa jest już pełna. Na tym telefonie możesz połączyć {label}.', { label: HEALTH_CONNECT_LABEL })
              : t('Lista pilotażowa jest już pełna.')
          }
          control={<PillButton disabled>{t('Połącz')}</PillButton>}
        />
      );
    }
    return (
      <SettingsRow
        {...row}
        description={<ConnectionStatus connected={false} text={t('Nie połączono')} />}
        control={
          <PillButton color={C.google} onClick={onConnect}>
            {t('Połącz')}
          </PillButton>
        }
      />
    );
  }

  if (google.status === 'reauth_required') {
    return (
      <div>
        <SettingsRow
          {...row}
          description={t('Połączenie wygasło. Połącz ponownie, aby dalej pobierać dane.')}
          control={null}
        />
        <RowActions>
          <PillButton color={C.google} onClick={onConnect}>
            {t('Połącz ponownie')}
          </PillButton>
          <PillButton onClick={onDisconnect}>{t('Odłącz')}</PillButton>
        </RowActions>
      </div>
    );
  }

  const lastSync = formatWhen(google.lastSuccessAt);
  const statusText = google.syncing
    ? t('Połączono · trwa synchronizacja')
    : lastSync
      ? t('Połączono · ostatnio {date}', { date: lastSync })
      : t('Połączono · czeka na pierwszą synchronizację');
  const missing = google.missingScopes.map(scope => SCOPE_LABEL[scope]).filter(Boolean);

  return (
    <div>
      <SettingsRow
        {...row}
        description={
          <>
            <ConnectionStatus connected text={statusText} />
            {missing.length > 0 && (
              <span className="mt-1 block">{t('Brakuje zgody na: {list}.', { list: missing.join(', ') })}</span>
            )}
          </>
        }
        control={<PillButton onClick={onDisconnect}>{t('Odłącz')}</PillButton>}
      />
      {missing.length > 0 && (
        <RowActions>
          <PillButton color={C.google} onClick={onConnect}>
            {t('Nadaj zgody')}
          </PillButton>
        </RowActions>
      )}
    </div>
  );
}

function HealthConnectRow({
  availability,
  device,
  granted,
  onConnect,
  onDisconnect,
  onOpenSettings,
  onInstall,
}: {
  availability: HealthConnectAvailability;
  /** This phone's entry in the status; `undefined` while it is not enabled for the account. */
  device: HealthConnectDeviceStatus | undefined;
  granted: string[];
  onConnect: () => void;
  onDisconnect: () => void;
  onOpenSettings: () => void;
  onInstall: () => void;
}) {
  const label = HEALTH_CONNECT_LABEL;
  const row = { icon: Smartphone, color: C.healthConnect, title: label };

  if (availability === 'update_required') {
    return (
      <div>
        <SettingsRow
          {...row}
          description={t('Zainstaluj lub zaktualizuj {label}, aby połączyć dane z tego telefonu.', { label })}
          control={null}
        />
        <RowActions>
          <PillButton color={C.healthConnect} onClick={onInstall}>
            {t('Zainstaluj {label}', { label })}
          </PillButton>
        </RowActions>
      </div>
    );
  }

  if (!device) {
    return (
      <SettingsRow
        {...row}
        description={<ConnectionStatus connected={false} text={t('Nie połączono na tym telefonie')} />}
        control={
          <PillButton color={C.healthConnect} onClick={onConnect}>
            {t('Połącz')}
          </PillButton>
        }
      />
    );
  }

  // Android stops showing the permission sheet after two refusals, so the way
  // back in is Health Connect's own screen.
  if (!hasAnyHealthConnectPermission(granted)) {
    return (
      <div>
        <SettingsRow
          {...row}
          description={t('Aplikacja nie ma dostępu do danych. Nadaj uprawnienia w {label}.', { label })}
          control={null}
        />
        <RowActions>
          <PillButton color={C.healthConnect} onClick={onOpenSettings}>
            {t('Otwórz {label}', { label })}
          </PillButton>
          <PillButton onClick={onDisconnect}>{t('Odłącz')}</PillButton>
        </RowActions>
      </div>
    );
  }

  const lastUpload = formatWhen(device.lastUploadAt);
  const missing = missingHealthConnectGroups(granted).map(group => PERMISSION_GROUP_LABEL[group]);

  return (
    <div>
      <SettingsRow
        {...row}
        description={
          <>
            <ConnectionStatus
              connected
              text={
                lastUpload
                  ? t('Połączono · ostatnio {date}', { date: lastUpload })
                  : t('Połączono · czeka na pierwszą synchronizację')
              }
            />
            <span className="mt-1 block">
              {missing.length === 0
                ? t('Dostęp do wszystkich danych.')
                : t('Niepełny dostęp: {list}.', { list: missing.join(', ') })}
            </span>
          </>
        }
        control={null}
      />
      <RowActions>
        <PillButton onClick={onOpenSettings}>{t('Zarządzaj')}</PillButton>
        <PillButton onClick={onDisconnect}>{t('Odłącz')}</PillButton>
      </RowActions>
    </div>
  );
}

/** Whether Health Connect is usable on this phone and what the user granted; re-read when the app comes back. */
function useHealthConnectPhone(enabled: boolean) {
  const [availability, setAvailability] = useState<HealthConnectAvailability | null>(null);
  const [granted, setGranted] = useState<string[] | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled || !isNativeHealthConnectAvailable()) return;
    try {
      const { availability: next } = await getHealthConnectStatus();
      setAvailability(next);
      setGranted(next === 'available' ? await getGrantedHealthPermissions() : []);
    } catch {
      // Leave the last known state; the row stays hidden if there never was one.
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !isNativeHealthConnectAvailable()) return;
    void refresh();
    // Back from the permission sheet, Health Connect's settings or the store.
    const listener = App.addListener('resume', () => void refresh());
    return () => {
      void listener.then(handle => handle.remove());
    };
  }, [enabled, refresh]);

  return { availability, granted, setGranted };
}

function syncToast(outcome: HealthSyncOutcome): { title: string; description?: string; variant?: 'destructive'; quiet: boolean } {
  if (outcome.changed) return { title: t('Pobrano nowe dane'), quiet: false };
  if (outcome.error === 'not_enabled') {
    return {
      title: t('Błąd!'),
      description: healthFailureMessage(HEALTH_CONNECT_LABEL, outcome.error),
      variant: 'destructive',
      quiet: false,
    };
  }
  if (outcome.error === 'rate_limited') return { title: t('Spróbuj ponownie za chwilę'), quiet: true };
  if (outcome.error) {
    return {
      title: t('Nie udało się zsynchronizować danych'),
      description: outcome.error === 'network' ? t('Sprawdź połączenie i spróbuj ponownie.') : t('Spróbuj ponownie za chwilę'),
      variant: 'destructive',
      quiet: false,
    };
  }
  if (outcome.state === 'running') {
    return { title: t('Synchronizacja trwa'), description: t('Nowe dane pojawią się za chwilę.'), quiet: false };
  }
  if (outcome.retryAfterSec) return { title: t('Spróbuj ponownie za chwilę'), quiet: true };
  return { title: t('Wszystko aktualne'), quiet: true };
}

/**
 * "Ustawienia" → Dane o zdrowiu: the two sources (Google Health, pulled by the
 * server, and Health Connect, uploaded from this phone), the manual sync, the
 * trainer-sharing switch, and the export and removal of the synced data.
 *
 * Kept apart from `IntegrationsSection`, whose handlers know only Strava and
 * Spotify; this one reacts to `?integration=google-health…` and nothing else.
 */
export function HealthIntegrationsSection() {
  const canUseHealth = useCanUseHealth();
  const { user } = useAuth();
  const uid = user?.uid ?? '';
  const { toast } = useToast();
  const { data: status, mutate } = useHealthStatus();
  const available = Boolean(canUseHealth && status?.available);

  const [consentOpen, setConsentOpen] = useState(false);
  const [consentSource, setConsentSource] = useState<HealthSource>('google-health');
  const [consentBusy, setConsentBusy] = useState(false);
  const [removalOpen, setRemovalOpen] = useState(false);
  const [removalTarget, setRemovalTarget] = useState<RemovalTarget>('all');
  const [busy, setBusy] = useState<'confirm' | 'remove' | 'export' | null>(null);
  const [syncing, setSyncing] = useState(false);
  /** The switch position while the request is on its way. */
  const [sharingDraft, setSharingDraft] = useState<boolean | null>(null);
  const phone = useHealthConnectPhone(available);

  const refetchStatus = useCallback(async () => {
    // A read from a moment ago still counts as fresh and would be answered from
    // the cache; a sync that brought nothing new moves the "last sync" time too.
    expireFreshness(`${HEALTH_API_PREFIX}/status`);
    try {
      await mutate();
    } catch {
      // Keep the last known status.
    }
  }, [mutate]);

  const runSync = useCallback(
    async (announce: 'always' | 'news') => {
      if (!uid) return;
      setSyncing(true);
      try {
        const outcome = await syncHealth('manual', uid);
        await refetchStatus();
        const { quiet, ...message } = syncToast(outcome);
        if (announce === 'always' || !quiet) toast(message);
      } finally {
        setSyncing(false);
      }
    },
    [uid, refetchStatus, toast]
  );

  const confirmConnection = async (code: string) => {
    setBusy('confirm');
    try {
      const { missingScopes } = await confirmGoogleHealth(code);
      await refetchStatus();
      toast({
        title: t('Sukces!'),
        description:
          missingScopes.length > 0
            ? t('Połączono z kontem {label}, ale bez części zgód.', { label: GOOGLE_LABEL })
            : t('Połączono z kontem {label}.', { label: GOOGLE_LABEL }),
      });
      void runSync('news');
    } catch (error) {
      toast({
        title: t('Błąd!'),
        description: healthFailureMessage(GOOGLE_LABEL, healthErrorCode(error)),
        variant: 'destructive',
      });
      void refetchStatus();
    } finally {
      setBusy(null);
    }
  };
  const confirmConnectionRef = useRef(confirmConnection);
  confirmConnectionRef.current = confirmConnection;

  // OAuth result: the deep link (native) or the backend redirect (web) lands
  // on this route with the outcome in the query. Only Google Health is handled
  // here; Strava and Spotify belong to IntegrationsSection.
  const [searchParams, setSearchParams] = useSearchParams();
  const integration = searchParams.get('integration');
  const result = searchParams.get('result');
  const reason = searchParams.get('reason');
  const code = searchParams.get('code');
  const handledResultRef = useRef<string | null>(null);

  useEffect(() => {
    if (integration !== GOOGLE_HEALTH || !result) {
      handledResultRef.current = null;
      return;
    }

    // Out of the URL first: the one-time code must not survive a refresh or a
    // back navigation, and the toast must not repeat.
    setSearchParams(
      prev => {
        const next = new URLSearchParams(prev);
        ['integration', 'result', 'reason', 'code'].forEach(key => next.delete(key));
        return next;
      },
      { replace: true }
    );

    // The effect can run twice for one result (StrictMode); the code is single-use.
    const signature = `${result}:${code ?? reason ?? ''}`;
    if (handledResultRef.current === signature) return;
    handledResultRef.current = signature;

    void closeBrowserSheet();
    if (!canUseHealth) return;

    if (result === 'pending' && code) {
      void confirmConnectionRef.current(code);
    } else {
      toast({
        title: t('Błąd!'),
        description: healthFailureMessage(GOOGLE_LABEL, result === 'error' ? reason : 'internal'),
        variant: 'destructive',
      });
      void refetchStatus();
    }
  }, [integration, result, reason, code, canUseHealth, refetchStatus, setSearchParams, toast]);

  // Closing the browser tab by hand (back button / "Done") gives no result —
  // re-read the status in case something changed anyway.
  useEffect(() => {
    if (!canUseHealth || !Capacitor.isNativePlatform()) return;
    const listener = Browser.addListener('browserFinished', () => void refetchStatus());
    return () => {
      void listener.then(handle => handle.remove());
    };
  }, [canUseHealth, refetchStatus]);

  if (!canUseHealth || !status?.available) return null;

  const { google, sharing } = status;
  const device = getThisHealthConnectDevice(status, uid);
  const granted = phone.granted ?? device?.grantedPermissions ?? [];
  const showHealthConnect =
    isNativeHealthConnectAvailable() && phone.availability !== null && phone.availability !== 'unavailable';
  const connected = hasHealthSource(status);
  // Nothing to offer on this device and nothing connected elsewhere.
  if (!google.configured && !showHealthConnect && !connected) return null;

  const canSync = (google.connected && google.status === 'active') || Boolean(device);
  const lastSync = latestWhen(google.connected ? google.lastSuccessAt : undefined, device?.lastUploadAt);
  const sharingOn = sharingDraft ?? sharing.enabled;

  const openConsent = (source: HealthSource) => {
    setConsentSource(source);
    setConsentOpen(true);
  };

  const askRemoval = (target: RemovalTarget) => {
    setRemovalTarget(target);
    setRemovalOpen(true);
  };

  const acceptConsent = async () => {
    const source = consentSource;
    setConsentBusy(true);
    try {
      if (source === 'google-health') {
        // Continues in the browser; the result comes back through the URL.
        await connectGoogleHealth(status.consent.current);
        setConsentOpen(false);
        return;
      }

      const { granted: grantedNow } = await enableHealthConnect(status.consent.current);
      phone.setGranted(grantedNow);
      setConsentOpen(false);
      await refetchStatus();
      if (hasAnyHealthConnectPermission(grantedNow)) {
        toast({ title: t('Sukces!'), description: t('Połączono z {label}.', { label: HEALTH_CONNECT_LABEL }) });
        void runSync('news');
      } else {
        toast({
          title: t('Brak dostępu do danych'),
          description: t('Otwórz {label} i zezwól aplikacji na odczyt danych.', { label: HEALTH_CONNECT_LABEL }),
        });
      }
    } catch (error) {
      const errorCode = healthErrorCode(error);
      toast({
        title: t('Błąd!'),
        description: healthFailureMessage(HEALTH_SOURCE_LABEL[source], errorCode),
        variant: 'destructive',
      });
      // The consent text or the pilot list changed since the status was read.
      if (errorCode === 'consent_required' || errorCode === 'capacity_full') setConsentOpen(false);
      void refetchStatus();
    } finally {
      setConsentBusy(false);
    }
  };

  const removeConfirmed = async () => {
    const target = removalTarget;
    setBusy('remove');
    try {
      if (target === 'google-health') await disconnectGoogleHealth();
      else if (target === 'health-connect') await disableHealthConnect();
      else await deleteAllHealthData();
      await refetchStatus();
      setRemovalOpen(false);
      toast({
        title: t('Sukces!'),
        description:
          target === 'all'
            ? t('Usunięto dane o zdrowiu.')
            : t('Odłączono {label}. Zsynchronizowane dane zostały usunięte.', { label: HEALTH_SOURCE_LABEL[target] }),
      });
    } catch (error) {
      toast({
        title: t('Błąd!'),
        description:
          healthErrorCode(error) === 'network'
            ? t('Sprawdź połączenie i spróbuj ponownie.')
            : target === 'all'
              ? t('Nie udało się usunąć danych o zdrowiu.')
              : t('Nie udało się odłączyć {label}.', { label: HEALTH_SOURCE_LABEL[target] }),
        variant: 'destructive',
      });
    } finally {
      setBusy(null);
    }
  };

  const exportData = async () => {
    if (busy) return;
    setBusy('export');
    try {
      const delivery = await downloadHealthExport();
      if (delivery === 'file') {
        toast({ title: t('Pobrano plik z danymi') });
      } else if (delivery === 'clipboard') {
        toast({
          title: t('Skopiowano dane do schowka'),
          description: t('Wklej je do notatki lub wiadomości, aby je zachować.'),
        });
      }
    } catch (error) {
      toast({
        title: t('Nie udało się pobrać danych'),
        description: healthErrorCode(error) === 'network' ? t('Sprawdź połączenie i spróbuj ponownie.') : undefined,
        variant: 'destructive',
      });
    } finally {
      setBusy(null);
    }
  };

  const toggleSharing = async (enabled: boolean) => {
    setSharingDraft(enabled);
    try {
      await setHealthSharing(enabled);
      await refetchStatus();
    } catch (error) {
      const errorCode = healthErrorCode(error);
      toast({
        title: t('Błąd!'),
        description:
          errorCode === 'invalid_request'
            ? t('Najpierw wybierz trenera.')
            : errorCode === 'network'
              ? t('Sprawdź połączenie i spróbuj ponownie.')
              : t('Nie udało się zmienić udostępniania.'),
        variant: 'destructive',
      });
      void refetchStatus();
    } finally {
      setSharingDraft(null);
    }
  };

  const openHealthConnect = (open: () => Promise<void>) => {
    open().catch(() => {
      toast({
        title: t('Błąd!'),
        description: t('Nie udało się otworzyć {label}.', { label: HEALTH_CONNECT_LABEL }),
        variant: 'destructive',
      });
    });
  };

  const trainer = sharing.trainerName ?? t('Twój trener');
  const sharingDescription = !sharing.hasTrainer
    ? t('Najpierw wybierz trenera.')
    : sharingOn
      ? t('{trainer} widzi Twoje dane o zdrowiu.', { trainer })
      : t('{trainer} nie widzi Twoich danych o zdrowiu.', { trainer });

  const removalLabel = removalTarget === 'all' ? '' : HEALTH_SOURCE_LABEL[removalTarget];
  const removalText =
    removalTarget === 'all'
      ? {
          title: t('Usunąć dane o zdrowiu?'),
          description: t('Odłączymy wszystkie źródła i usuniemy z aplikacji wszystkie zsynchronizowane dane o zdrowiu. Tego nie da się cofnąć.'),
          action: t('Usuń'),
        }
      : {
          title: t('Odłączyć {label}?', { label: removalLabel }),
          description:
            removalTarget === 'google-health'
              ? t('Usuniemy z aplikacji dane zsynchronizowane z {label}. Twoje dane w {label} zostaną bez zmian.', { label: removalLabel })
              : t('Usuniemy z aplikacji dane wysłane z {label}, ze wszystkich Twoich telefonów. Twoje dane w {label} zostaną bez zmian.', { label: removalLabel }),
          action: t('Odłącz'),
        };

  return (
    <>
      <SettingsGroup
        title={t('Dane o zdrowiu')}
        footer={t('Dane o zdrowiu widzisz tylko Ty, dopóki nie włączysz udostępniania trenerowi.')}
      >
        {google.configured && (
          <GoogleHealthRow
            google={google}
            confirming={busy === 'confirm'}
            suggestHealthConnect={showHealthConnect}
            onConnect={() => openConsent('google-health')}
            onDisconnect={() => askRemoval('google-health')}
          />
        )}

        {showHealthConnect && phone.availability && (
          <HealthConnectRow
            availability={phone.availability}
            device={device}
            granted={granted}
            onConnect={() => openConsent('health-connect')}
            onDisconnect={() => askRemoval('health-connect')}
            onOpenSettings={() => openHealthConnect(openHealthConnectSettings)}
            onInstall={() => openHealthConnect(openHealthConnectInstall)}
          />
        )}

        {canSync && (
          <SettingsRow
            icon={RefreshCw}
            color={C.sync}
            title={t('Synchronizuj teraz')}
            description={lastSync ? t('Ostatnio: {date}', { date: lastSync }) : t('Jeszcze nie synchronizowano')}
            control={
              <PillButton
                className="w-8 px-0"
                aria-label={t('Synchronizuj teraz')}
                busy={syncing}
                onClick={() => void runSync('always')}
              >
                {!syncing && <RefreshCw className="h-3.5 w-3.5" />}
              </PillButton>
            }
          />
        )}

        <SettingsRow
          icon={UserCheck}
          color={C.sharing}
          htmlFor="health-sharing"
          title={t('Udostępniaj trenerowi')}
          description={sharingDescription}
          disabled={!sharing.hasTrainer}
          control={
            <Switch
              id="health-sharing"
              checked={sharingOn}
              disabled={!sharing.hasTrainer || sharingDraft !== null}
              onCheckedChange={(checked) => void toggleSharing(checked)}
            />
          }
        />

        {connected && (
          <SettingsLinkRow
            icon={ChartLine}
            color={C.view}
            title={t('Dane o zdrowiu')}
            description={t('Kroki, sen, tętno, waga i treningi')}
            to="/athlete/health"
          />
        )}

        <SettingsLinkRow
          icon={Download}
          color={C.export}
          title={t('Pobierz moje dane')}
          description={t('Plik ze zsynchronizowanymi danymi')}
          onClick={() => void exportData()}
        />
        <SettingsLinkRow
          icon={Trash2}
          color={C.delete}
          title={t('Usuń dane o zdrowiu')}
          description={t('Odłącza źródła i usuwa dane')}
          onClick={() => askRemoval('all')}
        />
      </SettingsGroup>

      <HealthConsentSheet
        open={consentOpen}
        onOpenChange={setConsentOpen}
        source={consentSource}
        onAccept={acceptConsent}
        busy={consentBusy}
      />

      <ConfirmDialog
        open={removalOpen}
        onOpenChange={setRemovalOpen}
        title={removalText.title}
        description={removalText.description}
        actionLabel={removalText.action}
        busy={busy === 'remove'}
        onConfirm={() => void removeConfirmed()}
      />
    </>
  );
}
