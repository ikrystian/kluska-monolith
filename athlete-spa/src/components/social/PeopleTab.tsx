import { useMemo, useState, type ReactNode } from 'react';
import { Check, Footprints, Loader2, MapPin, MoreHorizontal, Search, User, UserMinus, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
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
import { FriendButton } from './FriendButton';
import { SocialAvatar, socialName } from './SocialAvatar';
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

  const filterChips: { id: PeopleFilter; label: string; count?: number; show: boolean }[] = [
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
    <div className="stagger-rise space-y-5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={t('Szukaj sportowców po nicku lub mieście')}
          aria-label={t('Szukaj sportowców')}
          className="h-12 rounded-md border-border bg-card pl-10 pr-10"
        />
        {search.length > 0 && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label={t('Wyczyść')}
            className="press absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {!term && !isLoading && !athletesError && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="tablist" aria-label={t('Filtruj osoby')}>
          {filterChips
            .filter(c => c.show)
            .map(chip => {
              const active = activeSegment === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSegment(chip.id)}
                  className={cn(
                    'flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors press',
                    active
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span>{chip.label}</span>
                  {chip.count !== undefined && (
                    <span
                      className={cn(
                        'tabular-nums text-[11px]',
                        active ? 'text-background/70' : 'text-muted-foreground/70'
                      )}
                    >
                      {chip.count}
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      )}

      {athletesError ? (
        <div className="rule py-6">
          <p className="mb-3 text-sm text-muted-foreground">{t('Nie udało się wczytać listy sportowców.')}</p>
          <Button variant="outline" size="sm" onClick={() => refetchAthletes()}>
            {t('Spróbuj ponownie')}
          </Button>
        </div>
      ) : isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-[4.5rem] w-full rounded-2xl" />
          ))}
        </div>
      ) : term ? (
        <Section title={t('Wyniki wyszukiwania')} count={results.length}>
          {results.length === 0 ? (
            <p className="rule py-6 text-sm text-muted-foreground">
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
        </Section>
      ) : (
        <>
          {showIncoming && (
            <Section title={t('Zaproszenia')} count={incoming.length} accent>
              <PersonList highlight>
                {incoming.map(invite => {
                  const busy = pendingKey === invite.friendshipId;
                  return (
                    <PersonRow
                      key={invite.friendshipId}
                      user={invite.user}
                      onProfileClick={onProfileClick}
                      meta={timeAgo(invite.since)}
                    >
                      <Button
                        size="sm"
                        className="h-9 gap-1.5"
                        disabled={busy}
                        onClick={() => accept(invite.friendshipId)}
                      >
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                        {t('Akceptuj')}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-9 w-9"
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
            </Section>
          )}

          {showNearby && (
            <Section title={t('Blisko Ciebie')} subtitle={t('Sportowcy z Twojej okolicy')}>
              <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
                {suggestions.map(a => (
                  <li
                    key={a.userId}
                    className="flex w-40 shrink-0 snap-start flex-col items-center border border-border p-4 text-center rounded-lg"
                  >
                    <button
                      type="button"
                      disabled={!a.nickname}
                      onClick={() => onProfileClick(a.userId)}
                      className="press-card flex w-full min-w-0 flex-col items-center transition-opacity enabled:hover:opacity-80"
                    >
                      <SocialAvatar user={a} className="h-16 w-16" />
                      <p className="mt-2.5 w-full truncate text-sm font-semibold">{socialName(a)}</p>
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
            </Section>
          )}

          {showFriends && (
            <Section title={t('Twoi znajomi')} count={friends.length}>
              {friends.length === 0 ? (
                <div className="rule py-6">
                  <span className="mb-2 grid text-muted-foreground">
                    <Users className="h-5 w-5" />
                  </span>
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
                            <Footprints className="mr-2 h-4 w-4" />
                            {t('Rzuć wyzwanie biegowe')}
                          </DropdownMenuItem>
                          {friend.user.nickname && (
                            <DropdownMenuItem onClick={() => onProfileClick(friend.user.userId)}>
                              <User className="mr-2 h-4 w-4" />
                              {t('Zobacz profil')}
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onClick={() => setRemoving(friend)}
                            className="text-destructive focus:text-destructive"
                          >
                            <UserMinus className="mr-2 h-4 w-4" />
                            {t('Usuń ze znajomych')}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </PersonRow>
                  ))}
                </PersonList>
              )}
            </Section>
          )}

          {showOutgoing && (
            <Section title={t('Wysłane zaproszenia')} count={outgoing.length}>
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
            </Section>
          )}

          {showOthers && (
            <Section title={t('Inni sportowcy')} count={others.length}>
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
            </Section>
          )}
        </>
      )}

      <ChallengeSheet
        open={challenging !== null}
        onOpenChange={open => !open && setChallenging(null)}
        friendId={challenging}
      />

      <AlertDialog open={!!removing} onOpenChange={open => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('Usunąć {name} ze znajomych?', { name: removing ? socialName(removing.user) : '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('Przestaniecie widzieć nawzajem swoje statusy i aktywność. Możesz zaprosić tę osobę ponownie.')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (removing) void remove(removing.friendshipId, t('Usunięto ze znajomych'));
                setRemoving(null);
              }}
            >
              {t('Usuń')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ---------- Pieces ---------- */

function Section({
  title,
  subtitle,
  count,
  accent,
  children,
}: {
  title: string;
  subtitle?: string;
  count?: number;
  accent?: boolean;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="rule mb-1 flex items-baseline gap-2 pt-3">
        <h3 className={cn('font-display text-[1.375rem] font-extrabold uppercase leading-none', accent && 'text-primary')}>{title}</h3>
        {count !== undefined && count > 0 && (
          <span className="num text-[0.875rem] text-muted-foreground">{String(count).padStart(2, '0')}</span>
        )}
        {subtitle && <span className="font-deck ml-auto truncate text-[0.9375rem] text-muted-foreground">{subtitle}</span>}
      </div>
      {children}
    </section>
  );
}

function PersonList({ children, highlight }: { children: ReactNode; highlight?: boolean }) {
  return (
    <ul
      className={cn(
        'stagger-rise divide-y divide-border',
        highlight && 'border-l-[3px] border-primary pl-3'
      )}
    >
      {children}
    </ul>
  );
}

function PersonRow({
  user,
  meta,
  onProfileClick,
  children,
}: {
  user: SocialUserSummary;
  meta?: ReactNode;
  onProfileClick: (userId: string) => void;
  children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 py-3">
      <button
        type="button"
        disabled={!user.nickname}
        onClick={() => onProfileClick(user.userId)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left transition-opacity enabled:hover:opacity-80"
        aria-label={user.nickname ? t('Zobacz profil {name}', { name: socialName(user) }) : undefined}
      >
        <SocialAvatar user={user} className="h-11 w-11" />
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold">{socialName(user)}</p>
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
