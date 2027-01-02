import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Footprints, Plus, UserPlus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import { useUser } from '@/lib/db-hooks';
import { useFriends } from '@/lib/friends';
import { haptic } from '@/lib/haptics';
import {
  challengeBucket,
  challengeResult,
  useChallenges,
  type ChallengeBucket,
  type ChallengeView,
} from '@/lib/challenges';
import { ChallengeCard } from '@/components/challenges/ChallengeCard';
import { ChallengeSheet } from '@/components/challenges/ChallengeSheet';
import { LoadError } from '@/components/ui/states';
import { plural, t, tc } from '@/i18n';
import { photos } from '@/lib/photos';
import { PhotoStart } from '@/components/ui/photo-start';

const HISTORY_PREVIEW = 5;

interface SheetState {
  open: boolean;
  friendId?: string | null;
  targetKm?: number;
}

export default function ChallengesPage() {
  const { user } = useUser();
  const myId = user?.uid ?? '';
  const { data: challenges, isLoading, error, mutate } = useChallenges(Boolean(user));
  const { data: friendsData } = useFriends(Boolean(user));
  const [searchParams, setSearchParams] = useSearchParams();
  const [showAllHistory, setShowAllHistory] = useState(false);

  // `?friend=<id>` (from a friend's row or a rematch link) opens the sheet with that friend.
  const friendParam = searchParams.get('friend');
  const [sheet, setSheet] = useState<SheetState>(() => ({ open: Boolean(friendParam), friendId: friendParam }));

  const openSheet = (friendId?: string | null, targetKm?: number) => {
    haptic('tap');
    setSheet({ open: true, friendId, targetKm });
  };

  const closeSheet = (open: boolean) => {
    setSheet(s => ({ ...s, open }));
    if (!open && friendParam) setSearchParams({}, { replace: true });
  };

  const groups = useMemo(() => {
    const byBucket: Record<ChallengeBucket, ChallengeView[]> = { invite: [], sent: [], active: [], finished: [], closed: [] };
    for (const c of challenges ?? []) byBucket[challengeBucket(c, myId)].push(c);
    // Races ending soonest first; history newest first.
    byBucket.active.sort((a, b) => new Date(a.endDate).getTime() - new Date(b.endDate).getTime());
    const history = [...byBucket.finished, ...byBucket.closed].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    return { ...byBucket, history };
  }, [challenges, myId]);

  const record = useMemo(() => {
    const tally = { win: 0, loss: 0, draw: 0 };
    for (const c of groups.finished) {
      const result = challengeResult(c, myId);
      if (result) tally[result] += 1;
    }
    return tally;
  }, [groups.finished, myId]);

  const hasFriends = (friendsData?.friends.length ?? 0) > 0;
  const total = challenges?.length ?? 0;
  const history = showAllHistory ? groups.history : groups.history.slice(0, HISTORY_PREVIEW);
  const card = (c: ChallengeView) => (
    <ChallengeCard key={c.id} challenge={c} myId={myId} onRematch={(friendId, km) => openSheet(friendId, km)} />
  );

  return (
    <div className="page space-y-6">
      <>
        <PhotoStart
          tour="challenges-new"
          photo={photos.runStreet}
          eyebrow={t('Wyścig ze znajomym')}
          title={t('Wyzwij')}
          icon={Plus}
          onClick={() => openSheet()}
        />
        <div
          className="flex items-center justify-between gap-3 border-y border-border py-3 [&[hidden]]:hidden"
          data-tour="challenges-record"
          hidden={Boolean(error && !challenges)}
          aria-label={t('Bilans: {wins}, {draws}, {losses}', {
            wins: plural(record.win, 'wygrana', 'wygrane', 'wygranych'),
            draws: plural(record.draw, 'remis', 'remisy', 'remisów'),
            losses: plural(record.loss, 'przegrana', 'przegrane', 'przegranych'),
          })}
        >
          
          {isLoading && !challenges ? (
            <Skeleton className="h-7 w-16" />
          ) : (
            <p className="num order-last text-[1.75rem]">
              {record.win}
            <span className="text-muted-foreground">–</span>
            {record.draw}
            <span className="text-muted-foreground">–</span>
            {record.loss}
            </p>
          )}
          <p className="eyebrow">{t('Wygrane – remisy – przegrane')}</p>
        </div>
      </>

      {error && !challenges ? (
        <LoadError onRetry={() => mutate()} title={t('Nie udało się wczytać wyzwań')} />
      ) : isLoading && !challenges ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-2xl" />
          ))}
        </div>
      ) : total === 0 ? (
        <EmptyState photo={photos.race}
          icon={Footprints}
          title={t('Żadnych wyzwań… jeszcze')}
          description={
            hasFriends
              ? t('Wybierz znajomego, dystans i termin. Kto pierwszy dobiegnie do celu, ten wygrywa — i zgarnia FitCoiny.')
              : t('Wyzwania wysyła się znajomym. Dodaj kogoś, z kim chcesz się ścigać.')
          }
          action={
            hasFriends ? (
              <Button size="sm" onClick={() => openSheet()}>
                {t('Rzuć pierwsze wyzwanie')}
              </Button>
            ) : (
              <Button asChild size="sm">
                <Link to="/athlete/social?tab=people">
                  <UserPlus />
                  {t('Znajdź znajomych')}
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <Group title={tc('wyzwania', 'Zaproszenia')} items={groups.invite} accent tour="challenges-invites">
            {groups.invite.map(card)}
          </Group>
          <Group title={t('Trwające')} items={groups.active} tour="challenges-active">
            {groups.active.map(card)}
          </Group>
          <Group title={t('Czekają na odpowiedź')} items={groups.sent} tour="challenges-sent">
            {groups.sent.map(card)}
          </Group>
          <Group title={t('Historia')} items={groups.history} tour="challenges-history">
            {history.map(card)}
          </Group>
          {!showAllHistory && groups.history.length > HISTORY_PREVIEW && (
            <Button variant="ghost" className="-mt-2 w-full" onClick={() => setShowAllHistory(true)}>
              {t('Pokaż całą historię ({count})', { count: groups.history.length })}
            </Button>
          )}
        </>
      )}

      <section data-tour="challenges-rules" className="rounded-2xl bg-card/60 p-4 text-xs leading-relaxed text-muted-foreground">
        <p className="mb-1 text-sm font-semibold text-foreground">{t('Zasady')}</p>
        {t(
          'Wyścig startuje, gdy znajomy przyjmie wyzwanie. Liczą się biegi zapisane w aplikacji. Biegów ze Stravy nie doliczamy, bo jej zasady nie pozwalają pokazywać ich innym osobom. Wygrywa ten, kto pierwszy przebiegnie zadany dystans. Jeśli do terminu nikt nie dobiegnie do celu, wygrywa ten, kto przebiegł więcej. Zwycięzca dostaje FitCoiny.'
        )}
      </section>

      <ChallengeSheet
        open={sheet.open}
        onOpenChange={closeSheet}
        friendId={sheet.friendId}
        targetKm={sheet.targetKm}
      />
    </div>
  );
}

function Group({
  title,
  items,
  accent,
  tour,
  children,
}: {
  title: string;
  items: ChallengeView[];
  accent?: boolean;
  /** `data-tour` name for the first-run tour (see `lib/tours/tours.ts`). */
  tour?: string;
  children: ReactNode;
}) {
  if (items.length === 0) return null;
  return (
    <section data-tour={tour}>
      <SectionHeader title={title} count={items.length} accent={accent} />
      <ul className="stagger-rise space-y-3">{children}</ul>
    </section>
  );
}
