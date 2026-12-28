import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

// Kept apart from chart.tsx, which brings in all of recharts.

export const chartTooltipClass = 'rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl';

/** The tooltip box for charts that lay out their own content. */
export function ChartTooltipBox({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn(chartTooltipClass, className)} {...props} />;
}
