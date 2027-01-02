import { Award, Crown, Medal } from '@/components/icons';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import type { LeaderboardEntry } from '@/hooks/useGamification';
import { resolveMediaUrl } from '@/lib/api-client';
import { resolveStoredImageUrl } from '@/lib/upload';
import { cn } from '@/lib/utils';
import { formatNumber, t } from '@/i18n';

interface LeaderboardCardProps {
  leaderboard: LeaderboardEntry[];
  isLoading?: boolean;
  currentUserId?: string;
  title?: string;
}

const PODIUM = [
  { icon: Crown, color: 'text-gold' },
  { icon: Medal, color: 'text-silver' },
  { icon: Award, color: 'text-bronze' },
];

export function LeaderboardCard({ leaderboard, isLoading, currentUserId, title = t('Ranking') }: LeaderboardCardProps) {
  return (
    <section>
      <SectionHeader title={title} />
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-md" />
          ))}
        </div>
      ) : leaderboard.length === 0 ? (
        <EmptyState
          icon={Crown}
          title={t('Brak danych w rankingu')}
          description={t('Zapisz trening, a pojawisz się tutaj jako pierwsza osoba.')}
        />
      ) : (
        <ol className="divide-y divide-border border-y border-border">
          {leaderboard.map(entry => {
            const isCurrentUser = entry.userId === currentUserId;
            const podium = PODIUM[entry.rank - 1];
            const avatarSrc = entry.avatarUrl ? resolveMediaUrl(resolveStoredImageUrl(entry.avatarUrl)) : undefined;
            return (
              <li key={entry.userId} className={cn('flex min-h-14 items-center gap-3 py-2.5', isCurrentUser && '-mx-3 rounded-md bg-primary/10 px-3')}>
                <span className="num grid w-7 shrink-0 place-items-center text-lg text-muted-foreground">
                  {podium ? <podium.icon className={cn('h-5 w-5', podium.color)} aria-label={t('Miejsce {rank}', { rank: entry.rank })} /> : entry.rank}
                </span>
                <Avatar className="h-9 w-9">
                  {avatarSrc && <AvatarImage src={avatarSrc} alt="" className="object-cover" />}
                  <AvatarFallback className="text-xs">{entry.userName.slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold leading-tight">
                    {entry.userName}
                    {isCurrentUser && <span className="ml-1 text-xs font-normal text-muted-foreground">{t('(Ty)')}</span>}
                  </span>
                  <span className="block text-xs text-muted-foreground">{t('Poziom {level}', { level: entry.level })}</span>
                </span>
                <span className="num shrink-0 text-lg">{t('{points} XP', { points: formatNumber(entry.totalPoints) })}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
