import { useEffect, useState } from 'react';
import { Check, ChevronDown } from '@/components/icons';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { haptic } from '@/lib/haptics';
import { DAYS_PER_LEVEL, PUSHUP_LEVELS, getLevelPlan } from '@/lib/pushups/plan';
import { formatSets, levelLabel, levelRange, pushupsCount } from './pushups-format';
import { t } from '@/i18n';
import { Badge } from '@/components/ui/badge';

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
      <SheetContent>
        <SheetHeader>
          <p className="eyebrow">{t('{count} poziomów po {days} dni', { count: PUSHUP_LEVELS.length, days: DAYS_PER_LEVEL })}</p>
          <SheetTitle>{t('Poziomy planu')}</SheetTitle>
          <SheetDescription>
            {t('Poziom wynika z testu: ile pompek robisz w jednej serii. Możesz też wybrać go sam.')}
          </SheetDescription>
        </SheetHeader>

        <ul className="mt-4 divide-y divide-border border-y border-border">
          {PUSHUP_LEVELS.map(level => {
            const isOpen = expanded === level.level;
            const isCurrent = started && level.level === currentLevel;
            const days = isOpen ? getLevelPlan(level.level) : [];
            return (
              <li key={level.level} className="relative">
                {isCurrent && <span aria-hidden className="absolute inset-y-0 -left-5 w-[3px] bg-primary" />}
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setExpanded(isOpen ? null : level.level)}
                  className="row-tap flex w-full items-center gap-4 py-3 text-left"
                >
                  <span className={cn('num w-10 shrink-0 text-center text-[2rem]', isCurrent ? 'text-primary' : !isOpen && 'text-muted-foreground')}>
                    {level.level}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{levelLabel(level.level)}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t('Wynik testu: {range}', { range: levelRange(level.level) })} · {t('przerwa {seconds} s', { seconds: level.restSeconds })}
                    </span>
                  </span>
                  {isCurrent && <Badge>{t('Teraz')}</Badge>}
                  <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-180')} />
                </button>
                {isOpen && (
                  <div className="pb-4 pl-14">
                    <ol className="divide-y divide-border border-t border-border">
                      {days.map(day => (
                        <li key={day.day} className="flex items-center justify-between gap-3 py-2 text-sm">
                          <span className="font-label w-14 shrink-0 text-[11px] font-semibold text-muted-foreground">{t('Dzień {day}', { day: day.day })}</span>
                          <span className="num flex-1 text-[1.125rem] tracking-wide">{formatSets(day.sets, true)}</span>
                          <span className="w-20 text-right text-xs tabular-nums text-muted-foreground">{pushupsCount(day.total)}</span>
                        </li>
                      ))}
                    </ol>
                    {!isCurrent && (
                      <Button loading={saving === level.level}
                        variant="outline"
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
                        {!(saving === level.level) && <Check />}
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
