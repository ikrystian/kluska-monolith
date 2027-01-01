import { useEffect, useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import {
  INERT_PARTS,
  regionLevel,
  type BodyGeometry,
  type BodyView,
} from '@/lib/opengym-stats/body-geometry-level';
import {
  MUSCLES,
  MUSCLE_NAME,
  levelsOf,
  type LevelThreshold,
  type MuscleSlug,
} from '@/lib/opengym-stats/muscles';
import { Skeleton } from '@/components/ui/skeleton';

let CACHE: BodyGeometry | null = null;
let PENDING: Promise<BodyGeometry> | null = null;

function useBodyPaths(): BodyGeometry | null {
  const [paths, setPaths] = useState<BodyGeometry | null>(CACHE);
  useEffect(() => {
    if (CACHE) return;
    let alive = true;
    PENDING = PENDING || import('@/lib/opengym-stats/body-geometry').then((m) => (CACHE = m.default));
    PENDING.then((p) => {
      if (alive) setPaths(p);
    }).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return paths;
}

function View({
  view,
  levels,
  onMuscle,
  selected,
  silent,
  label,
  hide,
}: {
  view: BodyView;
  levels: Record<string, number>;
  onMuscle?: (slug: MuscleSlug) => void;
  selected: MuscleSlug | null;
  silent?: (slug: MuscleSlug) => boolean;
  label?: string;
  hide?: boolean;
}) {
  const heard = (slug: MuscleSlug, i: number) => !!onMuscle && i === 0 && !silent?.(slug);
  const activate = (event: KeyboardEvent<SVGPathElement>, slug: MuscleSlug) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (event.key === ' ') event.preventDefault();
    onMuscle?.(slug);
  };

  return (
    <svg
      className="og-bm-v"
      viewBox={view.vb}
      role={onMuscle ? 'group' : 'img'}
      aria-label={label}
      aria-hidden={hide ? 'true' : undefined}
    >
      {INERT_PARTS.map((slug) =>
        (view.p[slug] || []).map((d, i) => <path key={`${slug}-${i}`} className="og-bm-sil" d={d} />)
      )}
      {MUSCLES.map((slug) =>
        (view.p[slug] || []).map((d, i) => (
          <path
            key={`${slug}-${i}`}
            className={cn(
              'og-bm-m',
              `l${regionLevel(levels, slug, view)}`,
              selected === slug && 'sel'
            )}
            d={d}
            onClick={onMuscle ? () => onMuscle(slug) : undefined}
            onKeyDown={heard(slug, i) ? (e) => activate(e, slug) : undefined}
            role={heard(slug, i) ? 'button' : undefined}
            tabIndex={heard(slug, i) ? 0 : undefined}
            aria-label={heard(slug, i) ? MUSCLE_NAME[slug] : undefined}
            aria-pressed={heard(slug, i) ? selected === slug : undefined}
            aria-hidden={heard(slug, i) ? undefined : 'true'}
          >
            <title>{MUSCLE_NAME[slug]}</title>
          </path>
        ))
      )}
    </svg>
  );
}

export function OpenGymBodyMap({
  load = {},
  thresholds,
  body = 'male',
  onMuscle,
  selected = null,
  className = '',
}: {
  load?: Record<string, number>;
  thresholds?: LevelThreshold[];
  body?: 'male' | 'female';
  onMuscle?: (slug: MuscleSlug) => void;
  selected?: MuscleSlug | null;
  className?: string;
}) {
  const paths = useBodyPaths();
  const levels = levelsOf(load, thresholds);
  const g = paths && (paths[body] || paths.male);

  return (
    <div className={cn('og-bodymap', onMuscle && 'tappable', className)}>
      {g ? (
        <>
          <View
            view={g.front}
            levels={levels}
            onMuscle={onMuscle}
            selected={selected}
            label={t('Sylwetka — przód')}
          />
          <View
            view={g.back}
            levels={levels}
            onMuscle={onMuscle}
            selected={selected}
            silent={(slug) => !!g.front.p[slug]?.length}
            hide={!onMuscle}
          />
        </>
      ) : (
        <Skeleton className="og-bm-ph rounded-xl" />
      )}
    </div>
  );
}

export function BodyMapLegend() {
  return (
    <div className="og-hm-legend" aria-label={`${t('Mniej')} ${t('Więcej')}`}>
      <span>{t('Mniej')}</span>
      <div className="og-hm-c l0" />
      <div className="og-hm-c l1" />
      <div className="og-hm-c l2" />
      <div className="og-hm-c l3" />
      <div className="og-hm-c l4" />
      <span>{t('Więcej')}</span>
    </div>
  );
}

export function FatigueLegend() {
  return (
    <div className="og-hm-legend og-hm-fatigue" aria-label={t('Zmęczenie')}>
      <span>{t('Zmęczone')}</span>
      <div className="og-hm-c l4" />
      <span>{t('Regeneruje się')}</span>
      <div className="og-hm-c l2" />
      <span>{t('Gotowe')}</span>
      <div className="og-hm-c l0" />
    </div>
  );
}

export function StrengthLegend() {
  return (
    <div className="og-hm-legend og-hm-strength" aria-label={t('Siła')}>
      <span>
        1 <span className="opacity-70">{t('pełna')}</span>
      </span>
      <div className="og-hm-c l4" />
      <div className="og-hm-c l3" />
      <div className="og-hm-c l2" />
      <div className="og-hm-c l1" />
      <div className="og-hm-c l0" />
      <span>
        0.5 <span className="opacity-70">{t('minimum')}</span>
      </span>
    </div>
  );
}
