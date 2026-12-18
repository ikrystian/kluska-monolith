import { ArrowDownRight, ArrowUpRight, Minus, Plus, Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { photos, PHOTO_FOCUS } from '@/lib/photos';
import { formatDecimal, plural, t } from '@/i18n';
import { formatDelta, relativeDays, type SeriesPoint } from './measurement-utils';

/** Tiny dependency-free trend line: the last few weigh-ins as a filled path. */
function Sparkline({ points }: { points: SeriesPoint[] }) {
  if (points.length < 2) return null;

  const W = 160;
  const H = 48;
  const values = points.map(p => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = points.map((p, i) => [(i / (points.length - 1)) * W, H - 6 - ((p.value - min) / span) * (H - 12)] as const);
  const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [lastX, lastY] = coords[coords.length - 1];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-12 w-full overflow-visible" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.35" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${W},${H} L0,${H} Z`} fill="url(#spark-fill)" />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={lastX} cy={lastY} r="3.5" fill="currentColor" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function DeltaPill({ delta, label }: { delta: number; label: string }) {
  const Icon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus;
  return (
    <span className="inline-flex items-center gap-1 rounded-sm border border-white/25 bg-black/35 px-2 py-1 text-xs font-semibold tabular-nums backdrop-blur-sm">
      <Icon className="h-3.5 w-3.5" />
      {formatDelta(delta, 'kg')}
      <span className="font-normal text-foreground/70">{label}</span>
    </span>
  );
}

interface MeasurementHeroProps {
  weights: SeriesPoint[];
  isLoading: boolean;
  onAdd: () => void;
}

/** Headline of the page: current weight, how it moved, and the one action that matters. */
export function MeasurementHero({ weights, isLoading, onAdd }: MeasurementHeroProps) {
  if (isLoading) return <Skeleton className="-mx-4 -mt-2 h-[20rem] rounded-none" />;

  const latest = weights[weights.length - 1];
  const previous = weights[weights.length - 2];
  const first = weights[0];
  const days = latest ? Math.max(0, Math.round((Date.now() - latest.date.getTime()) / 86_400_000)) : 0;
  const overdue = !!latest && days >= 7;

  return (
    <section className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
      <img
        src={photos.chalk}
        alt=""
        aria-hidden
        className="absolute inset-0 -z-10 h-full w-full object-cover"
        style={{ objectPosition: PHOTO_FOCUS[photos.chalk] }}
      />
      <span aria-hidden className="photo-scrim absolute inset-0 -z-10" />

      <div className="flex min-h-[20rem] flex-col justify-end px-5 pb-5 pt-14">
        <p className="eyebrow flex items-center gap-1.5">
          <Scale className="h-3.5 w-3.5" /> {latest ? t('Aktualna waga') : t('Pomiary')}
        </p>

        {latest ? (
          <>
            <div className="mt-2 flex items-end justify-between gap-4">
              <p className="font-poster text-[5rem] tabular-nums">
                {formatDecimal(latest.value, 1)}
                <span className="ml-1.5 font-body text-xl font-semibold normal-case text-foreground/70">kg</span>
              </p>
              {weights.length > 1 && (
                <div className="mb-2 w-28 shrink-0 text-primary">
                  <Sparkline points={weights.slice(-12)} />
                </div>
              )}
            </div>
            {(previous || (first && first.id !== latest.id)) && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {previous && <DeltaPill delta={latest.value - previous.value} label={t('od poprzedniego')} />}
                {first && first.id !== latest.id && previous?.id !== first.id && (
                  <DeltaPill delta={latest.value - first.value} label={t('od startu')} />
                )}
              </div>
            )}
          </>
        ) : (
          <div className="mt-2 max-w-md">
            <p className="font-poster text-[3rem]">{t('Zacznij mierzyć postępy')}</p>
            <p className="font-deck mt-2 text-[1.0625rem] leading-snug text-foreground/85">
              {t('Zapisz wagę, obwody i zdjęcia sylwetki. Po kilku pomiarach zobaczysz wykresy i porównanie przed/po.')}
            </p>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-3">
          <p className={cn('font-deck min-w-0 text-[1rem] leading-snug', overdue ? 'text-primary' : 'text-foreground/80')}>
            {latest
              ? overdue
                ? t('Minęło {days} — czas na nowy pomiar', { days: plural(days, 'dzień', 'dni', 'dni') })
                : t('Ostatni pomiar: {when}', { when: relativeDays(days) })
              : t('Pierwszy pomiar zajmie minutę')}
          </p>
          <Button onClick={onAdd} className="shrink-0">
            <Plus /> {t('Dodaj pomiar')}
          </Button>
        </div>
      </div>
    </section>
  );
}
