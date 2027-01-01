import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import useSWR from 'swr';
import { resolveMediaUrl } from '@/lib/api-client';
import { jsonFetcher } from '@/lib/db-hooks';
import { t } from '@/i18n';
import { Skeleton } from '@/components/ui/skeleton';

/** Avatars of athletes who listed this gym among their favourites. */
export function GymFavorites({ gymId }: { gymId: string }) {
  const { data, isLoading } = useSWR<{ _id: string; name: string; avatarUrl?: string }[]>(
    gymId ? `/api/gyms/${gymId}/favorites` : null,
    jsonFetcher
  );
  const favorites = data ?? [];

  if (isLoading) return <Skeleton className="h-6 w-20" />;
  if (favorites.length === 0) return null;

  return (
    <div>
      <p className="mb-1.5 eyebrow">{t('Trenują tutaj')}</p>
      <div className="flex -space-x-2 overflow-hidden">
        {favorites.slice(0, 8).map(user => (
          <div key={user._id} className="inline-block h-7 w-7 rounded-full ring-2 ring-card" title={user.name}>
            <Avatar className="h-7 w-7">
              <AvatarImage src={resolveMediaUrl(user.avatarUrl ?? undefined)} alt={user.name} />
              <AvatarFallback className="text-[11px]">{user.name.charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
          </div>
        ))}
        {favorites.length > 8 && (
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-[11px] font-bold ring-2 ring-card">
            +{favorites.length - 8}
          </div>
        )}
      </div>
    </div>
  );
}
