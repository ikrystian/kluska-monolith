import { useState } from 'react';
import { AthletesSection, InquiriesSection, PanelStatsGrid, SchedulePreview } from '@/components/trainer-panel/PanelSections';
import {
  buildAthleteRows,
  buildStats,
  logWindowStart,
  runAsLog,
  upcomingSessions,
  weekStartIso,
  type PanelAthlete,
  type PanelLog,
  type PanelRun,
  type PanelSession,
} from '@/components/trainer-panel/panel-data';
import { Skeleton } from '@/components/ui/skeleton';
import { PhotoBackdrop } from '@/components/ui/photo-banner';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api-client';
import { RUN_LIST_OMIT, useCollection, useUpdateDoc, useUser } from '@/lib/db-hooks';
import { haptic } from '@/lib/haptics';
import type { TrainerRequest } from '@/lib/types';
import { t } from '@/i18n';
import { photos } from '@/lib/photos';

interface PanelPlan {
  id: string;
  assignedAthleteIds: string[];
}

/** Panel trenera: przegląd podopiecznych, harmonogram, zapytania i statystyki z prawdziwych danych. */
export default function TrainerPanelPage() {
  const { user } = useUser();
  const { toast } = useToast();
  const { updateDoc } = useUpdateDoc();
  const [busyId, setBusyId] = useState<string | null>(null);

  // Daty wyliczone od północy/poniedziałku: klucze zapytań SWR zostają takie same w ciągu dnia.
  const now = new Date();

  const {
    data: athletes,
    isLoading: athletesLoading,
    refetch: refetchAthletes,
  } = useCollection<PanelAthlete>(user ? 'users' : null, { role: 'athlete', trainerId: user?.uid });

  const athleteIds = (athletes ?? []).map(athlete => athlete.id);
  const {
    data: logs,
    isLoading: logsLoading,
    refetch: refetchLogs,
  } = useCollection<PanelLog>(
    user && athleteIds.length > 0 ? 'workoutLogs' : null,
    { athleteId: { $in: athleteIds }, endTime: { $gte: logWindowStart(now) } },
    { sort: { endTime: -1 }, omit: ['exercises'], limit: 1000 }
  );

  const runQuery = { ownerId: { $in: athleteIds }, date: { $gte: logWindowStart(now) } };
  const {
    data: runs,
    isLoading: runsLoading,
    refetch: refetchRuns,
  } = useCollection<PanelRun>(user && athleteIds.length > 0 ? 'runningSessions' : null, runQuery, {
    sort: { date: -1 },
    omit: RUN_LIST_OMIT,
    limit: 1000,
  });
  const {
    data: stravaRuns,
    isLoading: stravaLoading,
    refetch: refetchStravaRuns,
  } = useCollection<PanelRun>(user && athleteIds.length > 0 ? 'stravaActivities' : null, runQuery, {
    sort: { date: -1 },
    omit: ['map'],
    limit: 1000,
  });

  const {
    data: requests,
    isLoading: requestsLoading,
    refetch: refetchRequests,
  } = useCollection<TrainerRequest>(user ? 'trainerRequests' : null, { trainerId: user?.uid }, { sort: { createdAt: -1 } });

  const { data: sessions, isLoading: sessionsLoading } = useCollection<PanelSession>(
    user ? 'trainingSessions' : null,
    { trainerId: user?.uid, date: { $gte: weekStartIso(now) } },
    { sort: { date: 1 } }
  );

  const { data: plans, isLoading: plansLoading } = useCollection<PanelPlan>(
    user ? 'workoutPlans' : null,
    { trainerId: user?.uid },
    { omit: ['stages'] }
  );

  const loading =
    athletesLoading || logsLoading || runsLoading || stravaLoading || requestsLoading || sessionsLoading || plansLoading;
  if (loading) return <PanelSkeleton />;

  const pending = (requests ?? []).filter(request => request.status === 'pending');
  const sessionList = sessions ?? [];
  const logList = [...(logs ?? []), ...[...(runs ?? []), ...(stravaRuns ?? [])].map(runAsLog)];
  const rows = buildAthleteRows(athletes ?? [], logList, sessionList, now);
  const stats = buildStats(
    rows,
    pending.length,
    sessionList,
    logList,
    (plans ?? []).filter(plan => plan.assignedAthleteIds?.length > 0).length,
    now
  );

  const refetchAll = () => {
    refetchAthletes();
    refetchLogs();
    refetchRuns();
    refetchStravaRuns();
    refetchRequests();
  };

  // Przypisanie to PATCH na dokumencie sportowca (serwer pozwala trenerowi tylko na nieprzypisanych),
  // a potem zmiana statusu zapytania, tak samo jak w panelu webowym.
  const accept = async (request: TrainerRequest) => {
    if (!user) return;
    setBusyId(request.id);
    try {
      const response = await apiFetch(`/api/db/users/${request.athleteId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trainerId: user.uid }),
      });
      if (!response.ok) {
        throw new Error(
          response.status === 403 || response.status === 404
            ? t('Ten sportowiec ma już innego trenera albo konto nie istnieje.')
            : t('Nie udało się przypisać sportowca.')
        );
      }
      await updateDoc('trainerRequests', request.id, { status: 'accepted' });
      haptic('success');
      toast({ title: t('Sportowiec przyjęty'), description: t('{name} jest teraz na Twojej liście.', { name: request.athleteName }) });
      refetchAll();
    } catch (error) {
      toast({
        title: t('Błąd'),
        description: error instanceof Error ? error.message : t('Nie udało się przyjąć zapytania.'),
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (request: TrainerRequest) => {
    setBusyId(request.id);
    try {
      await updateDoc('trainerRequests', request.id, { status: 'rejected' });
      refetchRequests();
    } catch {
      toast({ title: t('Błąd'), description: t('Nie udało się odrzucić zapytania.'), variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="page space-y-6 pb-24">
      <header data-tour="panel-hero" className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
        <PhotoBackdrop src={photos.boxing} eager />
        <div className="flex min-h-[17rem] flex-col justify-end px-5 pb-5 pt-16">
          <p className="eyebrow">{t('Dla trenera')}</p>
          <h1 className="font-poster mt-2 text-[3.25rem]">{t('Panel trenera')}</h1>
          <p className="font-deck mt-2 text-[1.125rem] leading-snug text-foreground/85">{t('Podopieczni, harmonogram i zapytania w jednym miejscu.')}</p>
        </div>
      </header>

      <PanelStatsGrid stats={stats} />
      <InquiriesSection requests={pending} busyId={busyId} onAccept={accept} onReject={reject} />
      <SchedulePreview sessions={upcomingSessions(sessionList, now)} />
      <AthletesSection rows={rows} />
    </div>
  );
}

function PanelSkeleton() {
  return (
    <div className="page space-y-6">
      <Skeleton className="h-16 rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-40 rounded-2xl" />
      <Skeleton className="h-56 rounded-2xl" />
    </div>
  );
}
