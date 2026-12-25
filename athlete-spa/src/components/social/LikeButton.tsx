import { useState } from 'react';
import { useSWRConfig } from 'swr';
import { Heart } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { SOCIAL_KEYS, type LikeTargetType } from '@/lib/friends';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { plural, t } from '@/i18n';

interface LikeButtonProps {
  liked: boolean;
  count: number;
  disabled?: boolean;
  onClick: () => void;
}

/** Heart with the number of likes. */
export function LikeButton({ liked, count, disabled, onClick }: LikeButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={liked}
      aria-label={`${liked ? t('Cofnij polubienie') : t('Polub')} · ${plural(count, 'osoba lubi to', 'osoby lubią to', 'osób lubi to')}`}
      className={cn(
        'press flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-semibold disabled:opacity-60',
        liked ? 'text-primary' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
      )}
    >
      <Heart className={cn('h-5 w-5 transition-transform', liked && 'fill-current')} />
      {count > 0 && <span className="tabular-nums">{count}</span>}
    </button>
  );
}

const LIST_KEYS: Record<LikeTargetType, string> = {
  workout: SOCIAL_KEYS.activity,
  run: SOCIAL_KEYS.activity,
  strava: SOCIAL_KEYS.activity,
  status: SOCIAL_KEYS.statuses,
  goal: SOCIAL_KEYS.goals,
};

interface Likeable {
  id: string;
  type?: string;
  likesCount?: number;
  likedByMe?: boolean;
}

/** Like button of a friends-feed entry. Renders nothing when the backend doesn't report likes yet. */
export function FeedLikeButton({ type, item, className }: { type: LikeTargetType; item: Likeable; className?: string }) {
  const { mutate } = useSWRConfig();
  const [isSaving, setIsSaving] = useState(false);

  if (item.likesCount === undefined) return null;
  const liked = Boolean(item.likedByMe);

  /** Writes the like state into the cached list the entry comes from. */
  const patch = (state: { likesCount: number; likedByMe: boolean }) =>
    mutate<Likeable[]>(
      LIST_KEYS[type],
      // Workouts, runs and Strava activities share one list, so the id alone isn't enough there.
      list => list?.map(entry => (entry.id === item.id && (!entry.type || entry.type === type) ? { ...entry, ...state } : entry)),
      { revalidate: false }
    );

  const handleClick = async () => {
    if (isSaving) return;
    const before = { likesCount: item.likesCount ?? 0, likedByMe: liked };
    setIsSaving(true);
    haptic('tap');
    void patch({ likesCount: Math.max(0, before.likesCount + (liked ? -1 : 1)), likedByMe: !liked });
    try {
      const response = await apiFetch(
        '/api/social/likes',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type, id: item.id, liked: !liked }),
        },
        // A like feeds nothing but the list patched below.
        { affects: () => false }
      );
      if (!response.ok) throw new Error(`Request failed: ${response.status}`);
      await patch((await response.json()).data);
    } catch (error) {
      console.error('Failed to like:', error);
      void patch(before);
      toast({ title: t('Błąd'), description: t('Nie udało się zapisać polubienia.'), variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={className}>
      <LikeButton liked={liked} count={item.likesCount} onClick={handleClick} />
    </div>
  );
}
