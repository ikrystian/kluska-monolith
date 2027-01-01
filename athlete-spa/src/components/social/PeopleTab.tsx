import { useMemo, useState, type ReactNode } from 'react';
import { Check, Footprints, Loader2, MapPin, MoreHorizontal, User, UserMinus, Users, X } from 'lucide-react';
import { RowChevron } from '@/components/ui/pill';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  useAthletes,
  useFriendActions,
  useFriends,
  type AthleteListItem,
  type FriendEntry,
  type SocialUserSummary,
} from '@/lib/friends';
import { cn } from '@/lib/utils';
import { ChallengeSheet } from '@/components/challenges/ChallengeSheet';
import { SearchField } from '@/components/ui/search-field';
import { FilterChips, type FilterChip } from '@/components/ui/filter-chips';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { LoadError } from '@/components/ui/states';
import { FriendButton } from './FriendButton';
import { SocialAvatar, socialName } from './SocialAvatar';
import { SocialSection } from './SocialSection';
import { timeAgo } from './social-format';
import { formatDate, localeTag, t } from '@/i18n';

const OTHERS_PREVIEW = 8;
type PeopleFilter = 'all' | 'friends' | 'nearby' | 'invites';

interface PeopleTabProps {
  onProfileClick: (userId: string) => void;
}

