import { Chip } from '@/components/ui/filter-chips';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { formatNumber, t } from '@/i18n';

/** Reps left in reserve the athlete can pick; above 4 the guess stops being reliable. */
const RIR_OPTIONS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4] as const;

/** Logs keep the effort as RPE; the app always shows it as reps in reserve (RIR = 10 − RPE). */
export function rpeToRir(rpe: number): number {
  return Math.max(0, Math.round((10 - rpe) * 10) / 10);
}

/** "RIR 2", as printed next to a set. */
export const rirText = (rpe: number) => `RIR ${formatNumber(rpeToRir(rpe))}`;

/** What the number means, spelled out. */
export function rirMeaning(rir: number): string {
  if (rir <= 0) return t('do upadku');
  return t('{count} powt. zapasu', { count: formatNumber(rir) });
}

/** How many more reps the athlete could have done: the same answer in the list and in the carousel. `value` is the stored RPE. */
export function RirPicker({ value, onChange, className }: { value: number | undefined; onChange: (rpe: number | undefined) => void; className?: string }) {
  const rir = value ? rpeToRir(Number(value)) : null;
  return (
    <div className={className}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="eyebrow">{t('RIR · zapas powtórzeń')}</span>
        <span className="text-xs text-muted-foreground">{rir !== null ? rirMeaning(rir) : t('Ile powtórzeń zostało?')}</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5" role="group" aria-label={t('RIR · zapas powtórzeń')}>
        {RIR_OPTIONS.map(option => (
          <Chip
            key={option}
            active={rir === option}
            aria-label={`RIR ${formatNumber(option)}, ${rirMeaning(option)}`}
            className={cn('justify-center px-0 tabular-nums')}
            onClick={() => {
              haptic('tap');
              onChange(rir === option ? undefined : 10 - option);
            }}
          >
            {formatNumber(option)}
          </Chip>
        ))}
      </div>
    </div>
  );
}
