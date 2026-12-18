import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format } from 'date-fns';
import { ChevronDown, Loader2 } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { useCreateDoc, useUser } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import type { CyclingRideType } from '@/lib/types';
import { formatSpeed } from './cycling-format';
import { t } from '@/i18n';

/** Empty input → undefined, so optional metrics are simply left out of the document. */
const optionalNumber = (max: number) =>
  z.preprocess(
    v => (v === '' || v === null || v === undefined ? undefined : v),
    z.coerce.number().min(0, t('Wartość nie może być ujemna.')).max(max, t('Za duża wartość.')).optional()
  );

const rideSchema = z
  .object({
    date: z.string().min(1, t('Podaj datę.')),
    hours: z.coerce.number().int().min(0).max(48),
    minutes: z.coerce.number().int().min(0).max(59, t('Max 59.')),
    seconds: z.coerce.number().int().min(0).max(59, t('Max 59.')),
    distance: optionalNumber(1000),
    avgPower: optionalNumber(3000),
    avgCadence: optionalNumber(250),
    avgHeartRate: optionalNumber(250),
    maxHeartRate: optionalNumber(250),
    calories: optionalNumber(20000),
    resistance: optionalNumber(100),
    notes: z.string().optional(),
  })
  .refine(v => v.hours * 3600 + v.minutes * 60 + v.seconds > 0, {
    message: t('Podaj czas jazdy.'),
    path: ['minutes'],
  })
  .refine(v => new Date(v.date) <= new Date(), { message: t('Data nie może być z przyszłości.'), path: ['date'] });

type RideFormInput = z.input<typeof rideSchema>;
type RideFormValues = z.output<typeof rideSchema>;
type MetricName = 'avgPower' | 'avgCadence' | 'avgHeartRate' | 'maxHeartRate' | 'calories' | 'resistance';

const nowLocal = () => format(new Date(), "yyyy-MM-dd'T'HH:mm");

const defaults = (): RideFormInput => ({
  date: nowLocal(),
  hours: 0,
  minutes: undefined,
  seconds: 0,
  distance: undefined,
  avgPower: undefined,
  avgCadence: undefined,
  avgHeartRate: undefined,
  maxHeartRate: undefined,
  calories: undefined,
  resistance: undefined,
  notes: '',
});

/**
 * Bottom sheet for logging a ride by hand — today the stationary bike.
 * `rideType` is a prop so the same form can later log an outdoor ride
 * recorded without the GPS tracker.
 */
