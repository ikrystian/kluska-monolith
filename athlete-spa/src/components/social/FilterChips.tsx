import { cn } from '@/lib/utils';

export interface FilterChip<T extends string> {
  id: T;
  label: string;
  count?: number;
}

/** Scrollable row of filters above a social list; the active one is filled. */
export function FilterChips<T extends string>({
  chips,
  value,
  onChange,
  label,
}: {
  chips: FilterChip<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="group" aria-label={label}>
      {chips.map(chip => {
        const active = chip.id === value;
        return (
          <button
            key={chip.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(chip.id)}
            className={cn(
              'press flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold',
              active ? 'bg-foreground text-background [background-image:var(--surface-shade)]' : 'bg-card text-muted-foreground'
            )}
          >
            {chip.label}
            {chip.count !== undefined && <span className="text-[11px] tabular-nums opacity-70">{chip.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
