import { Coffee, CupSoda, Droplets, GlassWater, Leaf, Milk, Zap, type LucideIcon } from 'lucide-react';
import type { DrinkKind } from '@/lib/types';
import { formatNumber, t } from '@/i18n';

export const DRINKS: Record<DrinkKind, { label: string; icon: LucideIcon }> = {
  water: { label: t('Woda'), icon: Droplets },
  tea: { label: t('Herbata'), icon: Leaf },
  coffee: { label: t('Kawa'), icon: Coffee },
  isotonic: { label: t('Izotonik'), icon: Zap },
  juice: { label: t('Sok'), icon: GlassWater },
  milk: { label: t('Mleko'), icon: Milk },
  other: { label: t('Inny napój'), icon: CupSoda },
};

/** Millilitres up to a litre, then litres: 750 ml, 1,25 l. */
export function volumeParts(ml: number): { value: string; unit: string } {
  return ml < 1000 ? { value: formatNumber(ml), unit: 'ml' } : { value: formatNumber(ml / 1000, { maximumFractionDigits: 2 }), unit: 'l' };
}

export function formatVolume(ml: number): string {
  const { value, unit } = volumeParts(ml);
  return `${value} ${unit}`;
}

/** Minutes after midnight as HH:mm, the value of a time field. */
export function minutesToTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function timeToMinutes(time: string): number | null {
  const match = /^(\d{2}):(\d{2})/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** How often reminders come, said in hours: "co 2 h". */
export function intervalLabel(minutes: number): string {
  return t('co {hours} h', { hours: formatNumber(minutes / 60, { maximumFractionDigits: 1 }) });
}
