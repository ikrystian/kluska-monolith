import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { RowChevron } from '@/components/ui/pill';
import { cn } from '@/lib/utils';

/** One list look for the whole training screen: rows on a card, divided by a hairline. */
export function RowList({ children }: { children: ReactNode }) {
  return <ul className="stagger-rise divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">{children}</ul>;
}

/** The part of a row that opens the details: picture, name and one line of facts. */
export const RowButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { leading: ReactNode; eyebrow?: string; name: string; meta: ReactNode }
>(({ leading, eyebrow, name, meta, className, ...props }, ref) => (
  <button ref={ref} type="button" className={cn('row-tap flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left', className)} {...props}>
    {leading}
    <span className="min-w-0 flex-1">
      {eyebrow && <span className="eyebrow mb-0.5 block truncate">{eyebrow}</span>}
      <span className="line-clamp-2 text-[15px] font-semibold leading-tight">{name}</span>
      <span className="mt-0.5 block truncate text-xs text-muted-foreground">{meta}</span>
    </span>
    <RowChevron />
  </button>
));
RowButton.displayName = 'RowButton';

/** The part of a row that starts the training straight away. */
export function RowAction({ label, primary, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; primary?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        'press mr-3 grid h-11 w-11 shrink-0 place-items-center rounded-full disabled:opacity-40',
        primary ? 'bg-primary text-primary-foreground' : 'bg-secondary text-primary'
      )}
      {...props}
    >
      {children}
    </button>
  );
}
