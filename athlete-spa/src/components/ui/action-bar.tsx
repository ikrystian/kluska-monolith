import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** Buttons docked at the bottom of a screen: the full width of the column, over the tab bar when it is shown. */
export function ActionBar({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'sticky bottom-0 z-20 -mx-4 flex gap-2.5 border-t border-border bg-background/95 px-4 py-3 transition-transform duration-300 ease-out group-data-[chrome=hidden]/chrome:translate-y-[var(--tabbar-h)]',
        className
      )}
      {...props}
    />
  );
}
