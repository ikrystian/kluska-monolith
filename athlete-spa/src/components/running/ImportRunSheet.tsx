import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileUp, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api-client';
import type { GeoPoint } from '@/lib/geo';
import { GpxParseError, MAX_GPX_BYTES, parseGpx } from '@/lib/gpx';
import { haptic } from '@/lib/haptics';
import { formatDate, formatDecimal, t } from '@/i18n';
import { formatPace } from './running-format';

// Mapbox GL loads only once there is a route to show.
const RouteMap = lazy(() => import('./RouteMap').then(m => ({ default: m.RouteMap })));

interface ImportedRun {
  id?: string;
  date: string;
  distance: number;
  duration: number;
  avgPace: number;
  polyline: string;
}

/** An error whose message is meant for the athlete. */
class ImportError extends Error {}

function messageOf(error: unknown): string {
  if (error instanceof ImportError) return error.message;
  if (error instanceof GpxParseError) {
    if (error.code === 'no_times') return t('Ten plik zawiera samą trasę, bez czasów. Wyeksportuj z zegarka zapis biegu.');
    if (error.code === 'not_a_run') return t('To nie jest zapis biegu.');
    return t('Nie udało się odczytać tego pliku GPX.');
  }
  return t('Nie udało się zaimportować biegu. Sprawdź połączenie i spróbuj ponownie.');
}

async function sendRun(points: GeoPoint[], preview: boolean): Promise<ImportedRun> {
  const response = await apiFetch('/api/athlete/running/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ points, preview }),
  });
  if (response.status === 409) throw new ImportError(t('Ten bieg jest już w Twojej historii.'));
  if (response.status === 400) throw new ImportError(t('Z tego pliku nie da się odczytać biegu.'));
  if (response.status === 429) throw new ImportError(t('Za dużo importów naraz. Spróbuj ponownie później.'));
  if (!response.ok) throw new Error(`Import failed: ${response.status}`);
  return (await response.json()).data;
}

/** Bottom sheet that adds a run from a GPX file: pick, check, save. */
export function ImportRunSheet({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<{ points: GeoPoint[]; run: ImportedRun } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPicked(null);
    setError(null);
  }, [open]);

  const work = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (problem) {
      console.error('Run import failed:', problem);
      haptic('warning');
      setError(messageOf(problem));
    } finally {
      setBusy(false);
    }
  };

  const pick = (file: File) =>
    work(async () => {
      setPicked(null);
      if (file.size > MAX_GPX_BYTES) throw new ImportError(t('Plik jest za duży. Limit to 10 MB.'));
      const points = parseGpx(await file.text());
      setPicked({ points, run: await sendRun(points, true) });
    });

  const save = () =>
    work(async () => {
      if (!picked) return;
      const saved = await sendRun(picked.points, false);
      haptic('success');
      toast({ title: t('Bieg zapisany'), description: t('Dodano go do Twojej historii.') });
      onOpenChange(false);
      onSaved();
      if (saved.id) navigate(`/athlete/running/${saved.id}`);
    });

  const run = picked?.run;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5"
      >
        <SheetHeader className="mb-4 text-left">
          <SheetTitle className="font-headline text-xl">{t('Importuj bieg z pliku')}</SheetTitle>
          <SheetDescription>{t('Wybierz plik GPX z zegarka lub innej aplikacji. Za importowane biegi nie ma FitCoins.')}</SheetDescription>
        </SheetHeader>

        <input
          ref={inputRef}
          type="file"
          accept=".gpx,application/gpx+xml,application/xml,text/xml,application/octet-stream"
          className="hidden"
          aria-label={t('Wybierz plik')}
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void pick(file);
          }}
        />

        <div className="space-y-4">
          {run && (
            <>
              <div className="overflow-hidden rounded-2xl">
                <Suspense fallback={<Skeleton className="h-[220px] w-full rounded-none" />}>
                  <RouteMap key={run.polyline} polyline={run.polyline} className="h-[220px]" />
                </Suspense>
              </div>
              <p className="text-sm font-semibold">{formatDate(new Date(run.date), 'd MMMM yyyy, HH:mm')}</p>
              <dl className="grid grid-cols-3 gap-2">
                {[
                  { label: t('Dystans'), value: `${formatDecimal(run.distance, 2)} km` },
                  { label: t('Czas'), value: `${Math.round(run.duration)} min` },
                  { label: t('Średnie tempo'), value: formatPace(run.avgPace) },
                ].map(stat => (
                  <div key={stat.label} className="min-w-0 rounded-xl bg-secondary/60 px-3 py-2.5">
                    <dt className="truncate text-[11px] text-muted-foreground">{stat.label}</dt>
                    <dd className="mt-0.5 truncate font-display text-lg font-bold tabular-nums">{stat.value}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}

          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}

          {run && (
            <Button type="button" size="lg" className="h-12 w-full text-base" disabled={busy} onClick={() => void save()}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {t('Zapisz bieg')}
            </Button>
          )}
          <Button
            type="button"
            size="lg"
            variant={run ? 'secondary' : 'default'}
            className="h-12 w-full text-base"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            {busy && !run ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
            {run ? t('Wybierz inny plik') : t('Wybierz plik')}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
