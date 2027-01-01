import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUser } from '@/lib/db-hooks';
import { SectionHeader } from '@/components/ui/section';
import { PhotoBackdrop } from '@/components/ui/photo-banner';
import { SocialAvatar, socialName } from '@/components/social/SocialAvatar';
import { RowChevron } from '@/components/ui/pill';
import {
  challengeBucket,
  challengeHref,
  challengeSides,
  formatChallengeKm,
  useChallenges,
  type ChallengeView,
} from '@/lib/challenges';
import { plural, t } from '@/i18n';
import runnersPhoto from '@/assets/challenge-runners.webp';
import { ChallengeCard } from './ChallengeCard';
import { LEAD_TONE_CLASS, RaceBars, leadLine, timeLeftLabel } from './challenge-ui';

const MAX_SHOWN = 3;

/**
 * Open running challenges for the dashboard and the running screen:
 * invitations to answer first, then live races. Renders nothing when there
 * are none, so the screen it sits on stays quiet for people who don't race.
 *
 * `feature` puts the section on the runners photo (dashboard): the photo is
 * the backdrop, the cards stay solid on top of it.
 */
export function ActiveChallenges({
  title = t('Wyzwania biegowe'),
  emptyFallback = null,
  variant = 'plain',
}: {
  title?: string;
  /** Shown instead of nothing once the list has loaded empty. */
  emptyFallback?: ReactNode;
  variant?: 'plain' | 'feature';
}) {
  const { user } = useUser();
  const { data: challenges } = useChallenges(Boolean(user && !user.isGuest));
  const myId = user?.uid ?? '';

  const invites = (challenges ?? []).filter(c => challengeBucket(c, myId) === 'invite');
  const races = (challenges ?? [])
    .filter(c => challengeBucket(c, myId) === 'active')
    .sort((a, b) => new Date(a.endDate).getTime() - new Date(b.endDate).getTime());

  if (!user || user.isGuest || !challenges) return null;
  if (invites.length + races.length === 0) return <>{emptyFallback}</>;

  const shownInvites = invites.slice(0, MAX_SHOWN);
  const shownRaces = races.slice(0, Math.max(0, MAX_SHOWN - shownInvites.length));

  const lists = (
    <>
      {shownInvites.length > 0 && (
        <ul className="stagger-rise space-y-3">
          {shownInvites.map(c => (
            <ChallengeCard key={c.id ?? (c as any)._id} challenge={c} myId={myId} />
          ))}
        </ul>
      )}
      {shownRaces.length > 0 && (
        <ul className="stagger-rise divide-y divide-border/50 overflow-hidden rounded-2xl bg-card">
          {shownRaces.map(c => (
            <RaceRow key={c.id ?? (c as any)._id} challenge={c} myId={myId} />
          ))}
        </ul>
      )}
    </>
  );

  if (variant === 'feature') {
    const kicker =
      invites.length > 0
        ? plural(invites.length, 'wyzwanie biegowe', 'wyzwania biegowe', 'wyzwań biegowych')
        : plural(races.length, 'trwający wyścig', 'trwające wyścigi', 'trwających wyścigów');
    return (
      <section className="relative isolate overflow-hidden rounded-3xl bg-neutral-900 shadow-lg shadow-black/20">
        <PhotoBackdrop src={runnersPhoto} focus="42% 50%" />
        <span
          aria-hidden
          className="absolute inset-0 -z-10 bg-gradient-to-b from-neutral-950/80 via-neutral-950/30 to-neutral-950/70"
        />
        <div className="relative px-4 pb-4 pt-5">
          {/* Only the header sits on the photo: the cards below are solid and keep the theme's own colours. */}
          <div className="on-photo mb-4 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow text-volt">{kicker}</p>
              <h2 className="font-poster mt-1.5 text-[2.25rem] leading-none">{title}</h2>
            </div>
            <Link
              to="/athlete/challenges"
              className="row-tap inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold backdrop-blur-sm"
            >
              {t('Wszystko')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-3">{lists}</div>
        </div>
      </section>
    );
  }

  return (
    <section>
      <SectionHeader title={title} href="/athlete/challenges" />
      <div className="space-y-3">{lists}</div>
    </section>
  );
}

function RaceRow({ challenge, myId }: { challenge: ChallengeView; myId: string }) {
  const sides = challengeSides(challenge, myId);
  const lead = leadLine(sides);
  const challengeId = challenge.id ?? (challenge as any)._id ?? '';
  return (
    <li>
      <Link to={challengeHref(challengeId)} className="row-tap block px-3.5 py-3">
        <div className="flex items-center gap-3">
          <SocialAvatar user={sides.opponent.user} className="h-9 w-9" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold leading-tight">
              {t('vs {name}', { name: socialName(sides.opponent.user) })}
            </span>
            <span className={cn('block truncate text-xs font-semibold', LEAD_TONE_CLASS[lead.tone])}>{lead.text}</span>
          </span>
          <span className="shrink-0 text-right text-xs text-muted-foreground">
            <span className="block font-semibold text-foreground">{formatChallengeKm(challenge.targetKm)} km</span>
            {timeLeftLabel(challenge.endDate)}
          </span>
          <RowChevron />
        </div>
        <RaceBars sides={sides} targetKm={challenge.targetKm} className="mt-2.5" />
      </Link>
    </li>
  );
}
