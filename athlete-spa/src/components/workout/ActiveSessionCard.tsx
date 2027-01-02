import type { ComponentProps } from 'react';
import { Link } from 'react-router-dom';
import type { AppIcon } from '@/components/icons';
import { TileArrow } from '@/components/ui/pill';
import { cn } from '@/lib/utils';

/** The way back to something still running (strength training, intervals): the same card wherever it waits. */
export function ActiveSessionCard({ icon: Icon, label, title, className, ...props }: Omit<ComponentProps<typeof Link>, 'title'> & { icon: AppIcon; label: string; title: string }) {
  return (
    <Link className={cn('press-card flex items-center gap-3 rounded-2xl bg-primary p-4 text-primary-foreground', className)} {...props}>
      <Icon aria-hidden className="h-6 w-6 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="eyebrow block !text-current">{label}</span>
        <span className="mt-0.5 block truncate font-display text-2xl font-bold uppercase leading-tight">{title}</span>
      </span>
      <TileArrow className="opacity-100" />
    </Link>
  );
}
