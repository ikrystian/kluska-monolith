import type { UserProfile } from '@/lib/types';
import { resolveMediaUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

/** Round avatar with an initial on the ember gradient when there is no photo. */
export function TrainerAvatar({ trainer, className }: { trainer: Pick<UserProfile, 'name' | 'avatarUrl'>; className?: string }) {
  return (
    <Avatar className={cn('shrink-0 bg-secondary', className)}>
      {trainer.avatarUrl && <AvatarImage src={resolveMediaUrl(trainer.avatarUrl)} alt="" className="object-cover" />}
      <AvatarFallback className="bg-primary font-display text-[1.6em] font-bold uppercase text-primary-foreground">
        {trainer.name?.charAt(0) ?? '?'}
      </AvatarFallback>
    </Avatar>
  );
}
