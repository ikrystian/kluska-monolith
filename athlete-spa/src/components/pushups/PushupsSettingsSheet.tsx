import { useEffect, useState, type ReactNode } from 'react';
import { Bell, Hand, Smartphone, Timer, Volume2 } from 'lucide-react';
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
  return rest === 'auto' ? t('Auto') : `${rest} s`;
}

function Row({ icon: Icon, title, description, control }: { icon: typeof Bell; title: string; description?: string; control: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <Icon className="h-5 w-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold leading-snug">{title}</p>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      {control}
    </div>
  );
}

function Chip({ active, onClick, children, disabled }: { active: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'h-10 min-w-10 rounded-full px-3 text-sm font-semibold transition-colors disabled:opacity-40',
        active ? 'bg-foreground text-background' : 'bg-secondary text-secondary-foreground'
      )}
    >
      {children}
    </button>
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

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5"
      >
        <SheetHeader className="text-left">
          <SheetTitle>{t('Ustawienia pompek')}</SheetTitle>
          <SheetDescription>{t('Zapisane na tym urządzeniu.')}</SheetDescription>
        </SheetHeader>

        <section className="mt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('Liczenie powtórzeń')}</h3>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                { id: 'tap', icon: Hand, title: t('Dotyk ekranu'), text: t('Dotknij ekranu nosem lub klatką przy każdej pompce.') },
                {
                  id: 'proximity',
                  icon: Smartphone,
                  title: t('Czujnik zbliżeniowy'),
                  text: proximity ? t('Telefon pod klatką liczy sam — bez dotykania.') : t('Niedostępny na tym urządzeniu.'),
                },
              ] as const
            ).map(option => {
              const active = settings.countMethod === option.id;
              const disabled = option.id === 'proximity' && !proximity;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={disabled}
                  aria-pressed={active}
                  onClick={() => {
                    haptic('tap');
                    update({ countMethod: option.id });
                  }}
                  className={cn(
                    'rounded-2xl border p-3 text-left transition-colors disabled:opacity-50',
                    active ? 'border-primary bg-primary/10' : 'border-border bg-card'
                  )}
                >
                  <option.icon className={cn('h-5 w-5', active ? 'text-primary' : 'text-muted-foreground')} />
                  <p className="mt-2 text-sm font-semibold">{option.title}</p>
                  <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{option.text}</p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="mt-5">
          <div className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('Przerwa między seriami')}</h3>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {REST_OPTIONS.map(option => (
              <Chip key={String(option)} active={settings.rest === option} onClick={() => update({ rest: option })}>
                {restLabel(option)}
              </Chip>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {t('Auto: 60 s na poziomach 1–5, 90 s na 6–10, 120 s wyżej.')}
          </p>
        </section>

        <section className="mt-4 divide-y divide-border/60">
          <Row
            icon={Volume2}
            title={t('Liczenie na głos')}
            description={t('Lektor odczytuje każde powtórzenie.')}
            control={<Switch checked={settings.voice} onCheckedChange={voice => update({ voice })} />}
          />
          <Row
            icon={Volume2}
            title={t('Sygnał dźwiękowy')}
            description={t('Krótki dźwięk przy każdej pompce.')}
            control={<Switch checked={settings.beep} onCheckedChange={beep => update({ beep })} />}
          />
          <Row
            icon={Bell}
            title={t('Przypomnienia')}
            description={remindersSupported ? t('Powiadomienie w wybrane dni.') : t('Dostępne w aplikacji na Androida.')}
            control={
              <Switch
                checked={reminders.enabled}
                disabled={!remindersSupported}
                onCheckedChange={enabled => void updateReminders({ enabled })}
              />
            }
          />
        </section>

        {remindersSupported && reminders.enabled && (
          <section className="mt-1 space-y-3 rounded-2xl bg-card p-3">
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map(({ isoDay, label }) => {
                const active = reminders.weekdays.includes(isoDay);
                return (
                  <Chip
                    key={isoDay}
                    active={active}
                    onClick={() =>
                      void updateReminders({
                        weekdays: active ? reminders.weekdays.filter(day => day !== isoDay) : [...reminders.weekdays, isoDay],
                      })
                    }
                  >
                    {label}
                  </Chip>
                );
              })}
            </div>
            <label className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold">{t('Godzina')}</span>
              <Input
                type="time"
                value={time}
                className="h-10 w-32 rounded-xl text-center font-semibold tabular-nums"
                onChange={event => {
                  const [hour, minute] = event.target.value.split(':').map(Number);
                  if (Number.isInteger(hour) && Number.isInteger(minute)) void updateReminders({ hour, minute });
                }}
              />
            </label>
            <p className="text-xs text-muted-foreground">{t('Plan zakłada dzień przerwy między treningami — np. pn, śr, pt.')}</p>
          </section>
        )}
      </SheetContent>
    </Sheet>
  );
}
