import type { ReactNode } from 'react';
import { SectionHeader } from '@/components/ui/section';

/** Titled block of the social screen, with the number of its entries next to the heading. */
export function SocialSection({ title, count, accent, children }: { title: string; count?: number; accent?: boolean; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <SectionHeader title={title} count={count} accent={accent} />
      {children}
    </section>
  );
}