export function PeopleTab({ onProfileClick }: PeopleTabProps) {
  const { data: friendsData, isLoading: friendsLoading } = useFriends();
  const { data: athletes, isLoading: athletesLoading, error: athletesError, mutate: refetchAthletes } = useAthletes();
  const { accept, remove, pendingKey } = useFriendActions();
  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState<PeopleFilter>('all');
  const [showAllOthers, setShowAllOthers] = useState(false);
  const [removing, setRemoving] = useState<FriendEntry | null>(null);
  const [challenging, setChallenging] = useState<string | null>(null);

  const friends = friendsData?.friends ?? [];
  const incoming = friendsData?.incoming ?? [];
  const outgoing = friendsData?.outgoing ?? [];

  const term = search.trim().toLocaleLowerCase(localeTag());
  const { results, suggestions, others } = useMemo(() => {
    const list = athletes ?? [];
    const strangers = list.filter(a => a.relation === 'none');
    return {
      results: term
        ? list.filter(a => [a.displayName, a.nickname, a.location].some(v => v?.toLocaleLowerCase(localeTag()).includes(term)))
        : [],
      suggestions: strangers.filter(a => a.sameArea),
      others: strangers.filter(a => !a.sameArea),
    };
  }, [athletes, term]);

  const isLoading = (friendsLoading && !friendsData) || (athletesLoading && !athletes);
  const invitesTotal = incoming.length + outgoing.length;
  const activeSegment: PeopleFilter =
    (segment === 'nearby' && suggestions.length === 0) || (segment === 'invites' && invitesTotal === 0)
      ? 'all'
      : segment;

  const filterChips: (FilterChip<PeopleFilter> & { show: boolean })[] = [
    { id: 'all', label: t('Wszyscy'), show: true },
    { id: 'friends', label: t('Znajomi'), count: friends.length, show: true },
    { id: 'nearby', label: t('Blisko'), count: suggestions.length, show: suggestions.length > 0 },
    { id: 'invites', label: t('Zaproszenia'), count: invitesTotal, show: invitesTotal > 0 },
  ];

  const showIncoming = incoming.length > 0 && (activeSegment === 'all' || activeSegment === 'invites');
  const showNearby = suggestions.length > 0 && (activeSegment === 'all' || activeSegment === 'nearby');
  const showFriends = activeSegment === 'all' || activeSegment === 'friends';
  const showOutgoing = outgoing.length > 0 && (activeSegment === 'all' || activeSegment === 'invites');
  const showOthers = others.length > 0 && activeSegment === 'all';

  return (
    <div className="stagger-rise space-y-6">
      <SearchField value={search} onChange={setSearch} placeholder={t('Szukaj po nicku lub mieście')} aria-label={t('Szukaj sportowców')} />

      {!term && !isLoading && !athletesError && (
        <FilterChips
          data-tour="people-filters"
          chips={filterChips.filter(chip => chip.show)}
          value={activeSegment}
          onChange={setSegment}
          label={t('Filtruj osoby')}
        />
      )}

      {athletesError ? (
        <LoadError onRetry={() => refetchAthletes()} title={t('Nie udało się wczytać listy sportowców')} />
      ) : isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-[4.5rem] w-full rounded-2xl" />
          ))}
        </div>
      ) : term ? (
        <SocialSection title={t('Wyniki wyszukiwania')} count={results.length}>
          {results.length === 0 ? (
            <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground">
              {t('Nikt nie pasuje do „{query}”.', { query: search.trim() })}
            </p>
          ) : (
            <PersonList>
              {results.map(a => (
                <PersonRow key={a.userId} user={a} onProfileClick={onProfileClick} meta={<Location athlete={a} />}>
                  <FriendButton athlete={a} />
                </PersonRow>
              ))}
            </PersonList>
          )}
        </SocialSection>
      ) : (
        <>
          {showIncoming && (
            <SocialSection title={t('Zaproszenia')} count={incoming.length} accent tour="people-invites">
              <PersonList>
                {incoming.map(invite => {
                  const busy = pendingKey === invite.friendshipId;
                  return (
                    <PersonRow
                      key={invite.friendshipId}
                      user={invite.user}
                      onProfileClick={onProfileClick}
                      meta={timeAgo(invite.since)}
                      stacked
                    >
                      <Button
                        size="sm"
                        className="h-10 flex-1 gap-1.5"
                        disabled={busy}
                        onClick={() => accept(invite.friendshipId)}
                      >
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                        {t('Akceptuj')}
                      </Button>
                      <Button
                        size="icon"
                        variant="secondary"
                        className="h-10 w-10"
                        disabled={busy}
                        aria-label={t('Odrzuć zaproszenie od {name}', { name: socialName(invite.user) })}
                        onClick={() => remove(invite.friendshipId, t('Zaproszenie odrzucone'))}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </PersonRow>
                  );
                })}
              </PersonList>
            </SocialSection>
          )}

          {showNearby && (
            <SocialSection title={t('Blisko Ciebie')} count={suggestions.length} tour="people-nearby">
              <ul className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4">
                {suggestions.map(a => (
                  <li
                    key={a.userId}
                    className="flex w-40 shrink-0 snap-start flex-col items-center rounded-2xl bg-card p-4 text-center"
                  >
                    <button
                      type="button"
                      disabled={!a.nickname}
                      onClick={() => onProfileClick(a.userId)}
                      className="press-card flex w-full min-w-0 flex-col items-center transition-opacity enabled:hover:opacity-80"
                    >
                      <SocialAvatar user={a} className="h-20 w-20" />
                      <p className="mt-2.5 flex w-full items-center justify-center gap-0.5 text-sm font-semibold">
                        <span className="truncate">{socialName(a)}</span>
                        {a.nickname && <RowChevron className="h-3.5 w-3.5" />}
                      </p>
                      <p className="mt-0.5 flex w-full items-center justify-center gap-1 truncate text-xs text-muted-foreground">
                        <MapPin className="h-3 w-3 shrink-0 text-volt" />
                        <span className="truncate">{a.location || t('W pobliżu')}</span>
                      </p>
                    </button>
                    <div className="mt-3">
                      <FriendButton athlete={a} />
                    </div>
                  </li>
                ))}
              </ul>
            </SocialSection>
          )}

          {showFriends && (
            <SocialSection title={t('Twoi znajomi')} count={friends.length} tour="people-friends">
              {friends.length === 0 ? (
                <div className="flex items-center gap-3 rounded-2xl bg-card p-4">
                  <Users className="h-5 w-5 shrink-0 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    {t('Nie masz jeszcze znajomych. Zaproś kogoś z listy poniżej albo wyszukaj po nicku.')}
                  </p>
                </div>
              ) : (
                <PersonList>
                  {friends.map(friend => (
                    <PersonRow
                      key={friend.friendshipId}
                      user={friend.user}
                      onProfileClick={onProfileClick}
                      meta={t('Znajomi od {date}', { date: formatDate(new Date(friend.since), 'd MMMM yyyy') })}
                    >
                      <Button
                        size="icon"
                        variant="secondary"
                        className="h-9 w-9 rounded-full text-volt"
                        aria-label={t('Rzuć wyzwanie biegowe')}
                        onClick={() => setChallenging(friend.user.userId)}
                      >
                        <Footprints className="h-4 w-4" />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-9 w-9 rounded-full text-muted-foreground"
                            aria-label={t('Opcje dla {name}', { name: socialName(friend.user) })}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setChallenging(friend.user.userId)}>
                            <Footprints className="h-4 w-4" />
                            {t('Rzuć wyzwanie biegowe')}
                          </DropdownMenuItem>
                          {friend.user.nickname && (
                            <DropdownMenuItem onClick={() => onProfileClick(friend.user.userId)}>
                              <User className="h-4 w-4" />
                              {t('Zobacz profil')}
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onClick={() => setRemoving(friend)}
                            className="text-destructive focus:text-destructive"
                          >
                            <UserMinus className="h-4 w-4" />
                            {t('Usuń ze znajomych')}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </PersonRow>
                  ))}
                </PersonList>
              )}
            </SocialSection>
          )}

          {showOutgoing && (
            <SocialSection title={t('Wysłane zaproszenia')} count={outgoing.length}>
              <PersonList>
                {outgoing.map(invite => (
                  <PersonRow
                    key={invite.friendshipId}
                    user={invite.user}
                    onProfileClick={onProfileClick}
                    meta={t('Wysłano {time}', { time: timeAgo(invite.since) })}
                  >
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-9"
                      disabled={pendingKey === invite.friendshipId}
                      onClick={() => remove(invite.friendshipId, t('Zaproszenie anulowane'))}
                    >
                      {pendingKey === invite.friendshipId ? <Loader2 className="h-4 w-4 animate-spin" /> : t('Anuluj')}
                    </Button>
                  </PersonRow>
                ))}
              </PersonList>
            </SocialSection>
          )}

          {showOthers && (
            <SocialSection title={t('Inni sportowcy')} count={others.length} tour="people-others">
              <PersonList>
                {(showAllOthers ? others : others.slice(0, OTHERS_PREVIEW)).map(a => (
                  <PersonRow key={a.userId} user={a} onProfileClick={onProfileClick} meta={<Location athlete={a} />}>
                    <FriendButton athlete={a} />
                  </PersonRow>
                ))}
              </PersonList>
              {!showAllOthers && others.length > OTHERS_PREVIEW && (
                <Button variant="ghost" className="mt-2 h-11 w-full" onClick={() => setShowAllOthers(true)}>
                  {t('Pokaż wszystkich ({count})', { count: others.length })}
                </Button>
              )}
            </SocialSection>
          )}
        </>
      )}

      <ChallengeSheet
        open={challenging !== null}
        onOpenChange={open => !open && setChallenging(null)}
        friendId={challenging}
      />

      <ConfirmDialog
        open={!!removing}
        onOpenChange={open => !open && setRemoving(null)}
        title={t('Usunąć {name} ze znajomych?', { name: removing ? socialName(removing.user) : '' })}
        description={t('Przestaniecie widzieć nawzajem swoje statusy i aktywność. Możesz zaprosić tę osobę ponownie.')}
        confirmLabel={t('Usuń')}
        onConfirm={() => {
          if (removing) void remove(removing.friendshipId, t('Usunięto ze znajomych'));
          setRemoving(null);
        }}
      />
    </div>
  );
}

