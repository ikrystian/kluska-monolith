import { Check } from '@/components/icons';
import { cn } from '@/lib/utils';

const SIZES = { sm: 'h-5 w-5', md: 'h-6 w-6', lg: 'h-8 w-8' };

/** The tick of something done: always the result colour, whatever the thing was. */
export function DoneMark({ done = true, size = 'md', className }: { done?: boolean; size?: keyof typeof SIZES; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-full',
        SIZES[size],
        done ? 'bg-lime text-lime-foreground' : 'border-2 border-input',
        className
      )}
    >
      {done && <Check className="h-[60%] w-[60%]" strokeWidth={3} />}
    </span>
  );
}
