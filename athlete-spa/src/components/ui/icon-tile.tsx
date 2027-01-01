import type { ComponentType } from 'react';
import { cn } from '@/lib/utils';

/** Icon on a tile tinted with its colour: a destination, a category, a kind of entry. */
export function IconTile({ icon: Icon, color, size = 'sm', className }: { icon: ComponentType<{ className?: string }>; color: string; size?: 'sm' | 'md'; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('grid shrink-0 place-items-center rounded-lg', size === 'sm' ? 'h-8 w-8' : 'h-10 w-10', className)}
      style={{ color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}
    >
      <Icon className={size === 'sm' ? 'h-[18px] w-[18px]' : 'h-5 w-5'} />
    </span>
  );
}
