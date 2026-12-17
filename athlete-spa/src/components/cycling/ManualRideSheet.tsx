import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { useCreateDoc, useUpdateDoc, useUser } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import type { CyclingSession } from '@/lib/types';
import { formatSpeed, RIDE_COLOR } from './cycling-format';
import { t } from '@/i18n';

/** Empty input → undefined, otherwise a number within [min, max]. */
const optionalNumber = (min: number, max: number) =>
  z.preprocess(
    v => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z
      .number({ error: t('Podaj liczbę.') })
      .min(min, t('Min. {value}.', { value: min }))
      .max(max, t('Max {value}.', { value: max }))
      .optional()
  );

const rideSchema = z
  .object({
    date: z.string().min(1, t('Podaj datę.')),
    title: z.string().max(120).optional(),
    hours: z.coerce.number().int().min(0).max(48),
    minutes: z.coerce.number().int().min(0).max(59, t('Max 59.')),
    seconds: z.coerce.number().int().min(0).max(59, t('Max 59.')),
    distance: optionalNumber(0, 1000),
    calories: optionalNumber(0, 20000),
    avgPower: optionalNumber(0, 3000),
    avgCadence: optionalNumber(0, 250),
    avgHeartRate: optionalNumber(30, 250),
    maxHeartRate: optionalNumber(30, 250),
    perceivedEffort: optionalNumber(1, 10),
    notes: z.string().optional(),
  })
  .refine(v => v.hours * 3600 + v.minutes * 60 + v.seconds > 0, {
    message: t('Podaj czas jazdy.'),
    path: ['minutes'],
  })
  .refine(v => new Date(v.date) <= new Date(), { message: t('Data nie może być z przyszłości.'), path: ['date'] })
  .refine(v => !v.avgHeartRate || !v.maxHeartRate || v.maxHeartRate >= v.avgHeartRate, {
    message: t('Tętno maks. nie może być niższe od średniego.'),
    path: ['maxHeartRate'],
  });

type RideFormInput = z.input<typeof rideSchema>;
type RideFormValues = z.output<typeof rideSchema>;

const nowLocal = () => format(new Date(), "yyyy-MM-dd'T'HH:mm");

const emptyDefaults = (): RideFormInput => ({
  date: nowLocal(),
  title: '',
  hours: 0,
  minutes: undefined,
  seconds: 0,
  distance: undefined,
  calories: undefined,
  avgPower: undefined,
  avgCadence: undefined,
  avgHeartRate: undefined,
  maxHeartRate: undefined,
  perceivedEffort: undefined,
  notes: '',
});

