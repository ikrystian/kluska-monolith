import { useEffect, useState } from 'react';
import { differenceInCalendarDays, endOfDay, format, parseISO, startOfDay, startOfMonth, startOfYear, subDays } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Chip } from '@/components/ui/filter-chips';
import { cn } from '@/lib/utils';
import { formatDate, t, tc } from '@/i18n';

/* ---------- Date range ---------- */

export type RangePreset = '7d' | '30 dni' | 'month' | 'year' | 'all' | 'custom';

export interface SummaryRange {
  preset: RangePreset;
  /** `null` means "from the very beginning". */
  from: Date | null;
  to: Date;
}

const PRESETS: { id: Exclude<RangePreset, 'custom'>; label: string }[] = [
  { id: '7d', label: t('Ostatnie 7 dni') },
  { id: '30 dni', label: t('Ostatnie 30 dni') },
  { id: 'month', label: t('Ten miesiąc') },
  { id: 'year', label: t('Ten rok') },
  { id: 'all', label: t('Wszystko') },
];

export function presetRange(preset: Exclude<RangePreset, 'custom'>): SummaryRange {
  const now = new Date();
  const to = endOfDay(now);
  switch (preset) {
    case '7d':
      return { preset, from: startOfDay(subDays(now, 6)), to };
    case '30 dni':
      return { preset, from: startOfDay(subDays(now, 29)), to };
    case 'month':
      return { preset, from: startOfMonth(now), to };
    case 'year':
      return { preset, from: startOfYear(now), to };
    case 'all':
      return { preset, from: null, to };
  }
}

export function rangeLabel(range: SummaryRange): string {
  const preset = PRESETS.find(p => p.id === range.preset);
  if (preset) return preset.label;
  const fmt = (d: Date) => formatDate(d, 'd MMM yyyy');
  return range.from ? `${fmt(range.from)} – ${fmt(range.to)}` : t('do {date}', { date: fmt(range.to) });
}

/** "4 gru – 2 sty"; the year shows once the range is a year long or ended in another one. `null` without a start. */
export function rangeDates({ from, to }: SummaryRange): string | null {
  if (!from) return null;
  const pattern = differenceInCalendarDays(to, from) >= 366 || to.getFullYear() !== new Date().getFullYear() ? 'd MMM yy' : 'd MMM';
  const [start, end] = [formatDate(from, pattern), formatDate(to, pattern)];
  return start === end ? start : `${start} – ${end}`;
}

const toInputValue = (d: Date | null) => (d ? format(d, 'yyyy-MM-dd') : '');

export function SummaryRangeDialog({
  open,
  onOpenChange,
  value,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: SummaryRange;
  onApply: (range: SummaryRange) => void;
}) {
  const [preset, setPreset] = useState<RangePreset>(value.preset);
  const [fromInput, setFromInput] = useState(toInputValue(value.from));
  const [toInput, setToInput] = useState(toInputValue(value.to));

  // Re-seed the draft from the applied range every time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setPreset(value.preset);
    setFromInput(toInputValue(value.from));
    setToInput(toInputValue(value.to));
  }, [open, value]);

  const selectPreset = (id: Exclude<RangePreset, 'custom'>) => {
    const r = presetRange(id);
    setPreset(id);
    setFromInput(toInputValue(r.from));
    setToInput(toInputValue(r.to));
  };

  const error =
    preset === 'custom'
      ? !fromInput || !toInput
        ? t('Wybierz datę początkową i końcową.')
        : fromInput > toInput
          ? t('Data początkowa nie może być późniejsza niż końcowa.')
          : null
      : null;

  const apply = () => {
    if (error) return;
    onApply(
      preset === 'custom'
        ? { preset, from: startOfDay(parseISO(fromInput)), to: endOfDay(parseISO(toInput)) }
        : presetRange(preset)
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Zakres podsumowania')}</DialogTitle>
          <DialogDescription>{t('Wybierz gotowy okres albo ustaw własne daty.')}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2">
          {PRESETS.map(p => (
            <Chip key={p.id} active={preset === p.id} onClick={() => selectPreset(p.id)} className={cn(p.id === 'all' && 'col-span-2')}>
              {p.label}
            </Chip>
          ))}
        </div>

        <div className="space-y-3 border-t border-border pt-4">
          <p className="eyebrow">{t('Własny zakres')}</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="summary-from">{tc('zakres dat', 'Od')}</Label>
              <Input
                id="summary-from"
                type="date"
                value={fromInput}
                max={toInput || undefined}
                onChange={e => {
                  setPreset('custom');
                  setFromInput(e.target.value);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="summary-to">{tc('zakres dat', 'Do')}</Label>
              <Input
                id="summary-to"
                type="date"
                value={toInput}
                min={fromInput || undefined}
                onChange={e => {
                  setPreset('custom');
                  setToInput(e.target.value);
                }}
              />
            </div>
          </div>
          {error && <p className="text-xs font-medium text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button type="button" onClick={apply} disabled={!!error}>
            {t('Zastosuj')}
          </Button>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('Anuluj')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
