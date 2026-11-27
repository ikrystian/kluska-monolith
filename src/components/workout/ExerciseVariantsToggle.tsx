import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ExerciseVariantsToggleProps {
  count: number;
  expanded: boolean;
  onToggle: () => void;
  className?: string;
}

/** Przycisk "Pokaż warianty (N)" przy ćwiczeniu głównym w oknie wyboru ćwiczenia. */
export function ExerciseVariantsToggle({ count, expanded, onToggle, className }: ExerciseVariantsToggleProps) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
        expanded
          ? 'border-primary bg-primary/10 text-primary'
          : 'border-border text-muted-foreground hover:border-primary/50 hover:text-foreground',
        className
      )}
    >
      {expanded ? 'Ukryj warianty' : `Pokaż warianty (${count})`}
      <ChevronDown className={cn('h-3 w-3 transition-transform', expanded && 'rotate-180')} />
    </button>
  );
}
