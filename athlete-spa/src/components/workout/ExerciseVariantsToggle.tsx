import { ChevronDown, LoaderCircle, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { t, plural } from '@/i18n';

interface ExerciseVariantsToggleProps {
  count: number;
  expanded: boolean;
  onToggle: () => void;
  loading?: boolean;
  /** Pobranie wariantów nie powiodło się — przycisk ponawia. */
  error?: boolean;
  /** Ile wariantów pasuje do wyszukiwania i filtrów (pokazywane, gdy są aktywne). */
  matchingCount?: number;
  className?: string;
}

/** Przycisk "Pokaż warianty (N)" pod ćwiczeniem głównym w oknie wyboru ćwiczenia. */
export function ExerciseVariantsToggle({ count, expanded, onToggle, loading, error, matchingCount, className }: ExerciseVariantsToggleProps) {
  const active = expanded && !error;
  return (
    <button
      type="button"
      aria-expanded={active}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors active:scale-95',
        error
          ? 'border-destructive/50 text-destructive'
          : active
            ? 'border-primary bg-primary/10 text-primary'
            : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground',
        className
      )}
    >
      {loading ? (
        <>
          <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
          {t('Ładowanie wariantów…')}
        </>
      ) : error ? (
        <>
          <RotateCcw className="h-3.5 w-3.5" />
          {t('Nie udało się — spróbuj ponownie')}
        </>
      ) : (
        <>
          <span className="whitespace-nowrap">{expanded ? t('Ukryj warianty') : t('Pokaż warianty ({count})', { count })}</span>
          {!expanded && matchingCount ? (
            <span className="whitespace-nowrap text-primary">
              · {plural(matchingCount, 'pasuje', 'pasują', 'pasuje')}
            </span>
          ) : null}
          <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', expanded && 'rotate-180')} />
        </>
      )}
    </button>
  );
}
