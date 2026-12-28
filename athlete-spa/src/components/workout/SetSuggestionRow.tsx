import { Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatNumber, t } from '@/i18n';
import type { SetSuggestion, SuggestionReason } from '@/lib/weight-suggestion';

const REASONS: Record<SuggestionReason, string> = {
  easy: t('Ostatnio był zapas'),
  steady: t('Jedno powtórzenie więcej niż ostatnio'),
  max: t('Ostatnio było na maksa, powtórz wynik'),
  break: t('Po przerwie zacznij lżej'),
};

/** Today's suggested result for a set, with the reason and a button that fills it in. */
export function SetSuggestionRow({
  suggestion,
  onApply,
  className,
}: {
  suggestion: SetSuggestion;
  onApply: () => void;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center justify-between gap-2 rounded-2xl border border-primary/25 bg-primary/10 px-3 py-2 text-xs', className)}>
      <div className="flex min-w-0 items-center gap-2">
        <Target className="h-4 w-4 shrink-0 text-primary" />
        <div className="min-w-0">
          <p>
            <span className="text-muted-foreground">{t('Propozycja:')} </span>
            <span className="font-semibold tabular-nums text-foreground">
              {suggestion.weight === undefined
                ? t('{count} powt.', { count: suggestion.reps })
                : t('{weight} kg × {count} powt.', { weight: formatNumber(suggestion.weight, { maximumFractionDigits: 2 }), count: suggestion.reps })}
            </span>
          </p>
          <p className="text-[11px] text-muted-foreground">{REASONS[suggestion.reason]}</p>
        </div>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onApply}
        aria-label={t('Wpisz proponowany wynik')}
        className="h-7 shrink-0 px-2.5 text-xs font-bold text-primary hover:bg-primary/10"
      >
        {t('Użyj')}
      </Button>
    </div>
  );
}
