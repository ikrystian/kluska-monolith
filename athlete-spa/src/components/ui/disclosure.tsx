import { useState, type ReactNode } from 'react';
import { ChevronDown } from '@/components/icons';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

/** One optional part that stays folded until asked for. Several of them in a row are an `Accordion`. */
export function Disclosure({ label, open, onOpenChange, children, className, contentClassName }: {
  label: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  const [inner, setInner] = useState(false);
  const isOpen = open ?? inner;
  return (
    <Collapsible open={isOpen} onOpenChange={onOpenChange ?? setInner} className={className}>
      <CollapsibleTrigger className="press flex min-h-11 w-full items-center gap-2 text-left text-sm font-semibold [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0">
        {label}
        <ChevronDown aria-hidden className={cn('ml-auto text-muted-foreground transition-transform duration-200', isOpen && 'rotate-180')} />
      </CollapsibleTrigger>
      <CollapsibleContent className={cn('pt-2', contentClassName)}>{children}</CollapsibleContent>
    </Collapsible>
  );
}
