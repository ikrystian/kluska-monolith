import { useEffect, useState } from 'react';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { haptic } from '@/lib/haptics';
import { PUSHUP_LEVELS, getLevelPlan } from '@/lib/pushups/plan';
import { formatSets, levelLabel, levelRange, pushupsCount } from './pushups-format';
import { t } from '@/i18n';

/**
 * Every level of the plan with its six days — to look ahead, or to start from
 * a level by hand instead of taking the test.
 */
export function PushupsLevelSheet({
  open,
  onOpenChange,
  currentLevel,
  started,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentLevel: number;
  started: boolean;
  onPick: (level: number) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState<number | null>(currentLevel);
  const [saving, setSaving] = useState<number | null>(null);

  useEffect(() => {
    if (open) setExpanded(currentLevel);
  }, [open, currentLevel]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5"
      >
        <SheetHeader className="text-left">
          <SheetTitle>{t('Poziomy planu')}</SheetTitle>
          <SheetDescription>
            {t('Poziom wynika z testu: ile pompek robisz w jednej serii. Możesz też wybrać go sam.')}
          </SheetDescription>
        </SheetHeader>

        <ul className="mt-4 space-y-2">
          {PUSHUP_LEVELS.map(level => {
            const isOpen = expanded === level.level;
            const isCurrent = started && level.level === currentLevel;
            const days = isOpen ? getLevelPlan(level.level) : [];
            return (
              <li key={level.level} className={cn('overflow-hidden rounded-2xl bg-card', isCurrent && 'ring-2 ring-primary')}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setExpanded(isOpen ? null : level.level)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left"
                >
                  <span
                    className={cn(
                      'grid h-10 w-10 shrink-0 place-items-center rounded-full font-display text-lg font-bold',
                      isCurrent ? 'bg-primary text-primary-foreground' : 'bg-secondary'
                    )}
                  >
                    {level.level}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{levelLabel(level.level)}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t('Wynik testu: {range}', { range: levelRange(level.level) })} · {t('przerwa {seconds} s', { seconds: level.restSeconds })}
                    </span>
                  </span>
                  {isCurrent && <span className="text-xs font-semibold text-primary">{t('Teraz')}</span>}
                  <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-180')} />
                </button>
                {isOpen && (
                  <div className="border-t border-border/60 px-4 pb-4 pt-2">
                    <ol className="divide-y divide-border/40">
                      {days.map(day => (
                        <li key={day.day} className="flex items-center justify-between gap-3 py-2 text-sm">
                          <span className="font-semibold text-muted-foreground">{t('Dzień {day}', { day: day.day })}</span>
                          <span className="font-semibold tabular-nums">{formatSets(day.sets, true)}</span>
                          <span className="w-20 text-right text-xs tabular-nums text-muted-foreground">{pushupsCount(day.total)}</span>
                        </li>
                      ))}
                    </ol>
                    {!isCurrent && (
                      <Button
                        variant="secondary"
                        className="mt-3 w-full"
                        disabled={saving !== null}
                        onClick={async () => {
                          haptic('tap');
                          setSaving(level.level);
                          try {
                            await onPick(level.level);
                            onOpenChange(false);
                          } finally {
                            setSaving(null);
                          }
                        }}
                      >
                        {saving === level.level ? <Loader2 className="animate-spin" /> : <Check />}
                        {t('Trenuj od tego poziomu')}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
