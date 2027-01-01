import type { ReactNode } from 'react';
import { Info, Lightbulb, TriangleAlert, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const KINDS: Record<'info' | 'tip' | 'warning', { icon: LucideIcon; box: string; mark: string }> = {
  info: { icon: Info, box: 'bg-secondary', mark: 'text-muted-foreground' },
  tip: { icon: Lightbulb, box: 'bg-secondary', mark: 'text-muted-foreground' },
  warning: { icon: TriangleAlert, box: 'bg-warning/10', mark: 'text-warning' },
};

/** A remark next to the content: a coach's tip, something missing, something that will not add up. */
export function Note({ kind = 'info', title, action, children, className }: { kind?: keyof typeof KINDS; title?: ReactNode; action?: ReactNode; children?: ReactNode; className?: string }) {
  const { icon: Icon, box, mark } = KINDS[kind];
  return (
    <div className={cn('flex items-start gap-3 rounded-xl p-3 text-sm leading-snug', box, className)}>
      <Icon aria-hidden className={cn('mt-0.5 h-4 w-4 shrink-0', mark)} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn('break-words', title && 'mt-0.5 text-[13px] text-muted-foreground')}>{children}</div>}
      </div>
      {action}
    </div>
  );
}
