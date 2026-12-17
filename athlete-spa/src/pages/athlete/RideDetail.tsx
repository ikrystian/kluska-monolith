'use client';

import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  Bike,
  Clock,
  Flame,
  Gauge,
  HeartPulse,
  Loader2,
  Mountain,
  Pencil,
  RotateCw,
  Route,
  Trash2,
  Zap,
  type LucideIcon,
} from 'lucide-react';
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
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/section';
import { useDeleteDoc, useDoc } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { useHeaderTitle } from '@/contexts/HeaderTitleContext';
import { tint } from '@/components/profile/profile-ui';
import { ManualRideSheet } from '@/components/cycling/ManualRideSheet';
import { environmentLabel, formatSpeed, RIDE_COLOR, rideSpeed, rideTitle } from '@/components/cycling/cycling-format';
import { formatClock, formatKm } from '@/components/running/running-format';
import type { CyclingSession } from '@/lib/types';
import { formatDate, formatNumber, t } from '@/i18n';

function Metric({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-4 w-4" style={{ color: RIDE_COLOR }} />
        <span className="text-xs font-semibold">{label}</span>
      </div>
      <p className="mt-1.5 truncate font-display text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

/**
 * One ride: headline time/distance and whatever the athlete typed in. Outdoor
 * GPS rides will add a route map here (polyline/points already have a home in
 * the model) — indoor rides simply have no route.
 */
export default function RideDetailPage() {
  const { rideId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { data: ride, isLoading, refetch } = useDoc<CyclingSession>('cyclingSessions', rideId ?? null);
  const { deleteDoc, isLoading: isDeleting } = useDeleteDoc();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const title = useMemo(() => (ride ? rideTitle(ride) : null), [ride]);
  useHeaderTitle(title);

  const handleDelete = async () => {
    if (!ride) return;
    try {
      await deleteDoc('cyclingSessions', ride.id);
      haptic('success');
      toast({ title: t('Jazda usunięta') });
      navigate('/athlete/cycling', { replace: true });
    } catch {
      haptic('warning');
      toast({ title: t('Błąd'), description: t('Nie udało się usunąć jazdy.'), variant: 'destructive' });
    }
  };

  if (isLoading) {
    return (
      <div className="page space-y-4">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!ride) {
    return (
      <div className="page">
        <EmptyState icon={Bike} title={t('Nie znaleziono jazdy')} description={t('Nie można załadować szczegółów tej jazdy.')} />
      </div>
    );
  }

  const speed = rideSpeed(ride);
  const metrics: { icon: LucideIcon; label: string; value: string }[] = [
    ride.distance ? { icon: Route, label: t('Dystans'), value: `${formatKm(ride.distance)} km` } : null,
    speed ? { icon: Gauge, label: t('Śr. prędkość'), value: formatSpeed(speed) } : null,
    ride.maxSpeed ? { icon: Gauge, label: t('Maks. prędkość'), value: formatSpeed(ride.maxSpeed) } : null,
    ride.avgPower ? { icon: Zap, label: t('Śr. moc'), value: `${Math.round(ride.avgPower)} W` } : null,
    ride.maxPower ? { icon: Zap, label: t('Maks. moc'), value: `${Math.round(ride.maxPower)} W` } : null,
    ride.avgCadence ? { icon: RotateCw, label: t('Śr. kadencja'), value: `${Math.round(ride.avgCadence)} rpm` } : null,
    ride.avgHeartRate ? { icon: HeartPulse, label: t('Śr. tętno'), value: `${Math.round(ride.avgHeartRate)} bpm` } : null,
    ride.maxHeartRate ? { icon: HeartPulse, label: t('Maks. tętno'), value: `${Math.round(ride.maxHeartRate)} bpm` } : null,
    ride.calories ? { icon: Flame, label: t('Kalorie'), value: `${formatNumber(Math.round(ride.calories))} kcal` } : null,
    ride.elevationGain ? { icon: Mountain, label: t('Przewyższenie'), value: `${Math.round(ride.elevationGain)} m` } : null,
    ride.perceivedEffort ? { icon: Activity, label: t('Odczuwalny wysiłek'), value: `${ride.perceivedEffort}/10` } : null,
  ].filter((m): m is { icon: LucideIcon; label: string; value: string } => m !== null);

  return (
    <div className="page space-y-4">
      <section className="rounded-2xl p-5 text-white" style={{ backgroundColor: RIDE_COLOR }}>
        <div className="flex items-center gap-2 text-[13px] font-semibold opacity-85">
          <Bike className="h-4 w-4" />
          <span>{environmentLabel(ride.environment)}</span>
        </div>
        <p className="mt-1 text-sm opacity-85 first-letter:uppercase">
          {formatDate(new Date(ride.date), 'EEEE, d MMMM yyyy, HH:mm')}
        </p>
        <div className="mt-4 flex items-end gap-6">
          <div>
            <p className="font-display text-5xl font-bold leading-none tabular-nums">{formatClock(ride.duration)}</p>
            <p className="mt-1 text-xs font-semibold opacity-80">{t('Czas')}</p>
          </div>
          {ride.distance ? (
            <div>
              <p className="font-display text-5xl font-bold leading-none tabular-nums">{formatKm(ride.distance, 1)}</p>
              <p className="mt-1 text-xs font-semibold opacity-80">km</p>
            </div>
          ) : null}
        </div>
      </section>

      {metrics.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {metrics.map(m => (
            <Metric key={m.label} icon={m.icon} label={m.label} value={m.value} />
          ))}
        </div>
      )}

      {ride.notes && (
        <section className="rounded-2xl bg-card p-4">
          <p className="mb-1 text-xs font-semibold text-muted-foreground">{t('Notatki')}</p>
          <p className="whitespace-pre-line text-sm leading-relaxed">{ride.notes}</p>
        </section>
      )}

      <div className="grid grid-cols-2 gap-2">
        {/* GPS rides are recorded, not typed — only manual entries can be edited by hand. */}
        {ride.source === 'manual' && (
          <Button variant="secondary" className="h-12" onClick={() => setEditOpen(true)}>
            <Pencil className="mr-2 h-4 w-4" /> {t('Edytuj')}
          </Button>
        )}
        <Button
          variant="secondary"
          className="h-12 text-destructive"
          style={{ backgroundColor: tint('hsl(var(--destructive))', 12) }}
          onClick={() => setConfirmDelete(true)}
          disabled={isDeleting}
        >
          {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
          {t('Usuń')}
        </Button>
      </div>

      <ManualRideSheet open={editOpen} onOpenChange={setEditOpen} onSaved={refetch} ride={ride} />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Usunąć jazdę?')}</AlertDialogTitle>
            <AlertDialogDescription>{t('Tej operacji nie można cofnąć.')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
            <AlertDialogAction className={buttonVariants({ variant: 'destructive' })} onClick={handleDelete}>
              {t('Usuń')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
