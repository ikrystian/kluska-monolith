import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Activity, Bike, Clock, Flame, Gauge, HeartPulse, Loader2, Mountain, Route, SlidersHorizontal, Trash2, Zap, type LucideIcon } from 'lucide-react';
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
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDeleteDoc, useDoc } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { useHeaderTitle } from '@/contexts/HeaderTitleContext';
import { tint } from '@/components/profile/profile-ui';
import type { CyclingSession } from '@/lib/types';
import { RIDE_COLOR, RIDE_TYPE_LABEL, formatRideClock, formatSpeed, rideSpeed } from '@/components/cycling/cycling-format';
import { formatDate, formatDecimal, formatNumber, t } from '@/i18n';

function Stat({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-4 w-4" style={{ color: RIDE_COLOR }} />
        <span className="text-xs font-semibold">{label}</span>
      </div>
      <p className="mt-1.5 font-display text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

/** One ride: every metric that was entered, nothing more. Outdoor rides will add the route map here. */
export default function CyclingDetailPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { deleteDoc, isLoading: isDeleting } = useDeleteDoc();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data: session, isLoading } = useDoc<CyclingSession>('cyclingSessions', sessionId ?? null);
  const title = useMemo(() => (session ? session.name || RIDE_TYPE_LABEL[session.rideType ?? 'stationary'] : null), [session]);
  useHeaderTitle(title);

  if (isLoading) {
    return (
      <div className="page space-y-4">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="page text-center">
        <h2 className="text-xl font-semibold">{t('Nie znaleziono jazdy')}</h2>
        <p className="text-muted-foreground">{t('Nie można załadować szczegółów tej jazdy.')}</p>
      </div>
    );
  }

  const speed = rideSpeed(session);
  const stats: { icon: LucideIcon; label: string; value: string }[] = [
    { icon: Clock, label: t('Czas'), value: formatRideClock(session.duration) },
    ...(session.distance ? [{ icon: Route, label: t('Dystans'), value: `${formatDecimal(session.distance, 2)} km` }] : []),
    ...(speed ? [{ icon: Gauge, label: t('Śr. prędkość'), value: formatSpeed(speed) }] : []),
    ...(session.maxSpeed ? [{ icon: Gauge, label: t('Maks. prędkość'), value: formatSpeed(session.maxSpeed) }] : []),
    ...(session.avgPower ? [{ icon: Zap, label: t('Śr. moc'), value: `${Math.round(session.avgPower)} W` }] : []),
    ...(session.maxPower ? [{ icon: Zap, label: t('Maks. moc'), value: `${Math.round(session.maxPower)} W` }] : []),
    ...(session.avgCadence ? [{ icon: Activity, label: t('Śr. kadencja'), value: `${Math.round(session.avgCadence)} rpm` }] : []),
    ...(session.avgHeartRate ? [{ icon: HeartPulse, label: t('Śr. tętno'), value: `${Math.round(session.avgHeartRate)} bpm` }] : []),
    ...(session.maxHeartRate ? [{ icon: HeartPulse, label: t('Maks. tętno'), value: `${Math.round(session.maxHeartRate)} bpm` }] : []),
    ...(session.calories ? [{ icon: Flame, label: t('Kalorie'), value: `${formatNumber(Math.round(session.calories))} kcal` }] : []),
    ...(session.resistance ? [{ icon: SlidersHorizontal, label: t('Poziom oporu'), value: formatNumber(session.resistance) }] : []),
    ...(session.elevationGain ? [{ icon: Mountain, label: t('Przewyższenie'), value: `${Math.round(session.elevationGain)} m` }] : []),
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
      toast({ title: t('Błąd'), description: t('Nie udało się usunąć jazdy.'), variant: 'destructive' });
    }
  };

  return (
    <div className="page space-y-4">
      <section className="flex items-center gap-3 rounded-2xl p-4" style={{ backgroundColor: tint(RIDE_COLOR, 12) }}>
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white" style={{ backgroundColor: RIDE_COLOR }}>
          <Bike className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold" style={{ color: RIDE_COLOR }}>
            {RIDE_TYPE_LABEL[session.rideType ?? 'stationary']}
          </p>
          <p className="truncate text-[15px] font-semibold first-letter:uppercase">
            {formatDate(new Date(session.date), 'EEEE, d MMMM yyyy, HH:mm')}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        {stats.map(stat => (
          <Stat key={stat.label} {...stat} />
        ))}
      </div>

      {session.notes && (
        <section>
          <h3 className="mb-2 px-1 text-xs font-semibold text-muted-foreground">{t('Notatki')}</h3>
          <p className="whitespace-pre-line rounded-2xl bg-card p-4 text-sm leading-relaxed">{session.notes}</p>
        </section>
      )}

      <Button variant="ghost" className="w-full text-destructive hover:text-destructive" onClick={() => setConfirmOpen(true)}>
        <Trash2 className="mr-2 h-4 w-4" />
        {t('Usuń jazdę')}
      </Button>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Usunąć tę jazdę?')}</AlertDialogTitle>
            <AlertDialogDescription>{t('Tej operacji nie można cofnąć.')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={isDeleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('Usuń')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
