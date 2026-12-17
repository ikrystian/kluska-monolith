import type { CyclingSession } from '@/lib/types';
import { formatNumber, t } from '@/i18n';

/** Brand colour of the cycling domain (see --ride in globals.css). */
export const RIDE_COLOR = 'hsl(var(--ride))';

/** A ride normalised for lists, history and the agenda — indoor and (later) GPS rides alike. */
export interface RideActivity {
  id: string;
  date: Date;
  environment: CyclingSession['environment'];
  source: CyclingSession['source'];
  title?: string;
  durationMin: number;
  distanceKm?: number;
  /** km/h */
  avgSpeed?: number;
  avgPower?: number;
  avgHeartRate?: number;
  calories?: number;
  polyline?: string;
  href: string;
}

export function rideSpeed(session: Pick<CyclingSession, 'avgSpeed' | 'distance' | 'duration'>): number | undefined {
  if (session.avgSpeed) return session.avgSpeed;
  if (session.distance && session.duration > 0) return session.distance / (session.duration / 60);
  return undefined;
}

export function fromCyclingSession(session: CyclingSession): RideActivity {
  return {
    id: session.id,
    date: new Date(session.date),
    environment: session.environment ?? 'indoor',
    source: session.source ?? 'manual',
    title: session.title,
    durationMin: session.duration,
    distanceKm: session.distance || undefined,
    avgSpeed: rideSpeed(session),
    avgPower: session.avgPower,
    avgHeartRate: session.avgHeartRate,
    calories: session.calories,
    polyline: session.polyline,
    href: `/athlete/cycling/${session.id}`,
  };
}

export function environmentLabel(environment: CyclingSession['environment']): string {
  return environment === 'outdoor' ? t('W terenie') : t('Rower stacjonarny');
}

const TIME_OF_DAY: [number, string][] = [
  [5, t('Nocna jazda')],
  [11, t('Poranna jazda')],
  [14, t('Południowa jazda')],
  [18, t('Popołudniowa jazda')],
  [22, t('Wieczorna jazda')],
  [24, t('Nocna jazda')],
];

/** Custom title, else e.g. "Poranna jazda". */
export function rideTitle(ride: { title?: string; date: Date | string }): string {
  const custom = ride.title?.trim();
  if (custom) return custom;
  const date = new Date(ride.date);
  if (isNaN(date.getTime())) return t('Jazda rowerem');
  const hour = date.getHours();
  return TIME_OF_DAY.find(([until]) => hour < until)?.[1] ?? t('Nocna jazda');
}

/** `28,5 km/h`, or a dash when unknown. */
export function formatSpeed(kmh?: number): string {
  if (!kmh || !Number.isFinite(kmh)) return '–';
  return `${formatNumber(kmh, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km/h`;
}