export function ManualRideSheet({
  open,
  onOpenChange,
  onSaved,
  rideType = 'stationary',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  rideType?: CyclingRideType;
}) {
  const { user } = useUser();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { createDoc, isLoading } = useCreateDoc();
  const [showMore, setShowMore] = useState(false);
  const form = useForm<RideFormInput, unknown, RideFormValues>({ resolver: zodResolver(rideSchema), defaultValues: defaults() });

  useEffect(() => {
    if (open) {
      form.reset(defaults());
      setShowMore(false);
    }
  }, [open, form]);

  // Surface errors hidden in the collapsed section.
  const { errors } = form.formState;
  useEffect(() => {
    if (errors.avgCadence || errors.maxHeartRate || errors.resistance) setShowMore(true);
  }, [errors.avgCadence, errors.maxHeartRate, errors.resistance]);

  const [distance, hours, minutes, seconds] = form.watch(['distance', 'hours', 'minutes', 'seconds']);
  const totalMin = (Number(hours) || 0) * 60 + (Number(minutes) || 0) + (Number(seconds) || 0) / 60;
  const previewSpeed = Number(distance) > 0 && totalMin > 0 ? Number(distance) / (totalMin / 60) : 0;

  const onSubmit = async (data: RideFormValues) => {
    if (!user) return;
    const duration = data.hours * 60 + data.minutes + data.seconds / 60;
    const metrics = Object.fromEntries(
      (['distance', 'avgPower', 'avgCadence', 'avgHeartRate', 'maxHeartRate', 'calories', 'resistance'] as const)
        .filter(key => data[key] !== undefined && data[key]! > 0)
        .map(key => [key, data[key]])
    );
    try {
      const saved = await createDoc('cyclingSessions', {
        ownerId: user.uid,
        rideType,
        source: 'manual',
        date: new Date(data.date).toISOString(),
        duration,
        ...metrics,
        ...(data.distance ? { avgSpeed: data.distance / (duration / 60) } : {}),
        notes: data.notes || undefined,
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

  const metricField = (name: MetricName, label: string, unit: string, placeholder: string) => (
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
                inputMode="numeric"
                min={0}
                placeholder={placeholder}
                className={cn('h-11 rounded-xl font-semibold tabular-nums', unit && 'pr-12')}
                {...field}
                value={(field.value as number | undefined) ?? ''}
              />
            </FormControl>
            {unit && (
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                {unit}
              </span>
            )}
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5"
      >
        <SheetHeader className="mb-4 text-left">
          <SheetTitle className="font-headline text-xl">
            {rideType === 'stationary' ? t('Rower stacjonarny') : t('Dodaj jazdę ręcznie')}
          </SheetTitle>
          <SheetDescription>{t('Przepisz dane z licznika roweru lub zegarka.')}</SheetDescription>
        </SheetHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
            <div className="space-y-2">
              <FormLabel>{t('Czas')}</FormLabel>
              <div className="grid grid-cols-3 gap-2">
                {timeField('hours', t('godz'), '0')}
                {timeField('minutes', 'min', '30')}
                {timeField('seconds', t('sek'), '0')}
              </div>
              {(errors.minutes || errors.seconds) && (
                <p className="text-sm font-medium text-destructive">{errors.minutes?.message ?? errors.seconds?.message}</p>
              )}
            </div>

            <FormField
              control={form.control}
              name="distance"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Dystans (opcjonalnie)')}</FormLabel>
                  <div className="relative">
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        placeholder={t('15,0')}
                        className="h-14 rounded-xl pr-12 font-display text-4xl font-bold tabular-nums"
                        {...field}
                        value={(field.value as number | undefined) ?? ''}
                      />
                    </FormControl>
                    <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground">
                      km
                    </span>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            {previewSpeed > 0 && (
              <div className="flex items-center justify-between rounded-2xl bg-secondary/60 px-4 py-3">
                <span className="text-sm text-muted-foreground">{t('Średnia prędkość')}</span>
                <span className="font-display text-2xl font-bold tabular-nums">{formatSpeed(previewSpeed)}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              {metricField('avgPower', t('Śr. moc'), 'W', '150')}
              {metricField('calories', t('Kalorie'), 'kcal', '300')}
              {metricField('avgHeartRate', t('Śr. tętno'), 'bpm', '135')}
              {showMore ? (
                metricField('maxHeartRate', t('Maks. tętno'), 'bpm', '165')
              ) : (
                <button
                  type="button"
                  onClick={() => setShowMore(true)}
                  className="row-tap mt-[1.375rem] flex h-11 items-center justify-center gap-1 rounded-xl border border-dashed border-border text-sm font-semibold text-muted-foreground"
                >
                  {t('Więcej danych')}
                  <ChevronDown className="h-4 w-4" />
                </button>
              )}
              {showMore && metricField('avgCadence', t('Śr. kadencja'), 'rpm', '85')}
              {showMore && rideType === 'stationary' && metricField('resistance', t('Poziom oporu'), '', '8')}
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
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Notatki (opcjonalnie)')}</FormLabel>
                  <FormControl>
                    <Textarea placeholder={t('Interwały, program treningowy, samopoczucie…')} className="rounded-xl" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={isLoading}>
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('Zapisz jazdę')}
            </Button>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  );
}
