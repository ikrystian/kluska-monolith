import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Activity, Bike, Flame, Gauge, HeartPulse, Mountain, SlidersHorizontal, Trash2, Zap, type AppIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDeleteDoc, useDoc } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { useHeaderTitle } from '@/contexts/HeaderTitleContext';
import type { CyclingSession } from '@/lib/types';
import { RideHero } from '@/components/cycling/RideHero';
import { RIDE_COLOR, RIDE_TYPE_LABEL, speedValue } from '@/components/cycling/cycling-format';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { StatTile } from '@/components/ui/stat';
import { SectionHeader } from '@/components/ui/section';
import { NotFound, ScreenLoadError } from '@/components/ui/states';
import { formatNumber, t } from '@/i18n';

/** One ride: every metric that was entered, nothing more. Outdoor rides will add the route map here. */
export default function CyclingDetailPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { deleteDoc, isLoading: isDeleting } = useDeleteDoc();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data: session, isLoading, error, refetch } = useDoc<CyclingSession>('cyclingSessions', sessionId ?? null);
  const title = useMemo(() => (session ? session.name || RIDE_TYPE_LABEL[session.rideType ?? 'stationary'] : null), [session]);
  useHeaderTitle(title ?? t('Jazda'));

  if (isLoading) {
    return (
      <div className="page space-y-6">
        <Skeleton className="-mx-4 -mt-2 h-[27rem] w-auto rounded-none" />
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

if (error && !session) return <ScreenLoadError onRetry={refetch} />;

    if (!session) {
    return (
      <NotFound
        icon={Bike}
        title={t('Nie znaleziono jazdy')}
        description={t('Nie można załadować szczegółów tej jazdy.')}
        backTo="/athlete/cycling"
        backLabel={t('Wróć do jazd')}
      />
    );
  }

  // Distance, time and average speed are in the hero.
  const stats: { icon: AppIcon; label: string; value: string; unit?: string }[] = [
    ...(session.maxSpeed ? [{ icon: Gauge, label: t('Maks. prędkość'), value: speedValue(session.maxSpeed), unit: 'km/h' }] : []),
    ...(session.avgPower ? [{ icon: Zap, label: t('Śr. moc'), value: String(Math.round(session.avgPower)), unit: 'W' }] : []),
    ...(session.maxPower ? [{ icon: Zap, label: t('Maks. moc'), value: String(Math.round(session.maxPower)), unit: 'W' }] : []),
    ...(session.avgCadence ? [{ icon: Activity, label: t('Śr. kadencja'), value: String(Math.round(session.avgCadence)), unit: 'rpm' }] : []),
    ...(session.avgHeartRate ? [{ icon: HeartPulse, label: t('Śr. tętno'), value: String(Math.round(session.avgHeartRate)), unit: t('ud./min') }] : []),
    ...(session.maxHeartRate ? [{ icon: HeartPulse, label: t('Maks. tętno'), value: String(Math.round(session.maxHeartRate)), unit: t('ud./min') }] : []),
    ...(session.calories ? [{ icon: Flame, label: t('Kalorie'), value: formatNumber(Math.round(session.calories)), unit: 'kcal' }] : []),
    ...(session.resistance ? [{ icon: SlidersHorizontal, label: t('Poziom oporu'), value: formatNumber(session.resistance) }] : []),
    ...(session.elevationGain ? [{ icon: Mountain, label: t('Przewyższenie'), value: String(Math.round(session.elevationGain)), unit: 'm' }] : []),
  ];

  const handleDelete = async () => {
    try {
      await deleteDoc('cyclingSessions', session.id);
      haptic('impact');
      toast({ title: t('Jazda usunięta') });
      navigate('/athlete/cycling', { replace: true });
    } catch (error) {
      console.error('Error deleting ride:', error);
      haptic('warning');
      toast({ title: t('Nie udało się usunąć jazdy'), variant: 'destructive' });
    }
  };

  return (
    <div className="page space-y-6">
      <div data-tour="cycling-hero"><RideHero session={session} /></div>

      {stats.length > 0 && (
        <div data-tour="cycling-stats" className="grid grid-cols-2 gap-2.5">
          {stats.map(stat => (
            <StatTile key={stat.label} color={RIDE_COLOR} {...stat} />
          ))}
        </div>
      )}

      {session.notes && (
        <section data-tour="cycling-notes">
          <SectionHeader title={t('Notatki')} />
          <p className="whitespace-pre-line rounded-2xl bg-card p-4 text-sm leading-relaxed">{session.notes}</p>
        </section>
      )}

      <Button data-tour="cycling-delete" variant="ghost" className="w-full text-destructive" onClick={() => setConfirmOpen(true)}>
        <Trash2 />
        {t('Usuń jazdę')}
      </Button>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('Usunąć jazdę?')}
        description={t('Tego nie da się cofnąć.')}
        confirmLabel={t('Usuń')}
        busy={isDeleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
