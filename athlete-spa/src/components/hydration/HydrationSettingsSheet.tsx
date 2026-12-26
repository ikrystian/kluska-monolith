import { useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Stepper } from '@/components/ui/stepper';
import { Switch } from '@/components/ui/switch';
import { formatVolume, intervalLabel, minutesToTime, timeToMinutes } from '@/components/hydration/hydration-format';
import { useHydrationActions, type Hydration } from '@/hooks/useHydration';
import { useToast } from '@/hooks/use-toast';
import { AMOUNT_ML, GOAL_ML, ML_PER_KG, reminderTimes } from '@/lib/hydration';
import { REMINDER_INTERVALS, getWaterReminderSettings, setWaterReminderSettings } from '@/lib/hydration-reminders';
import { haptic } from '@/lib/haptics';
import { isLocalRemindersSupported, syncWaterReminders } from '@/lib/local-reminders';
import { formatNumber, plural, t } from '@/i18n';

interface HydrationSettingsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hydration: Hydration;
  /** Today's state, for planning the reminders anew. */
  reminderState: { goalMet: boolean; lastDrinkAt?: string };
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section>
      <p className="eyebrow mb-2">{label}</p>
      {children}
    </section>
  );
}

/** Goal, quick portions and reminders in one place, saved together. */
export function HydrationSettingsSheet({ open, onOpenChange, ...props }: HydrationSettingsSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" onOpenAutoFocus={event => event.preventDefault()}>
        <SettingsForm {...props} onClose={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function SettingsForm({ hydration, reminderState, onClose }: Omit<HydrationSettingsSheetProps, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const { saveSettings } = useHydrationActions();
  const { toast } = useToast();
  const remindersSupported = isLocalRemindersSupported();

  const [mode, setMode] = useState<'suggested' | 'own'>(hydration.ownGoalMl === null ? 'suggested' : 'own');
  const [ownGoal, setOwnGoal] = useState(hydration.currentGoalMl);
  const [portions, setPortions] = useState(hydration.portions);
  const [reminders, setReminders] = useState(getWaterReminderSettings);
  const [isSaving, setIsSaving] = useState(false);

  const count = reminderTimes(reminders).length;
  const invalidWindow = reminders.enabled && reminders.to <= reminders.from;

  const save = async () => {
    setIsSaving(true);
    const saved = await saveSettings({ ...(mode === 'own' ? { goalMl: ownGoal } : {}), portionsMl: portions });
    if (!saved) {
      setIsSaving(false);
      return;
    }
    setWaterReminderSettings(reminders);
    const planned = !remindersSupported || (await syncWaterReminders(reminderState));
    setIsSaving(false);
    haptic('success');
    if (!planned && reminders.enabled) {
      toast({
        title: t('Brak zgody na powiadomienia'),
        description: t('Włącz powiadomienia dla aplikacji w ustawieniach telefonu.'),
        variant: 'destructive',
      });
    }
    onClose();
  };

  const timeField = (key: 'from' | 'to', label: string) => (
    <label className="min-w-0 flex-1">
      <span className="mb-1 block text-xs font-semibold text-muted-foreground">{label}</span>
      <Input
        type="time"
        value={minutesToTime(reminders[key])}
        className="h-11 px-2 text-center font-semibold tabular-nums"
        onChange={event => {
          const minutes = timeToMinutes(event.target.value);
          if (minutes !== null) setReminders(current => ({ ...current, [key]: minutes }));
        }}
      />
    </label>
  );

  return (
    <div className="space-y-6">
      <SheetHeader className="text-left">
        <SheetTitle>{t('Ustawienia nawodnienia')}</SheetTitle>
        <SheetDescription className="sr-only">{t('Cel, porcje i przypomnienia')}</SheetDescription>
      </SheetHeader>

      <Group label={t('Cel dzienny')}>
        <SegmentedControl
          label={t('Cel dzienny')}
          options={[
            { value: 'suggested', label: t('Sugerowany') },
            { value: 'own', label: t('Własny') },
          ]}
          value={mode}
          onChange={setMode}
        />
        <div className="mt-3 flex min-h-12 items-center">
          {mode === 'own' ? (
            <Stepper className="w-full" label={t('Cel dzienny')} value={ownGoal} onChange={setOwnGoal} min={GOAL_ML.min} max={GOAL_ML.max} step={100} format={formatVolume} />
          ) : (
            <p className="num w-full text-center text-[1.75rem]">{formatVolume(hydration.suggestedMl)}</p>
          )}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {hydration.weight
            ? t('Sugerowany cel to ok. {perKg} ml na kilogram, przy Twojej wadze {weight} kg.', { perKg: ML_PER_KG, weight: formatNumber(hydration.weight, { maximumFractionDigits: 1 }) })
            : t('Uzupełnij wagę w profilu, a sugerowany cel się do niej dopasuje.')}{' '}
          {t('W ciąży oraz przy chorobach nerek lub serca ustal ilość płynów z lekarzem.')}
        </p>
      </Group>

      <Group label={t('Szybkie porcje')}>
        <div className="divide-y divide-border border-y border-border">
          {portions.map((ml, index) => (
            <div key={index} className="flex items-center justify-between gap-3 py-2">
              <span className="text-[15px] font-semibold">{t('Porcja {number}', { number: index + 1 })}</span>
              <Stepper
                className="w-52"
                label={t('Porcja {number}', { number: index + 1 })}
                value={ml}
                onChange={next => setPortions(current => current.map((portion, at) => (at === index ? next : portion)))}
                min={50}
                max={AMOUNT_ML.max}
                step={ml >= 1000 ? 50 : 10}
                format={value => `${value} ml`}
              />
            </div>
          ))}
        </div>
      </Group>

      <Group label={t('Przypomnienia')}>
        <label className="flex items-center gap-3 border-y border-border py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-snug">{t('Przypominaj o piciu')}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {remindersSupported ? t('Milkną, gdy cel na dziś jest zrobiony.') : t('Dostępne w aplikacji na Androida.')}
            </span>
          </span>
          <Switch
            checked={reminders.enabled}
            disabled={!remindersSupported}
            onCheckedChange={enabled => setReminders(current => ({ ...current, enabled }))}
          />
        </label>
        {remindersSupported && reminders.enabled && (
          <div className="space-y-3 pt-3">
            <div className="flex gap-3">
              {timeField('from', t('Od'))}
              {timeField('to', t('Do'))}
            </div>
            <SegmentedControl
              label={t('Jak często')}
              options={REMINDER_INTERVALS.map(value => ({ value, label: intervalLabel(value) }))}
              value={reminders.every}
              onChange={every => setReminders(current => ({ ...current, every }))}
            />
            {invalidWindow ? (
              <p role="alert" className="text-xs text-destructive">{t('Godzina końca musi być późniejsza niż początku.')}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t('Najwyżej {reminders} dziennie. Zapisane na tym urządzeniu.', { reminders: plural(count, 'przypomnienie', 'przypomnienia', 'przypomnień') })}
              </p>
            )}
          </div>
        )}
      </Group>

      <Button type="button" className="w-full" onClick={() => void save()} disabled={isSaving || invalidWindow}>
        {isSaving && <Loader2 className="animate-spin" />}
        {t('Zapisz')}
      </Button>
    </div>
  );
}
