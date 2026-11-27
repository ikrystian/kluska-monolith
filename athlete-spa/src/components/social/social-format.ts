import { formatDistanceToNow, isToday, isYesterday } from 'date-fns';
import { dateLocale, formatDate, t } from '@/i18n';

export function timeAgo(date: string | Date): string {
  try {
    return formatDistanceToNow(new Date(date), { addSuffix: true, locale: dateLocale() });
  } catch {
    return t('niedawno');
  }
}

/** Day heading for a feed section: "Dzisiaj", "Wczoraj" or "poniedziałek, 3 listopada". */
export function dayLabel(date: string | Date): string {
  const d = new Date(date);
  if (isToday(d)) return t('Dzisiaj');
  if (isYesterday(d)) return t('Wczoraj');
  return formatDate(d, 'EEEE, d MMMM');
}

export function formatDuration(minutes?: number): string | null {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}
