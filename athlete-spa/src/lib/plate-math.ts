import { t } from '@/i18n';

export { AVAILABLE_PLATES, calculatePlates, type PlateBreakdown } from '@/lib/plates';

export interface BarOption {
  weight: number;
  label: string;
}

export const BAR_OPTIONS: BarOption[] = [
  { weight: 20, label: t('Olimpijska 20 kg') },
  { weight: 15, label: t('Damska 15 kg') },
  { weight: 10, label: t('Lekka 10 kg') },
  { weight: 0, label: t('Bez gryfu') },
];

const BAR_STORAGE_KEY = 'athlete-spa:plate-calc-bar';

export function getPreferredBarWeight(): number {
  const stored = Number(localStorage.getItem(BAR_STORAGE_KEY));
  return BAR_OPTIONS.some(option => option.weight === stored) ? stored : 20;
}

export function setPreferredBarWeight(weight: number): void {
  try {
    localStorage.setItem(BAR_STORAGE_KEY, String(weight));
  } catch {
    // Preference is a nicety; the calculator still works without it.
  }
}

/** Groups a per-side plate list into `{ plate, count }` for display. */
export function groupPlates(plates: number[]): { plate: number; count: number }[] {
  const grouped: { plate: number; count: number }[] = [];
  for (const plate of plates) {
    const last = grouped[grouped.length - 1];
    if (last && last.plate === plate) last.count += 1;
    else grouped.push({ plate, count: 1 });
  }
  return grouped;
}
