import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Titled block of the social screen: condensed heading, count next to it, optional note or action on the right. */
export function SocialSection({
  title,
  count,
  aside,
  accent,
  children,
}: {
  title: string;
  count?: number;
  aside?: ReactNode;
  accent?: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <div className="mb-3 flex items-baseline gap-2">
        <h2 className={cn('font-display text-[1.375rem] font-extrabold uppercase leading-none tracking-normal [word-spacing:0.1em]', accent && 'text-primary')}>
          {title}
        </h2>
        {count !== undefined && count > 0 && <span className="num text-[0.9375rem] text-muted-foreground">{count}</span>}
        {aside && <div className="ml-auto min-w-0">{aside}</div>}
      </div>
      {children}
    </section>
  );
}
