import { useEffect, useState } from 'react';
import { INERT_PARTS, type BodyGeometry, type BodyView } from '@/lib/opengym-stats/body-geometry-level';
import { MUSCLES, MUSCLE_NAME, type MuscleSlug } from '@/lib/opengym-stats/muscles';
import { cn } from '@/lib/utils';
import type { MuscleAreaId, AreaReadiness } from '@/lib/muscle-areas';
import { t, tc } from '@/i18n';
import { Skeleton } from '@/components/ui/skeleton';

export function getReadinessColor(ready: number): {
  fill: string;
  twText: string;
  twBg: string;
  twBorder: string;
  dotColor: string;
  statusLabel: string;
} {
  if (ready >= 1) {
    return {
      fill: 'hsl(var(--volt))',
      twText: 'text-volt',
      twBg: 'bg-volt/15',
      twBorder: 'border-volt/40',
      dotColor: 'bg-volt',
      statusLabel: tc('gotowość mięśnia', 'Gotowe'),
    };
  }
  if (ready >= 0.5) {
    return {
      fill: 'hsl(var(--food))',
      twText: 'text-food',
      twBg: 'bg-food/15',
      twBorder: 'border-food/40',
      dotColor: 'bg-food',
      statusLabel: tc('status mięśnia', 'Regeneracja'),
    };
  }
  return {
    fill: 'hsl(var(--primary))',
    twText: 'text-primary',
    twBg: 'bg-primary/15',
    twBorder: 'border-primary/40',
    dotColor: 'bg-primary',
    statusLabel: t('Zmęczone'),
  };
}

interface BodyAnatomySvgProps {
  areas: AreaReadiness[];
  selectedArea: MuscleAreaId | null;
  onSelectArea: (id: MuscleAreaId) => void;
  /** Which anatomy to draw; anything but 'female' draws the male figure. */
  body?: 'male' | 'female';
  className?: string;
}

/** Every muscle of the anatomical geometry, grouped into the six recovery areas. */
const SLUG_AREA: Partial<Record<MuscleSlug, MuscleAreaId>> = {
  chest: 'chest',
  trapezius: 'back',
  lats: 'back',
  'upper-back': 'back',
  'lower-back': 'back',
  'front-delts': 'shoulders',
  'side-delts': 'shoulders',
  'rear-delts': 'shoulders',
  biceps: 'arms',
  triceps: 'arms',
  forearm: 'arms',
  abs: 'core',
  obliques: 'core',
  serratus: 'core',
  gluteal: 'legs',
  quadriceps: 'legs',
  hamstring: 'legs',
  adductors: 'legs',
  'hip-flexors': 'legs',
  calves: 'legs',
  tibialis: 'legs',
};

// The geometry is ~100 kB, so it loads once, on first render, and stays cached.
let GEOMETRY: BodyGeometry | null = null;
let GEOMETRY_PENDING: Promise<BodyGeometry> | null = null;

