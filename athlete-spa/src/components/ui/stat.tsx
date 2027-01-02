import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { TrendingDown, TrendingUp, type AppIcon } from '@/components/icons';
import { RowChevron } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';

const VALUE_SIZE = { sm: 'text-[1.625rem]', md: 'text-[2rem]', lg: 'text-[4.5rem]' };
const SKELETON_SIZE = { sm: 'h-[1.625rem] w-14', md: 'h-8 w-20', lg: 'h-[4.5rem] w-24' };

export interface StatProps {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  /** Small line under the number: trend, range, date. */
  hint?: ReactNode;
  icon?: AppIcon;
  /** Colour of the icon: the discipline or the meaning of the number. */
  color?: string;
  /** Colour of the number itself, for the one that leads or marks a result. */
  valueColor?: string;
  isLoading?: boolean;
  /** `sm` for three or four in a row, `md` for two, `lg` for the leading number of a screen. */
  size?: keyof typeof VALUE_SIZE;
  /** The number stands in a link or a button, so its label ends with a chevron. */
  tappable?: boolean;
  className?: string;
}

/**
 * A tile takes two rows of the grid it stands in: label, then number. Neighbours
 * share those rows, so the numbers stay level when one label needs a second line.
 */
const TWO_ROWS = 'row-span-2 grid min-w-0 grid-cols-1 grid-rows-subgrid gap-y-0';

/** Label over a big number, straight on the background or inside a shared card. */
export function Stat({ label, value, unit, hint, icon: Icon, color, valueColor, isLoading, size = 'md', tappable, className }: StatProps) {
  return (
    <div className={cn(size === 'lg' ? 'flex min-w-0 flex-col' : TWO_ROWS, className)}>
      <p className={cn('eyebrow stat-label flex min-w-0 items-start', size === 'sm' ? 'stat-label-sm gap-1' : 'gap-1.5')}>
        {Icon && (
          <span aria-hidden className="shrink-0" style={{ color }}>
            <Icon className={size === 'sm' ? 'm-px h-3 w-3' : 'h-3.5 w-3.5'} />
          </span>
        )}
        <span className="line-clamp-2 min-w-0 break-words">{label}</span>
        {tappable && <RowChevron className={cn('ml-auto', size === 'sm' ? 'm-px h-3 w-3' : 'h-3.5 w-3.5')} />}
      </p>
      {/* The leading number stands at the foot of its taller tile. */}
      <div className={cn('min-w-0 pt-2', size === 'lg' && 'mt-auto')}>
        {isLoading ? (
          <Skeleton className={SKELETON_SIZE[size]} />
        ) : (
          <p className={cn('num break-words', VALUE_SIZE[size])} style={{ color: valueColor }}>
            {value}
            {unit && <span className="ml-1 inline-block font-body text-sm font-semibold normal-case text-muted-foreground">{unit}</span>}
          </p>
        )}
        {hint && !isLoading && <div className="mt-1.5 text-xs leading-snug text-muted-foreground">{hint}</div>}
      </div>
    </div>
  );
}

interface StatTileProps extends StatProps {
  to?: string;
  onClick?: () => void;
}

/** `Stat` on its own card; tappable when it leads somewhere. */
export function StatTile({ to, onClick, className, ...stat }: StatTileProps) {
  const classes = cn(stat.size === 'lg' ? 'flex min-w-0 flex-col' : TWO_ROWS, 'rounded-2xl bg-card p-4 text-left', (to || onClick) && 'press-card', className);
  const body = <Stat tappable={Boolean(to || onClick)} className={stat.size === 'lg' ? 'flex-1' : undefined} {...stat} />;
  if (to) {
    return (
      <Link to={to} onClick={onClick} className={classes}>
        {body}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={classes}>
        {body}
      </button>
    );
  }
  return <div className={classes}>{body}</div>;
}

interface StatRowProps {
  /** With `to` the number opens the screen it comes from. */
  items: (StatProps & { to?: string })[];
  className?: string;
}

/** Two to four numbers side by side between hairlines, without cards. */
export function StatRow({ items, className }: StatRowProps) {
  return (
    <div
      className={cn('grid divide-x divide-border border-y border-border', className)}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map(({ to, className: itemClassName, ...item }, index) => {
        const cell = cn('px-2.5 py-3 first:pl-0 last:pr-0', itemClassName);
        return to ? (
          <Link key={index} to={to} onClick={() => haptic('tap')} className={cn(TWO_ROWS, 'row-tap', cell)}>
            <Stat size="sm" tappable {...item} />
          </Link>
        ) : (
          <Stat key={index} size="sm" {...item} className={cell} />
        );
      })}
    </div>
  );
}

/** Change against the previous period; a rise is a result, a drop stays neutral. */
export function Trend({ value, children }: { value: number; children: ReactNode }) {
  if (value === 0) return null;
  const Icon = value > 0 ? TrendingUp : TrendingDown;
  return (
    <span className={cn('inline-flex items-center gap-0.5 font-semibold tabular-nums', value > 0 ? 'text-volt' : 'text-muted-foreground')}>
      <Icon className="h-3 w-3" aria-hidden />
      {value > 0 ? '+' : '−'}
      {children}
    </span>
  );
}
