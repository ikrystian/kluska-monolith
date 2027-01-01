import type { ReactNode } from 'react';
import { SectionHeader } from '@/components/ui/section';

/** Titled block of the social screen, with the number of its entries next to the heading. */
export function SocialSection({
  title,
  count,
  accent,
  tour,
  children,
}: {
  title: string;
  count?: number;
  accent?: boolean;
  /** `data-tour` name for the first-run tour (see `lib/tours/tours.ts`). */
  tour?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} data-tour={tour}>
      <SectionHeader title={title} count={count} accent={accent} />
      {children}
    </section>
  );
}