/* ---------- Pieces ---------- */

function PersonList({ children }: { children: ReactNode }) {
  return <ul className="stagger-rise divide-y divide-border overflow-hidden rounded-2xl bg-card">{children}</ul>;
}

function PersonRow({
  user,
  meta,
  onProfileClick,
  stacked,
  children,
}: {
  user: SocialUserSummary;
  meta?: ReactNode;
  onProfileClick: (userId: string) => void;
  /** Actions under the person instead of beside them, for buttons too wide to share a row with a name. */
  stacked?: boolean;
  children: ReactNode;
}) {
  return (
    <li className={cn('flex py-3 pl-4 pr-3', stacked ? 'flex-col gap-3 pr-4' : 'items-center gap-2')}>
      <button
        type="button"
        disabled={!user.nickname}
        onClick={() => onProfileClick(user.userId)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left transition-opacity enabled:hover:opacity-80"
        aria-label={user.nickname ? t('Zobacz profil {name}', { name: socialName(user) }) : undefined}
      >
        <SocialAvatar user={user} className="h-11 w-11 shrink-0" />
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-[15px] font-semibold">
            <span className="truncate">{socialName(user)}</span>
            {user.nickname && <RowChevron />}
          </p>
          {meta && <div className="truncate text-xs text-muted-foreground">{meta}</div>}
        </div>
      </button>
      <div className="flex shrink-0 items-center gap-1.5">{children}</div>
    </li>
  );
}

function Location({ athlete }: { athlete: AthleteListItem }) {
  if (!athlete.location && !athlete.sameArea) return null;
  return (
    <span className="flex min-w-0 items-center gap-1">
      <MapPin className="h-3 w-3 shrink-0" />
      <span className="truncate">{athlete.location}</span>
      {athlete.sameArea && <span className="shrink-0 font-semibold text-volt">{t('· blisko')}</span>}
    </span>
  );
}