function defaultsFor(ride?: CyclingSession | null): RideFormInput {
  if (!ride) return emptyDefaults();
  const totalSec = Math.round(ride.duration * 60);
  return {
    date: format(new Date(ride.date), "yyyy-MM-dd'T'HH:mm"),
    title: ride.title ?? '',
    hours: Math.floor(totalSec / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
    distance: ride.distance,
    calories: ride.calories,
    avgPower: ride.avgPower,
    avgCadence: ride.avgCadence,
    avgHeartRate: ride.avgHeartRate,
    maxHeartRate: ride.maxHeartRate,
    perceivedEffort: ride.perceivedEffort,
    notes: ride.notes ?? '',
  };
}

type NumericField = 'distance' | 'calories' | 'avgPower' | 'avgCadence' | 'avgHeartRate' | 'maxHeartRate';

/**
 * Bottom sheet for logging (or editing) a stationary-bike ride from the bike's
 * display or a watch. Outdoor GPS rides will be recorded, not typed, so the
 * environment is fixed to `indoor` for new entries and kept as-is when editing.
 */
export function ManualRideSheet({
  open,
  onOpenChange,
  onSaved,
  ride,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  /** Edit this ride instead of creating a new one. */
  ride?: CyclingSession | null;
}) {
  const { user } = useUser();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { createDoc, isLoading: isCreating } = useCreateDoc();
  const { updateDoc, isLoading: isUpdating } = useUpdateDoc();
  const isEditing = Boolean(ride);
  const form = useForm<RideFormInput, unknown, RideFormValues>({
    resolver: zodResolver(rideSchema),
    defaultValues: defaultsFor(ride),
  });

  useEffect(() => {
    if (open) form.reset(defaultsFor(ride));
  }, [open, ride, form]);

  const [distance, hours, minutes, seconds, effort] = form.watch(['distance', 'hours', 'minutes', 'seconds', 'perceivedEffort']);
  const totalMin = (Number(hours) || 0) * 60 + (Number(minutes) || 0) + (Number(seconds) || 0) / 60;
  const previewSpeed = Number(distance) > 0 && totalMin > 0 ? Number(distance) / (totalMin / 60) : undefined;

  const onSubmit = async (data: RideFormValues) => {
    if (!user) return;
    const duration = data.hours * 60 + data.minutes + data.seconds / 60;
    const payload = {
      date: new Date(data.date).toISOString(),
      title: data.title?.trim() || undefined,
      duration,
      distance: data.distance || undefined,
      avgSpeed: data.distance ? Math.round((data.distance / (duration / 60)) * 10) / 10 : undefined,
      calories: data.calories,
      avgPower: data.avgPower,
      avgCadence: data.avgCadence,
      avgHeartRate: data.avgHeartRate,
      maxHeartRate: data.maxHeartRate,
      perceivedEffort: data.perceivedEffort,
      notes: data.notes?.trim() || undefined,
    };
    try {
      if (ride) {
        // PATCH replaces only what is sent: send cleared fields as null so they really clear.
        const patch = Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, v === undefined ? null : v]));
        await updateDoc('cyclingSessions', ride.id, patch);
        haptic('success');
        toast({ title: t('Zapisano zmiany') });
        onOpenChange(false);
        onSaved();
        return;
      }
      const saved = await createDoc('cyclingSessions', {
        ...payload,
        environment: 'indoor',
        source: 'manual',
        ownerId: user.uid,
      });
      haptic('success');
      toast({ title: t('Jazda zapisana'), description: t('Dodano ją do Twojej historii.') });
      onOpenChange(false);
      onSaved();
      if (saved?.id && !saved.__offline) navigate(`/athlete/cycling/${saved.id}`);
    } catch (error) {
      console.error('Error saving ride:', error);
      haptic('warning');
      toast({ title: t('Błąd'), description: t('Nie udało się zapisać jazdy.'), variant: 'destructive' });
    }
  };

  const timeField = (name: 'hours' | 'minutes' | 'seconds', label: string, placeholder: string) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className="space-y-1">
          <FormControl>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              placeholder={placeholder}
              className="h-12 rounded-xl text-center text-lg font-semibold tabular-nums"
              aria-label={label}
              {...field}
              value={(field.value as number | undefined) ?? ''}
            />
          </FormControl>
          <p className="text-center text-xs font-semibold text-muted-foreground">{label}</p>
        </FormItem>
      )}
    />
  );

  const numberField = (name: NumericField, label: string, unit: string, placeholder: string, decimal = false) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className="space-y-1.5">
          <FormLabel className="text-xs">{label}</FormLabel>
          <div className="relative">
            <FormControl>
              <Input
                type="number"
                inputMode={decimal ? 'decimal' : 'numeric'}
                step={decimal ? '0.1' : '1'}
                min={0}
                placeholder={placeholder}
                className="h-12 rounded-xl pr-14 text-lg font-semibold tabular-nums"
                {...field}
                value={(field.value as number | string | undefined) ?? ''}
              />
            </FormControl>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
              {unit}
            </span>
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  const isSaving = isCreating || isUpdating;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5"
      >
        <SheetHeader className="mb-4 text-left">
          <SheetTitle className="font-headline text-xl">
            {isEditing ? t('Edytuj jazdę') : t('Dodaj jazdę na rowerze stacjonarnym')}
          </SheetTitle>
          <SheetDescription>{t('Przepisz dane z wyświetlacza roweru lub zegarka. Wymagany jest tylko czas.')}</SheetDescription>
        </SheetHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
            <div className="space-y-2">
              <FormLabel>{t('Czas')}</FormLabel>
              <div className="grid grid-cols-3 gap-2">
                {timeField('hours', t('godz'), '0')}
                {timeField('minutes', 'min', '45')}
                {timeField('seconds', t('sek'), '0')}
              </div>
              {(form.formState.errors.minutes || form.formState.errors.seconds) && (
                <p className="text-sm font-medium text-destructive">
                  {form.formState.errors.minutes?.message ?? form.formState.errors.seconds?.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {numberField('distance', t('Dystans'), 'km', '20,0', true)}
              {numberField('calories', t('Kalorie'), 'kcal', '400')}
              {numberField('avgPower', t('Śr. moc'), 'W', '150')}
              {numberField('avgCadence', t('Śr. kadencja'), 'rpm', '85')}
              {numberField('avgHeartRate', t('Śr. tętno'), 'bpm', '135')}
              {numberField('maxHeartRate', t('Maks. tętno'), 'bpm', '165')}
            </div>

            {previewSpeed !== undefined && (
              <div className="flex items-center justify-between rounded-2xl bg-secondary/60 px-4 py-3">
                <span className="text-sm text-muted-foreground">{t('Średnia prędkość')}</span>
                <span className="font-display text-2xl font-bold tabular-nums">{formatSpeed(previewSpeed)}</span>
              </div>
            )}

            <div className="space-y-2">
              <FormLabel>{t('Odczuwalny wysiłek (opcjonalnie)')}</FormLabel>
              <div className="grid grid-cols-10 gap-1" role="radiogroup" aria-label={t('Odczuwalny wysiłek')}>
                {Array.from({ length: 10 }, (_, i) => i + 1).map(value => {
                  const selected = Number(effort) === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() =>
                        form.setValue('perceivedEffort', selected ? undefined : value, { shouldDirty: true })
                      }
                      className={cn(
                        'h-10 rounded-lg text-sm font-bold tabular-nums transition-colors',
                        selected ? 'text-white' : 'bg-secondary/60 text-muted-foreground'
                      )}
                      style={selected ? { backgroundColor: RIDE_COLOR } : undefined}
                    >
                      {value}
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-between text-[11px] font-medium text-muted-foreground">
                <span>{t('lekko')}</span>
                <span>{t('maksymalnie')}</span>
              </div>
            </div>

            <FormField
              control={form.control}
              name="date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Kiedy')}</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" max={nowLocal()} className="h-12 rounded-xl" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Nazwa (opcjonalnie)')}</FormLabel>
                  <FormControl>
                    <Input placeholder={t('np. Interwały 4×4')} className="h-12 rounded-xl" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Notatki (opcjonalnie)')}</FormLabel>
                  <FormControl>
                    <Textarea placeholder={t('Opór, program, samopoczucie…')} className="rounded-xl" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={isSaving}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? t('Zapisz zmiany') : t('Zapisz jazdę')}
            </Button>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  );
}
