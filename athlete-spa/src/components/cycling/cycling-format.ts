import type { CyclingRideType, CyclingSession, CyclingSource } from '@/lib/types';
import { formatNumber, t } from '@/i18n';

export const RIDE_COLOR = 'hsl(var(--ride))';

/** A ride normalised for lists, history and the calendar — whatever its source. */
export interface RideActivity {
  id: string;
  date: Date;
  rideType: CyclingRideType;
  source: CyclingSource;
  durationMin: number;
  distanceKm?: number;
  /** km/h */
  avgSpeed?: number;
  avgPower?: number;
  avgHeartRate?: number;
  calories?: number;
  title?: string;
  notes?: string;
  polyline?: string;
  href: string;
}

export const RIDE_TYPE_LABEL: Record<CyclingRideType, string> = {
  stationary: t('Rower stacjonarny'),
  outdoor: t('Rower w terenie'),
};

export function rideSpeed(session: Pick<CyclingSession, 'avgSpeed' | 'distance' | 'duration'>): number | undefined {
  if (session.avgSpeed) return session.avgSpeed;
  if (session.distance && session.duration > 0) return session.distance / (session.duration / 60);
  return undefined;
}

export function fromCyclingSession(session: CyclingSession): RideActivity {
  return {
    id: session.id,
    date: new Date(session.date),
    rideType: session.rideType ?? 'stationary',
    source: session.source ?? 'manual',
    durationMin: session.duration,
    distanceKm: session.distance || undefined,
    avgSpeed: rideSpeed(session),
    avgPower: session.avgPower,
    avgHeartRate: session.avgHeartRate,
    calories: session.calories,
    title: session.name,
    notes: session.notes,
    polyline: session.polyline,
    href: `/athlete/cycling/${session.id}`,
  };
}

export function rideTitle(ride: Pick<RideActivity, 'title' | 'rideType'>): string {
  return ride.title || RIDE_TYPE_LABEL[ride.rideType];
}

/** Speed without its unit, for tiles that show the unit smaller. */
export const speedValue = (kmh: number) => formatNumber(kmh, { maximumFractionDigits: 1 });

export function formatSpeed(kmh?: number): string {
  if (!kmh || !Number.isFinite(kmh)) return '–';
  return `${speedValue(kmh)} km/h`;
}

/** "1:05:12" / "42:30" from minutes. */
export function formatRideClock(minutes: number): string {
  const total = Math.round(minutes * 60);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** The headline number of a ride: distance when known, otherwise time. */
export function rideHeadline(ride: Pick<RideActivity, 'distanceKm' | 'durationMin'>): { value: string; unit: string } {
  if (ride.distanceKm) return { value: formatNumber(ride.distanceKm, { maximumFractionDigits: 1 }), unit: 'km' };
  return { value: String(Math.round(ride.durationMin)), unit: 'min' };
}

/** Secondary line: time · speed · power — whatever the ride has. */
export function rideDetails(ride: RideActivity): string {
  return [
    formatRideClock(ride.durationMin),
    ride.avgSpeed ? formatSpeed(ride.avgSpeed) : null,
    ride.avgPower ? `${Math.round(ride.avgPower)} W` : null,
    !ride.avgSpeed && !ride.avgPower && ride.calories ? `${Math.round(ride.calories)} kcal` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