function useBodyGeometry(): BodyGeometry | null {
  const [geometry, setGeometry] = useState<BodyGeometry | null>(GEOMETRY);
  useEffect(() => {
    if (GEOMETRY) return;
    let alive = true;
    GEOMETRY_PENDING = GEOMETRY_PENDING || import('@/lib/opengym-stats/body-geometry').then(m => (GEOMETRY = m.default));
    GEOMETRY_PENDING.then(g => alive && setGeometry(g)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return geometry;
}

/** How strongly a muscle is painted: tired muscles shout, ready ones sit back. */
const readinessOpacity = (ready: number) => (ready >= 1 ? 0.38 : ready >= 0.5 ? 0.8 : 1);

/**
 * Front and back anatomical figures (MuscleMap geometry, MIT) with every muscle
 * painted by how recovered its area is. Tapping a muscle selects its area; the
 * other areas step back so the selection reads at a glance.
 */
export function BodyAnatomySvg({ areas, selectedArea, onSelectArea, body = 'male', className }: BodyAnatomySvgProps) {
  const geometry = useBodyGeometry();
  const areaMap = new Map(areas.map(a => [a.id, a]));

  if (!geometry) {
    return <Skeleton className={cn('mx-auto aspect-[727/640] w-full max-w-[340px]', className)} />;
  }

  const figure = geometry[body] ?? geometry.male;

  const renderView = (view: BodyView, caption: string, side: 'front' | 'back') => {
    // An area gets one keyboard stop per figure: its first muscle path.
    const focusable = new Set<MuscleAreaId>();
    return (
      <figure className="flex min-w-0 flex-1 flex-col items-center">
        <svg viewBox={view.vb} className="body-anatomy h-full max-h-[300px] w-full select-none" role="group" aria-label={caption}>
          {INERT_PARTS.map(slug =>
            (view.p[slug] || []).map((d, i) => <path key={`${slug}-${i}`} d={d} className="ba-sil" />)
          )}
          {MUSCLES.map(slug => {
            const id = SLUG_AREA[slug];
            if (!id) return null;
            const area = areaMap.get(id);
            const ready = area?.ready ?? 1;
            const selected = selectedArea === id;
            const dimmed = selectedArea !== null && !selected;
            return (view.p[slug] || []).map((d, i) => {
              const stop = !focusable.has(id);
              if (stop) focusable.add(id);
              return (
                <path
                  key={`${slug}-${i}`}
                  d={d}
                  className={cn('ba-m', selected && 'sel')}
                  style={{ fill: getReadinessColor(ready).fill, fillOpacity: dimmed ? 0.12 : selected ? 1 : readinessOpacity(ready) }}
                  onClick={() => onSelectArea(id)}
                  onKeyDown={
                    stop
                      ? e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectArea(id);
                        }
                      }
                      : undefined
                  }
                  role={stop ? 'button' : undefined}
                  tabIndex={stop ? 0 : undefined}
                  aria-pressed={stop ? selected : undefined}
                  aria-hidden={stop ? undefined : 'true'}
                  aria-label={stop ? t('{label} - {percent}% regeneracji', { label: area?.label ?? id, percent: Math.round(ready * 100) }) : undefined}
                >
                  <title>{MUSCLE_NAME[slug]}</title>
                </path>
              );
            });
          })}
        </svg>
        <figcaption className="eyebrow mt-1" data-side={side}>{caption}</figcaption>
      </figure>
    );
  };

  return (
    <div className={cn('mx-auto flex w-full max-w-[360px] items-stretch gap-2', className)}>
      <style>{`
        .body-anatomy .ba-sil { fill: hsl(var(--foreground) / 0.13); }
        .body-anatomy .ba-m {
          stroke: hsl(var(--background));
          stroke-width: 3;
          stroke-linejoin: round;
          cursor: pointer;
          outline: none;
          transition: fill var(--motion-slow) var(--ease-out), fill-opacity var(--motion-slow) var(--ease-out), stroke var(--motion-fast) var(--ease-out);
        }
        .body-anatomy .ba-m:hover,
        .body-anatomy .ba-m:focus-visible { stroke: hsl(var(--foreground) / 0.7); }
        .body-anatomy .ba-m.sel { stroke: hsl(var(--foreground)); stroke-width: 4; }
      `}</style>
      {renderView(figure.front, t('Przód'), 'front')}
      {renderView(figure.back, t('Tył'), 'back')}
    </div>
  );
}

interface MuscleAreaIconProps {
  id: MuscleAreaId;
  ready: number;
  className?: string;
}

/**
 * Focused SVG illustration for an individual muscle group,
 * displaying that specific anatomy with the target muscle highlighted.
 */
export function MuscleAreaIcon({ id, ready, className }: MuscleAreaIconProps) {
  const { fill } = getReadinessColor(ready);

  return (
    <svg
      viewBox="0 0 50 50"
      className={cn('h-10 w-10 shrink-0', className)}
      role="img"
      aria-hidden="true"
    >
      <style>{`
        .icon-base { fill: hsl(var(--secondary)); opacity: 0.55; }
        .icon-active { transition: fill var(--motion-slow) var(--ease-out); }
      `}</style>

      {id === 'chest' && (
        <g transform="translate(0, 1)">
          {/* Head & neck base */}
          <circle cx="25" cy="7" r="4.5" className="icon-base" />
          <rect x="23" y="11" width="4" height="4" className="icon-base" />
          {/* Shoulders base */}
          <path d="M17 15 C13 16 10 18 9 22 L13 25 C14 21 15 19 17 17 Z" className="icon-base" />
          <path d="M33 15 C37 16 40 18 41 22 L37 25 C36 21 35 19 33 17 Z" className="icon-base" />
          {/* Pectorals ACTIVE */}
          <path d="M24 16 L17 16 C15.5 19 15 23 16 26 C17 30 21 31 24 30 Z" fill={fill} className="icon-active" />
          <path d="M26 16 L33 16 C34.5 19 35 23 34 26 C33 30 29 31 26 30 Z" fill={fill} className="icon-active" />
          {/* Abs base */}
          <path d="M21 31 L29 31 L27 42 L23 42 Z" className="icon-base" opacity="0.35" />
        </g>
      )}

      {id === 'back' && (
        <g transform="translate(0, 1)">
          <circle cx="25" cy="7" r="4.5" className="icon-base" />
          {/* Trapezius ACTIVE */}
          <path d="M25 12 L20 15 C18 17 17 19 17 21 C20 23 23 25 25 28 C27 25 30 23 33 21 C33 19 32 17 30 15 Z" fill={fill} className="icon-active" />
          {/* Lats ACTIVE */}
          <path d="M16 21 C15 24 14 29 15 34 C16 37 18 40 21 42 L24 42 L24 28 C21 26 18 23 16 21 Z" fill={fill} className="icon-active" />
          <path d="M34 21 C35 24 36 29 35 34 C34 37 32 40 29 42 L26 42 L26 28 C29 26 32 23 34 21 Z" fill={fill} className="icon-active" />
          {/* Lower back ACTIVE */}
          <path d="M21.5 42.5 L28.5 42.5 C28 45.5 27.5 47 25 47.5 C22.5 47 22 45.5 21.5 42.5 Z" fill={fill} className="icon-active" />
        </g>
      )}

      {id === 'shoulders' && (
        <g transform="translate(0, 1)">
          <circle cx="25" cy="7" r="4.5" className="icon-base" />
          <rect x="23" y="11" width="4" height="4" className="icon-base" />
          {/* Torso base */}
          <path d="M19 16 L31 16 L29 36 L21 36 Z" className="icon-base" opacity="0.4" />
          {/* Shoulders ACTIVE */}
          <path d="M18 15 C14 16 10 19 9 24 C9 27 11 29 13 30 C15 29 16 26 17 22 C17 19 18 17 18 15 Z" fill={fill} className="icon-active" />
          <path d="M32 15 C36 16 40 19 41 24 C41 27 39 29 37 30 C35 29 34 26 33 22 C33 19 32 17 32 15 Z" fill={fill} className="icon-active" />
          {/* Biceps base */}
          <path d="M11 31 L14 31 L13 40 L11 40 Z" className="icon-base" opacity="0.3" />
          <path d="M36 31 L39 31 L39 40 L37 40 Z" className="icon-base" opacity="0.3" />
        </g>
      )}

      {id === 'arms' && (
        <g transform="translate(0, 1)">
          <circle cx="25" cy="7" r="4.5" className="icon-base" opacity="0.4" />
          <path d="M19 15 L31 15 L29 36 L21 36 Z" className="icon-base" opacity="0.3" />
          {/* Biceps ACTIVE */}
          <path d="M13 18 C11 20 10 24 11 28 C12 31 14 32 16 31 C16 27 16 23 15 19 Z" fill={fill} className="icon-active" />
          <path d="M37 18 C39 20 40 24 39 28 C38 31 36 32 34 31 C34 27 34 23 35 19 Z" fill={fill} className="icon-active" />
          {/* Forearms ACTIVE */}
          <path d="M11 29 C9 32 8 36 8 40 C8 42 10 44 12 44 C13 43 14 39 14 35 L14 30 Z" fill={fill} className="icon-active" />
          <path d="M39 29 C41 32 42 36 42 40 C42 42 40 44 38 44 C37 43 36 39 36 35 L36 30 Z" fill={fill} className="icon-active" />
        </g>
      )}

      {id === 'core' && (
        <g transform="translate(0, 1)">
          <path d="M17 14 L33 14 L31 20 L19 20 Z" className="icon-base" opacity="0.3" />
          {/* Abs ACTIVE */}
          <path d="M24 21 L19 21 C18 23 18 25 19 27 L24 27 Z" fill={fill} className="icon-active" />
          <path d="M26 21 L31 21 C32 23 32 25 31 27 L26 27 Z" fill={fill} className="icon-active" />
          <path d="M24 28 L19 28 C19 30 19 32 20 34 L24 34 Z" fill={fill} className="icon-active" />
          <path d="M26 28 L31 28 C31 30 31 32 30 34 L26 34 Z" fill={fill} className="icon-active" />
          <path d="M24 35 L20 35 C20 37 21 39 24 40.5 Z" fill={fill} className="icon-active" />
          <path d="M26 35 L30 35 C30 37 29 39 26 40.5 Z" fill={fill} className="icon-active" />
          {/* Obliques ACTIVE */}
          <path d="M18 22 C16 24 15 27 16 31 C17 34 18 37 20 39 L20 35 C19 31 18 26 18 22 Z" fill={fill} className="icon-active" />
          <path d="M32 22 C34 24 35 27 34 31 C33 34 32 37 30 39 L30 35 C31 31 32 26 32 22 Z" fill={fill} className="icon-active" />
        </g>
      )}

      {id === 'legs' && (
        <g transform="translate(0, 1)">
          <path d="M20 12 L30 12 L28 16 L22 16 Z" className="icon-base" opacity="0.35" />
          {/* Thighs ACTIVE */}
          <path d="M24 16 L17 15 C15 17 14 23 15 29 C15 33 16 36 17 37 L22 37 C23 34 24 25 24 16 Z" fill={fill} className="icon-active" />
          <path d="M26 16 L33 15 C35 17 36 23 35 29 C35 33 34 36 33 37 L28 37 C27 34 26 25 26 16 Z" fill={fill} className="icon-active" />
          {/* Knee joints */}
          <circle cx="19.5" cy="38.5" r="1.5" className="icon-base" />
          <circle cx="30.5" cy="38.5" r="1.5" className="icon-base" />
          {/* Calves ACTIVE */}
          <path d="M17 40 C15 42 15 45 16 48 C16 49 18 50 19 50 C20 50 21 48 21 45 L21 40 Z" fill={fill} className="icon-active" />
          <path d="M33 40 C35 42 35 45 34 48 C34 49 32 50 31 50 C30 50 29 48 29 45 L29 40 Z" fill={fill} className="icon-active" />
        </g>
      )}
    </svg>
  );
}
