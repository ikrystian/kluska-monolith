import { useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Chip, ChipRow } from '@/components/ui/filter-chips';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Stepper } from '@/components/ui/stepper';
import { DRINKS, formatVolume, minutesToTime, timeToMinutes } from '@/components/hydration/hydration-format';
import { AMOUNT_ML, DRINK_KINDS } from '@/lib/hydration';
import type { DrinkKind, WaterEntry } from '@/lib/types';
import { t } from '@/i18n';

const QUICK_AMOUNTS = [150, 250, 330, 500, 1000];

export interface DrinkValues {
  amountMl: number;
  drink: DrinkKind;
  /** Minutes after midnight on the day of the drink. */
  time: number;
}

/** What the sheet is open for: a new drink or one being changed. */
export type DrinkTarget = { entry?: WaterEntry; amountMl: number };

interface DrinkSheetProps {
  open: boolean;
  target: DrinkTarget;
  onOpenChange: (open: boolean) => void;
  /** Resolves to false when saving failed; the sheet then stays open. */
  onSave: (values: DrinkValues) => Promise<boolean> | boolean;
  onDelete?: (entry: WaterEntry) => void;
  /** The shown day is today, so a later hour has not come yet. */
  isToday: boolean;
}

const minuteOf = (date: Date) => date.getHours() * 60 + date.getMinutes();

export function DrinkSheet({ open, onOpenChange, ...props }: DrinkSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" onOpenAutoFocus={event => event.preventDefault()}>
        {/* Mounted with the sheet, so every opening starts from the target's values. */}
        <DrinkForm {...props} onClose={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function DrinkForm({ target, onSave, onDelete, isToday, onClose }: Omit<DrinkSheetProps, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const { entry } = target;
  const [drink, setDrink] = useState<DrinkKind>(entry?.drink ?? 'water');
  const [amountMl, setAmountMl] = useState(target.amountMl);
  const [time, setTime] = useState(() => minutesToTime(minuteOf(entry ? new Date(entry.at) : new Date())));
  const [isSaving, setIsSaving] = useState(false);

  const minutes = timeToMinutes(time);
  const inFuture = isToday && minutes !== null && minutes > minuteOf(new Date());

  const save = async () => {
    if (minutes === null || inFuture || isSaving) return;
    setIsSaving(true);
    const saved = await onSave({ amountMl, drink, time: minutes });
    setIsSaving(false);
    if (saved) onClose();
  };

  return (
    <div className="space-y-5">
      <SheetHeader className="text-left">
        <SheetTitle>{entry ? t('Zmień wpis') : t('Dodaj napój')}</SheetTitle>
        <SheetDescription>{t('Każdy napój bezalkoholowy liczy się do celu całą objętością.')}</SheetDescription>
      </SheetHeader>

      <ChipRow label={t('Rodzaj napoju')} wrap>
        {DRINK_KINDS.map(kind => (
          <Chip key={kind} icon={DRINKS[kind].icon} active={drink === kind} onClick={() => setDrink(kind)}>
            {DRINKS[kind].label}
          </Chip>
        ))}
      </ChipRow>

      <div>
        <Stepper label={t('Ilość')} value={amountMl} onChange={setAmountMl} min={AMOUNT_ML.min} max={AMOUNT_ML.max} step={10} format={value => `${value} ml`} />
        <div className="mt-3 grid grid-cols-5 gap-1.5">
          {QUICK_AMOUNTS.map(ml => (
            <button
              key={ml}
              type="button"
              aria-pressed={amountMl === ml}
              onClick={() => setAmountMl(ml)}
              className="press h-10 rounded-md border border-border text-[13px] font-semibold tabular-nums aria-pressed:border-foreground"
            >
              {formatVolume(ml)}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="flex items-center justify-between gap-3">
          <span className="text-[15px] font-semibold">{t('Godzina')}</span>
          <Input type="time" value={time} onChange={event => setTime(event.target.value)} className="h-10 w-36 text-center font-semibold tabular-nums" />
        </label>
        {inFuture && <p role="alert" className="mt-1.5 text-right text-xs text-destructive">{t('Ta godzina jeszcze nie minęła.')}</p>}
      </div>

      <div className="flex gap-2">
        {entry && onDelete && (
          <Button
            type="button"
            variant="secondary"
            className="shrink-0 px-4 text-destructive"
            disabled={isSaving}
            onClick={() => {
              onDelete(entry);
              onClose();
            }}
          >
            <Trash2 /> {t('Usuń')}
          </Button>
        )}
        <Button type="button" className="min-w-0 flex-1" onClick={() => void save()} disabled={isSaving || minutes === null || inFuture}>
          {isSaving && <Loader2 className="animate-spin" />}
          {entry ? t('Zapisz') : t('Dodaj {amount}', { amount: formatVolume(amountMl) })}
        </Button>
      </div>
    </div>
  );
}
