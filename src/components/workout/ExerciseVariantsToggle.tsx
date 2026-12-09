import { ChevronDown, Loader2, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ExerciseVariantsToggleProps {
  count: number;
  expanded: boolean;
  onToggle: () => void;
  loading?: boolean;
  /** Pobranie wariantów nie powiodło się — przycisk ponawia. */
  error?: boolean;
  /** Ile wariantów pasuje do wyszukiwania — dopisywane, gdy ćwiczenie główne trafiło na listę przez nie. */
  matchingCount?: number;
  size?: 'sm' | 'md';
  className?: string;
}

/** "2 pasują", ale "1 pasuje" i "5 pasuje" (5 wariantów pasuje). */
function matchesLabel(count: number): string {
  const lastTwo = count % 100;
  const last = count % 10;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'pasują' : 'pasuje';
}

/** Przycisk "Pokaż warianty (N)" przy ćwiczeniu głównym w oknie wyboru ćwiczenia. */
export function ExerciseVariantsToggle({
  count,
  expanded,
  onToggle,
  loading,
  error,
  matchingCount,
  size = 'sm',
  className,
}: ExerciseVariantsToggleProps) {
  const active = expanded && !error;
  const isMd = size === 'md';
  const iconClass = isMd ? 'h-3.5 w-3.5' : 'h-3 w-3';

  return (
    <button
      type="button"
      aria-expanded={active}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      // Enter/spacja na przycisku nie może dojść do listy (cmdk wybrałby wtedy podświetlone ćwiczenie).
      onKeyDown={(e) => e.stopPropagation()}
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border font-medium transition-colors',
        isMd ? 'h-9 gap-1.5 bg-card px-3 text-xs active:scale-95' : 'gap-1 px-2 py-0.5 text-[11px]',
        error
          ? 'border-destructive/50 text-destructive'
          : active
            ? 'border-primary bg-primary/10 text-primary'
            : 'border-border text-muted-foreground hover:border-primary/50 hover:text-foreground',
        className
      )}
    >
      {loading ? (
        <>
          <Loader2 className={cn(iconClass, 'animate-spin')} />
          Ładowanie wariantów…
        </>
      ) : error ? (
        <>
          <RotateCcw className={iconClass} />
          Nie udało się — spróbuj ponownie
        </>
      ) : (
        <>
          <span className="whitespace-nowrap">{expanded ? 'Ukryj warianty' : `Pokaż warianty (${count})`}</span>
          {!expanded && matchingCount ? (
            <span className="whitespace-nowrap text-primary">
              · {matchingCount} {matchesLabel(matchingCount)}
            </span>
          ) : null}
          <ChevronDown className={cn(iconClass, 'transition-transform', expanded && 'rotate-180')} />
        </>
      )}
    </button>
  );
}
