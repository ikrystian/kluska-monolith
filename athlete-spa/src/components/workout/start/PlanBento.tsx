import type { CSSProperties } from 'react';
import { TileArrow } from '@/components/ui/pill';
import { PlanCover } from '@/components/workout/PlanImage';
import { trainingDaysCount } from '@/components/workout/PublicPlans';
import { levelLabel } from '@/components/workouts/workout-format';
import { workoutsLabel } from '@/lib/plural';
import { publicPlanWeek } from '@/lib/public-plan';
import type { TrainingPlan } from '@/lib/types';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

type TileSize = 'hero' | 'wide' | 'tall' | 'small';

const TILE: Record<TileSize, { cell: string; pad: string; name: string }> = {
  hero: { cell: 'col-span-2 row-span-2', pad: 'p-5', name: 'line-clamp-3 text-[2.75rem]' },
  wide: { cell: 'col-span-2', pad: 'p-4', name: 'line-clamp-2 text-[2rem]' },
  tall: { cell: 'row-span-2', pad: 'p-3.5', name: 'line-clamp-5 text-[1.75rem]' },
  small: { cell: '', pad: 'p-3.5', name: 'line-clamp-3 text-[1.375rem]' },
};

/** Each group fills whole rows of the two-column grid; the second trio has its tall tile on the right. */
const GROUPS: TileSize[][] = [['hero'], ['tall', 'small', 'small'], ['wide'], ['small', 'tall', 'small']];

/** Tile sizes for `count` plans. A trio cut short becomes one wide or two tall tiles, so there are no holes. */
function bentoSizes(count: number): TileSize[] {
  const sizes: TileSize[] = [];
  for (let i = 0; sizes.length < count; i++) {
    const group = GROUPS[i % GROUPS.length];
    const left = count - sizes.length;
    if (left >= group.length) sizes.push(...group);
    else sizes.push(...(left === 1 ? (['wide'] as const) : (['tall', 'tall'] as const)));
  }
  return sizes;
}

/**
 * Plans as a bento grid of covers in different sizes. A whole tile opens its
 * plan. With `shine` a soft glint runs from tile to tile every few seconds.
 */
export function PlanBento({ plans, onSelect, shine = false }: { plans: TrainingPlan[]; onSelect: (plan: TrainingPlan) => void; shine?: boolean }) {
  const sizes = bentoSizes(plans.length);
  return (
    <ul className="stagger-rise grid auto-rows-[9.5rem] grid-cols-2 gap-2.5">
      {plans.map((plan, index) => {
        const size = sizes[index];
        const tile = TILE[size];
        return (
          <li key={plan.id} className={tile.cell}>
            <button
              type="button"
              onClick={() => onSelect(plan)}
              className={cn(
                'on-photo press-card relative isolate flex h-full w-full flex-col justify-end overflow-hidden rounded-2xl bg-neutral-900 text-left',
                tile.pad,
              )}
            >
              {/* A low tile crops the top and bottom, so it keeps the upper part, where the face is. */}
              <PlanCover imageUrl={plan.imageUrl} planName={plan.name} focus={size === 'wide' ? '50% 22%' : undefined} />
              <TileArrow onPhoto className="absolute right-2.5 top-2.5" />
              {shine && <span aria-hidden className="tile-shine" style={{ '--shine-i': index } as CSSProperties} />}
              <span className="relative block min-w-0">
                {plan.level && <span className="eyebrow block truncate !text-foreground">{levelLabel(plan.level)}</span>}
                <span className={cn('font-poster break-words pt-[0.15em]', tile.name)}>{plan.name}</span>
                {size === 'hero' && plan.description && (
                  <span className="mt-2 line-clamp-2 text-sm leading-snug text-foreground/85">{plan.description}</span>
                )}
                <span className="mt-1.5 block text-xs font-semibold leading-tight text-foreground/85">
                  {t('{workouts} w tygodniu', { workouts: workoutsLabel(trainingDaysCount(publicPlanWeek(plan)?.days)) })}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
