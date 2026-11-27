import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ExerciseVariantsToggleProps {
  count: number;
  expanded: boolean;
  onToggle: () => void;
  /** Ile wariantów pasuje do wyszukiwania — dopisywane, gdy ćwiczenie główne trafiło na listę przez nie. */
  matchingCount?: number;
  className?: string;
}

/** "2 pasują", ale "1 pasuje" i "5 pasuje" (5 wariantów pasuje). */
function matchesLabel(count: number): string {
  const lastTwo = count % 100;
  const last = count % 10;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'pasują' : 'pasuje';
}

/** Przycisk "Pokaż warianty (N)" przy ćwiczeniu głównym w oknie wyboru ćwiczenia. */
export function ExerciseVariantsToggle({ count, expanded, onToggle, matchingCount, className }: ExerciseVariantsToggleProps) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      // Enter/spacja na przycisku nie może dojść do listy (cmdk wybrałby wtedy podświetlone ćwiczenie).
      onKeyDown={(e) => e.stopPropagation()}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
        expanded
          ? 'border-primary bg-primary/10 text-primary'
          : 'border-border text-muted-foreground hover:border-primary/50 hover:text-foreground',
        className
      )}
    >
      {expanded ? 'Ukryj warianty' : `Pokaż warianty (${count})`}
      {!expanded && matchingCount ? (
        <span className="text-primary">
          · {matchingCount} {matchesLabel(matchingCount)}
        </span>
      ) : null}
      <ChevronDown className={cn('h-3 w-3 transition-transform', expanded && 'rotate-180')} />
    </button>
  );
}
