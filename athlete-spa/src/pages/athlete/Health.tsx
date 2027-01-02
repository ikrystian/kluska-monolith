import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartPulse, Loader2, RefreshCw, TriangleAlert, Watch } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { HealthOverview } from '@/components/health/HealthOverview';
import { timeAgo } from '@/components/social/social-format';
import { RowChevron } from '@/components/ui/pill';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { hasHealthSource, useHealthStatus, useHealthSummary } from '@/hooks/useHealth';
import { haptic } from '@/lib/haptics';
import { invalidateHealthReads, syncHealth } from '@/lib/health-sync';
import { t } from '@/i18n';
import type { HealthStatus, HealthSummary } from '@/models/types';
import { ScreenLoadError } from '@/components/ui/states';

const SETTINGS_PATH = '/athlete/settings';
const WARNING_COLOR = 'hsl(var(--food))';
/** The first sync runs on the server and nothing announces its end, so the screen asks while it lasts. */
const BACKFILL_POLL_MS = 30_000;

/** When data last arrived: Google's last good sync or the newest upload of a Health Connect phone. */
function lastSyncedAt(status: HealthStatus): string | undefined {
  const moments = [
    status.google.connected ? status.google.lastSuccessAt : undefined,
    ...status.healthConnect.devices.map(device => device.lastUploadAt),
  ].filter((moment): moment is string => Boolean(moment));
  // ISO timestamps sort as text.
  return moments.sort().pop();
}

function hasNoData(summary: HealthSummary): boolean {
  return (
    !summary.lastSleep &&
    !summary.latestWeight &&
    !summary.latestBodyFat &&
    summary.week.every(day => Object.keys(day).length <= 1)
  );
}

export default function HealthPage() {
  const { user, isUserLoading } = useAuth();
  const { toast } = useToast();
  const { data: status, isLoading, error, mutate } = useHealthStatus();
  const connected = hasHealthSource(status);
  // Same request as the overview below makes, so this costs nothing extra.
  const { data: summary } = useHealthSummary({ enabled: connected });
  const [isSyncing, setIsSyncing] = useState(false);

  const backfilling = connected && Boolean(status?.google.backfilling);

  useEffect(() => {
    if (!backfilling) return;
    // Re-reads everything under `/api/health` on screen, the status included.
    const timer = window.setInterval(invalidateHealthReads, BACKFILL_POLL_MS);
    return () => window.clearInterval(timer);
  }, [backfilling]);

  const handleSync = async () => {
    if (!user?.uid || isSyncing) return;
    setIsSyncing(true);
    try {
      // A failed step comes back as `error`; the call itself does not reject.
      const outcome = await syncHealth('manual', user.uid);
      // It re-reads only what it brought itself. The button also picks up what the
      // server received meanwhile (another phone, the scheduled run) and the sync time.
      if (!outcome.changed) invalidateHealthReads();

      if (outcome.changed) {
        haptic('success');
        toast({ title: t('Pobrano nowe dane') });
      } else if (outcome.error) {
        toast({ title: t('Spróbuj ponownie za chwilę'), variant: 'destructive' });
      } else if (outcome.state === 'running') {
        // The server is still at it; the screen refreshes by itself when it is done.
        toast({ title: t('Spróbuj ponownie za chwilę') });
      } else if (!outcome.ran && status?.google.status === 'reauth_required') {
        // Nothing could be asked for: "all up to date" would hide why no data comes in.
        toast({ title: t('Połączenie z Google Health wygasło'), variant: 'destructive' });
      } else {
        toast({ title: t('Wszystko aktualne') });
      }
    } catch {
      toast({ title: t('Spróbuj ponownie za chwilę'), variant: 'destructive' });
    } finally {
      setIsSyncing(false);
    }
  };

  if (!status && (isUserLoading || isLoading)) {
    return (
      <div className="page space-y-6">
        <Skeleton className="h-10 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[5.5rem] rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (!status && error) return <ScreenLoadError onRetry={() => void mutate()} />;

  // The feature is switched off, or this account is not served: nothing to act on.
  if (!status?.available) {
    return (
      <div className="page">
        <EmptyState icon={HeartPulse} title={t('Dane o zdrowiu są chwilowo niedostępne')} />
      </div>
    );
  }

  if (!connected) {
    return (
      <div className="page">
        <EmptyState
          icon={Watch}
          title={t('Połącz zegarek lub telefon')}
          description={t('Kroki, sen i tętno z Google Health albo Health Connect pojawią się tutaj.')}
          action={
            <Button asChild size="sm">
              <Link to={SETTINGS_PATH}>{t('Przejdź do ustawień')}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const syncedAt = lastSyncedAt(status);

  return (
    <div className="page space-y-6">
      <div data-tour="health-sync" className="flex items-center justify-between gap-3 pl-1">
        <p className="min-w-0 text-sm text-muted-foreground">
          {syncedAt ? t('Zsynchronizowano {when}', { when: timeAgo(syncedAt) }) : t('Jeszcze nie zsynchronizowano')}
        </p>
        <button
          type="button"
          onClick={handleSync}
          disabled={isSyncing}
          aria-label={t('Odśwież')}
          className="row-tap grid h-10 w-10 shrink-0 place-items-center rounded-full bg-card"
        >
          {isSyncing ? <Loader2 className="h-5 w-5 animate-spin" /> : <RefreshCw className="h-5 w-5" />}
        </button>
      </div>

      {status.google.status === 'reauth_required' && (
        <Link to={SETTINGS_PATH} data-tour="health-reauth" className="row-tap flex items-center gap-3 rounded-2xl bg-card px-3.5 py-3">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center"
            style={{ color: WARNING_COLOR }}
          >
            <TriangleAlert className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-tight">{t('Połączenie z Google Health wygasło')}</span>
            <span className="mt-0.5 block text-xs font-semibold text-primary">{t('Połącz ponownie')}</span>
          </span>
          <RowChevron />
        </Link>
      )}

      {backfilling && summary && hasNoData(summary) && (
        <p role="status" className="flex items-center gap-2.5 rounded-2xl bg-card px-4 py-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          {t('Pierwsza synchronizacja trwa…')}
        </p>
      )}

      <HealthOverview />
    </div>
  );
}
