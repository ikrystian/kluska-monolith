import { Progress } from '@/components/ui/progress';
import { MACROS, formatGrams, type DiaryGoal, type DiaryTotals } from '@/lib/nutrition';
import { cn } from '@/lib/utils';

/** Name of a macro with its colour mark, the same on every screen that counts food. */
export function MacroLabel({ macro }: { macro: (typeof MACROS)[number] }) {
    return (
        <p className="eyebrow flex items-center gap-1.5">
            <span aria-hidden className="h-2 w-[3px] shrink-0" style={{ background: macro.color }} />
            <span className="truncate">{macro.label}</span>
        </p>
    );
}

/** Protein, carbs and fat side by side: grams eaten, the target and how much of it is covered. */
export function MacroStats({ totals, goal, className }: { totals: DiaryTotals; goal?: DiaryGoal | null; className?: string }) {
    return (
        <div className={cn('grid grid-cols-3 divide-x divide-border border-y border-border', className)}>
            {MACROS.map((macro) => {
                const value = totals[macro.key];
                const target = goal?.[macro.goalKey] ?? 0;
                return (
                    <div key={macro.key} className="min-w-0 px-3 py-3 first:pl-0 last:pr-0">
                        <MacroLabel macro={macro} />
                        <p className="mt-1 truncate text-[12px] tabular-nums text-muted-foreground">
                            <span className="num text-[1.75rem] text-foreground">{formatGrams(Math.round(value))}</span>
                            {target > 0 ? `/${formatGrams(Math.round(target))} g` : ' g'}
                        </p>
                        {/* Without a target the bar is only a hint of colour, not progress. */}
                        <Progress
                            aria-hidden
                            size="sm"
                            className="mt-1.5"
                            indicatorClassName={target > 0 ? undefined : 'opacity-45'}
                            color={macro.color}
                            value={target > 0 ? Math.min(100, (value / target) * 100) : value > 0 ? 100 : 0}
                        />
                    </div>
                );
            })}
        </div>
    );
}
