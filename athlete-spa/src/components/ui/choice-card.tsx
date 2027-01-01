import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** The one look of a chosen tile; for elements that cannot be a `ChoiceCard` themselves. */
export const choiceClass = (selected: boolean) =>
  cn('rounded-2xl border-2 transition-colors', selected ? 'border-foreground bg-secondary' : 'border-transparent bg-card active:bg-secondary');

interface ChoiceCardProps extends ComponentProps<'button'> {
  selected: boolean;
}

/**
 * One of a few things to choose from (a level, a bar, a pet). In a
 * `role="radiogroup"` pass `role="radio"`; on its own it is a pressed button.
 */
export function ChoiceCard({ selected, role, className, type = 'button', ...props }: ChoiceCardProps) {
  return (
    <button
      type={type}
      role={role}
      {...(role === 'radio' ? { 'aria-checked': selected } : { 'aria-pressed': selected })}
      className={cn('press-card min-w-0 p-3 text-left disabled:opacity-50', choiceClass(selected), className)}
      {...props}
    />
  );
}
