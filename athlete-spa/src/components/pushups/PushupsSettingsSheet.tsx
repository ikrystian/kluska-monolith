import { useEffect, useState, type ReactNode } from 'react';
import { Hand, Smartphone } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { isLocalRemindersSupported, syncPushupReminders } from '@/lib/local-reminders';
import { isProximityAvailable } from '@/lib/pushups/proximity';
import { REST_OPTIONS, usePushupSettings, type PushupRestSetting } from '@/lib/pushups/settings';
import { formatDate, t } from '@/i18n';

/** ISO weekdays, Monday first; labels from a known Monday so they follow the app language. */
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7].map(isoDay => ({
  isoDay,
  label: formatDate(new Date(2024, 0, isoDay), 'EEEEEE'),
}));

function restLabel(rest: PushupRestSetting): string {
  return rest === 'auto' ? t('Auto') : `${rest}`;
}

function Group({ label, children, note }: { label: string; children: ReactNode; note?: string }) {
  return (
    <section className="mt-6">
      <p className="eyebrow mb-2">{label}</p>
      {children}
      {note && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
    </section>
  );
}

function ToggleRow({ title, description, control }: { title: string; description?: string; control: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold leading-snug">{title}</p>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      {control}
    </div>
  );
}

export function PushupsSettingsSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [settings, update] = usePushupSettings();
  const { toast } = useToast();
  const [proximity, setProximity] = useState(false);
  const remindersSupported = isLocalRemindersSupported();

  useEffect(() => {
    if (!open) return;
    let alive = true;
    void isProximityAvailable().then(available => {
      if (alive) setProximity(available);
    });
    return () => {
      alive = false;
    };
  }, [open]);

  const { reminders } = settings;
  const time = `${String(reminders.hour).padStart(2, '0')}:${String(reminders.minute).padStart(2, '0')}`;

  /** Saves the reminder part and reschedules the phone's notifications straight away. */
  const updateReminders = async (patch: Partial<typeof reminders>) => {
    update({ reminders: { ...reminders, ...patch } });
    const ok = await syncPushupReminders();
    if (!ok && (patch.enabled ?? reminders.enabled)) {
      toast({
        title: t('Brak zgody na powiadomienia'),
        description: t('Włącz powiadomienia dla aplikacji w ustawieniach telefonu.'),
        variant: 'destructive',
      });
    }
  };

  const methods = [
    { id: 'tap', icon: Hand, title: t('Dotyk ekranu'), text: t('Dotknij ekranu nosem lub klatką przy każdej pompce.') },
    {
      id: 'proximity',
      icon: Smartphone,
      title: t('Czujnik zbliżeniowy'),
      text: proximity ? t('Telefon pod klatką liczy sam — bez dotykania.') : t('Niedostępny na tym urządzeniu.'),
    },
  ] as const;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5"
      >
        <SheetHeader className="text-left">
          <p className="eyebrow">{t('Zapisane na tym urządzeniu.')}</p>
          <SheetTitle className="font-display text-[1.75rem] font-extrabold uppercase leading-none">{t('Ustawienia pompek')}</SheetTitle>
          <SheetDescription className="sr-only">{t('Liczenie, przerwy, dźwięk i przypomnienia')}</SheetDescription>
        </SheetHeader>

        <Group label={t('Liczenie powtórzeń')}>
          <div className="divide-y divide-border border-y border-border" role="radiogroup" aria-label={t('Liczenie powtórzeń')}>
            {methods.map(option => {
              const active = settings.countMethod === option.id;
              const disabled = option.id === 'proximity' && !proximity;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={disabled}
                  onClick={() => {
                    haptic('tap');
                    update({ countMethod: option.id });
                  }}
                  className="row-tap relative flex w-full items-center gap-3 py-3 text-left disabled:opacity-45"
                >
                  {active && <span aria-hidden className="absolute inset-y-0 -left-5 w-[3px] bg-primary" />}
                  <option.icon className={cn('h-5 w-5 shrink-0', active ? 'text-primary' : 'text-muted-foreground')} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{option.title}</span>
                    <span className="block text-xs text-muted-foreground">{option.text}</span>
                  </span>
                  <span
                    aria-hidden
                    className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-full border-2', active ? 'border-primary' : 'border-border')}
                  >
                    {active && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
                  </span>
                </button>
              );
            })}
          </div>
        </Group>

        <Group label={t('Przerwa między seriami')} note={t('Auto: 60 s na poziomach 1–5, 90 s na 6–10, 120 s wyżej.')}>
          <div className="flex segmented rounded-md border border-border p-0.5" role="group" aria-label={t('Przerwa między seriami')}>
            {REST_OPTIONS.map(option => (
              <button
                key={String(option)}
                type="button"
                aria-pressed={settings.rest === option}
                onClick={() => {
                  haptic('tap');
                  update({ rest: option });
                }}
                className="press font-label flex-1 rounded-sm py-2 text-[11px] font-semibold tabular-nums text-muted-foreground"
              >
                {restLabel(option)}
              </button>
            ))}
          </div>
        </Group>

        <Group label={t('Dźwięk')}>
          <div className="divide-y divide-border border-y border-border">
            <ToggleRow
              title={t('Liczenie na głos')}
              description={t('Lektor odczytuje każde powtórzenie.')}
              control={<Switch checked={settings.voice} onCheckedChange={voice => update({ voice })} />}
            />
            <ToggleRow
              title={t('Sygnał dźwiękowy')}
              description={t('Krótki dźwięk przy każdej pompce.')}
              control={<Switch checked={settings.beep} onCheckedChange={beep => update({ beep })} />}
            />
          </div>
        </Group>

        <Group label={t('Przypomnienia')}>
          <div className="divide-y divide-border border-y border-border">
            <ToggleRow
              title={t('Przypominaj o treningu')}
              description={remindersSupported ? t('Powiadomienie w wybrane dni.') : t('Dostępne w aplikacji na Androida.')}
              control={
                <Switch checked={reminders.enabled} disabled={!remindersSupported} onCheckedChange={enabled => void updateReminders({ enabled })} />
              }
            />
            {remindersSupported && reminders.enabled && (
              <div className="space-y-3 py-3">
                <div className="grid grid-cols-7 divide-x divide-border border border-border" role="group" aria-label={t('Dni tygodnia')}>
                  {WEEKDAYS.map(({ isoDay, label }) => {
                    const active = reminders.weekdays.includes(isoDay);
                    return (
                      <button
                        key={isoDay}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          void updateReminders({
                            weekdays: active ? reminders.weekdays.filter(day => day !== isoDay) : [...reminders.weekdays, isoDay],
                          })
                        }
                        className={cn(
                          'press font-label py-2.5 text-[11px] font-bold transition-colors',
                          active ? 'bg-foreground text-background' : 'text-muted-foreground active:bg-secondary'
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <label className="flex items-center justify-between gap-3">
                  <span className="text-[15px] font-semibold">{t('Godzina')}</span>
                  <Input
                    type="time"
                    value={time}
                    className="h-10 w-32 text-center font-semibold tabular-nums"
                    onChange={event => {
                      const [hour, minute] = event.target.value.split(':').map(Number);
                      if (Number.isInteger(hour) && Number.isInteger(minute)) void updateReminders({ hour, minute });
                    }}
                  />
                </label>
                <p className="text-xs text-muted-foreground">{t('Plan zakłada dzień przerwy między treningami — np. pn, śr, pt.')}</p>
              </div>
            )}
          </div>
        </Group>
      </SheetContent>
    </Sheet>
  );
}
