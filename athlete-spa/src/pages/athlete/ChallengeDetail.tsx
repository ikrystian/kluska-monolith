import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MotionConfig, animate, motion, useReducedMotion, type Variants } from 'framer-motion';
import { EASE_OUT, STAGGER, DURATION, staggerDelay } from '@/components/motion';
import { Check, Clock, Flag, Flame, Footprints, RotateCcw, Trophy, X, Zap } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, CardHeading, SectionHeader } from '@/components/ui/section';
import { useUser } from '@/lib/db-hooks';
import { cn } from '@/lib/utils';
import { SocialAvatar, socialName } from '@/components/social/SocialAvatar';
import {
  CLOSED_LABELS,
  challengeBucket,
  challengeResult,
  challengeSides,
  formatChallengeKm,
  kmPerDayNeeded,
  useChallenge,
  useChallengeActions,
  type ChallengeDetail,
  type ChallengeSides,
} from '@/lib/challenges';
import {
  ME_COLOR,
  OPPONENT_COLOR,
  RaceTrack,
  deadlineLabel,
  leadLine,
  timeLeftLabel,
} from '@/components/challenges/challenge-ui';
import { ChallengeSheet } from '@/components/challenges/ChallengeSheet';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import runnersPhoto from '@/assets/challenge-runners.webp';
import { formatDate, localeTag, plural, t } from '@/i18n';
import { ScreenLoadError, NotFound } from '@/components/ui/states';
import { PhotoBackdrop } from '@/components/ui/photo-banner';
import { Pill } from '@/components/ui/pill';
import { StatTile } from '@/components/ui/stat';

/* ---------- Motion ---------- */

/** Bouncy stamp: lands with an overshoot, settled within 300 ms. */
const STAMP = { type: 'spring', duration: DURATION.slow, bounce: 0.45 } as const;

/** The sections under the hero rise in one after another, once the duel has landed. */
const sectionsStagger: Variants = {
  animate: { transition: { staggerChildren: STAGGER, delayChildren: 0.2 } },
};

const rise: Variants = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0, transition: { duration: DURATION.slow, ease: EASE_OUT } },
};

// On the photo the page is always dark, so "you" use the bright lime in both
// themes (--volt turns olive in the light one and would sink into the asphalt).
const HERO_ME_COLOR = 'hsl(var(--lime))';

export default function ChallengeDetailPage() {
  const { challengeId } = useParams<{ challengeId: string }>();
  const { user } = useUser();
  const { data: challenge, isLoading, error, mutate } = useChallenge(challengeId);
  const { respond, isPending } = useChallengeActions();
  const [confirmForfeit, setConfirmForfeit] = useState(false);
  const [rematchOpen, setRematchOpen] = useState(false);

  if (isLoading && !challenge) {
    return (
      <div className="page space-y-6">
        <Skeleton className="-mx-4 -mt-2 h-[25rem] w-auto rounded-none" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-44 w-full rounded-2xl" />
      </div>
    );
  }

  if (error && !challenge) return <ScreenLoadError onRetry={() => void mutate()} />;
  if (!challenge || !user) {
    return <NotFound icon={Footprints} title={t('Nie ma takiego wyzwania')} backTo="/athlete/challenges" backLabel={t('Wszystkie wyzwania')} />;
  }

  const myId = user.uid;
  const sides = challengeSides(challenge, myId);
  const bucket = challengeBucket(challenge, myId);
  const result = challengeResult(challenge, myId);
  const busy = isPending(challenge.id);
  const opponentName = socialName(sides.opponent.user);
  const target = formatChallengeKm(challenge.targetKm);
  const hasRace = bucket === 'active' || bucket === 'finished';

  return (
    <MotionConfig reducedMotion="user">
      <motion.div className="page space-y-6" variants={sectionsStagger} initial="initial" animate="animate">
      <Hero
        challenge={challenge}
        sides={sides}
        bucket={bucket}
        result={result}
        myId={myId}
        opponentName={opponentName}
        target={target}
        hasRace={hasRace}
      />

      {/* Status */}
      {bucket === 'invite' && (
        <motion.section data-tour="challenge-invite" variants={rise} className="rounded-2xl bg-card p-4">
          <p className="text-[15px] font-semibold">{t('{name} rzuca Ci wyzwanie', { name: opponentName })}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('Kto pierwszy przebiegnie {target} km? Po przyjęciu liczą się biegi od tej chwili — zostało {time}.', {
              target,
              time: timeLeftLabel(challenge.endDate),
            })}
          </p>
          <div className="mt-4 flex gap-2">
            <Button loading={isPending(challenge.id, 'accept')} className="flex-1" disabled={busy} onClick={() => respond(challenge.id, 'accept')}>
                {!isPending(challenge.id, 'accept') && <Check />}
                {t('Przyjmij')}
              </Button>
            <Button loading={isPending(challenge.id, 'decline')} variant="secondary" className="flex-1" disabled={busy} onClick={() => respond(challenge.id, 'decline')}>
              {!isPending(challenge.id, 'decline') && <X />}
              {t('Odrzuć')}
            </Button>
          </div>
        </motion.section>
      )}

      {bucket === 'sent' && (
        <motion.section variants={rise} className="rounded-2xl bg-card p-4">
          <p className="flex items-center gap-2 text-[15px] font-semibold">
            <Clock aria-hidden className="h-4 w-4 text-muted-foreground" />
            {t('Czekamy na odpowiedź {name}', { name: opponentName })}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('Wyścig wystartuje, gdy przyjmie wyzwanie. Bez odpowiedzi wygaśnie {date}.', {
              date: deadlineLabel(challenge.endDate),
            })}
          </p>
          <Button
            variant="ghost"
            className="mt-2 w-full text-muted-foreground"
            onClick={() => respond(challenge.id, 'cancel')} loading={busy}>{!busy && <X />}
            {t('Wycofaj wyzwanie')}
          </Button>
        </motion.section>
      )}

      {bucket === 'closed' && (
        <motion.div variants={rise}>
        <EmptyState
          title={CLOSED_LABELS[challenge.status] ?? t('Zamknięte')}
          description={
            challenge.status === 'declined'
              ? t('{name} nie podejmuje wyzwania.', { name: socialName(challenge.challenged) })
              : challenge.status === 'cancelled'
                ? t('Wyzwanie wycofano przed startem.')
                : t('Nikt nie odpowiedział przed terminem.')
          }
          action={
            <Button data-tour="challenge-rematch" size="sm" variant="secondary" onClick={() => setRematchOpen(true)}>
              <RotateCcw />
              {t('Rewanż')}
            </Button>
          }
        />
        </motion.div>
      )}

      {bucket === 'finished' && result && <ResultCard challenge={challenge} sides={sides} result={result} onRematch={() => setRematchOpen(true)} />}

      {bucket === 'active' && <LiveCard challenge={challenge} sides={sides} />}

      {hasRace && (
        <motion.section data-tour="challenge-race" variants={rise} className="rounded-2xl bg-card p-5">
          <CardHeading
            className="mb-4"
            title={t('Wyścig')}
            note={t('{percent}% trasy za Tobą', { percent: Math.round(Math.min(100, (sides.me.km / challenge.targetKm) * 100)) })}
          />
          <RaceTrack sides={sides} targetKm={challenge.targetKm} live={bucket === 'active'} />
        </motion.section>
      )}

      {hasRace && <RunsList challenge={challenge} sides={sides} />}

      {bucket === 'active' && (
        <motion.div variants={rise}>
          <Button data-tour="challenge-forfeit" variant="ghost" className="w-full text-muted-foreground" disabled={busy} onClick={() => setConfirmForfeit(true)}>
            <Flag />
            {t('Poddaj wyzwanie')}
          </Button>
        </motion.div>
      )}

      <ConfirmDialog
        open={confirmForfeit}
        onOpenChange={setConfirmForfeit}
        title={t('Poddać wyzwanie?')}
        description={t('{name} wygra walkowerem (bez FitCoinów dla nikogo). Tego nie da się cofnąć.', { name: opponentName })}
        confirmLabel={t('Poddaję się')}
        cancelLabel={t('Walczę dalej')}
        onConfirm={() => void respond(challenge.id, 'forfeit')}
      />

      <ChallengeSheet
        open={rematchOpen}
        onOpenChange={setRematchOpen}
        friendId={sides.opponent.user.userId}
        targetKm={challenge.targetKm}
      />
      </motion.div>
    </MotionConfig>
  );
}

/* ---------- Pieces ---------- */

/** A kilometre figure that counts up from zero when it first shows. */
function KmCount({ value, delay = 0 }: { value: number; delay?: number }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const shownRef = useRef(shown);

  useEffect(() => {
    if (reduce) {
      shownRef.current = value;
      setShown(value);
      return;
    }
    const controls = animate(shownRef.current, value, {
      duration: DURATION.slow,
      delay,
      ease: EASE_OUT,
      onUpdate: latest => {
        shownRef.current = latest;
        setShown(latest);
      },
    });
    return () => controls.stop();
  }, [value, delay, reduce]);

  if (shown === value) return <>{formatChallengeKm(value)}</>;
  // While counting, keep the final number's precision so the width doesn't jitter.
  const digits = Number.isInteger(value) || value >= 100 ? 0 : 1;
  return <>{shown.toLocaleString(localeTag(), { minimumFractionDigits: digits, maximumFractionDigits: digits })}</>;
}

/** The photo-backed top of the screen: what the race is about and who faces whom. */
function Hero({
  challenge,
  sides,
  bucket,
  result,
  myId,
  opponentName,
  target,
  hasRace,
}: {
  challenge: ChallengeDetail;
  sides: ChallengeSides;
  bucket: ReturnType<typeof challengeBucket>;
  result: ReturnType<typeof challengeResult>;
  myId: string;
  opponentName: string;
  target: string;
  hasRace: boolean;
}) {
  const live = bucket === 'active';
  const lead = leadLine(sides);

  const status =
    bucket === 'active'
      ? t('Na żywo')
      : bucket === 'invite'
        ? t('Zaproszenie')
        : bucket === 'sent'
          ? t('Czeka na odpowiedź')
          : bucket === 'finished'
            ? result === 'win'
              ? t('Wygrana')
              : result === 'draw'
                ? t('Remis')
                : t('Przegrana')
            : (CLOSED_LABELS[challenge.status] ?? t('Zamknięte'));

  return (
    <header data-tour="challenge-hero" className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
      <PhotoBackdrop src={runnersPhoto} focus="42% 50%" eager className={cn(bucket === 'closed' && 'grayscale')} />
      <div className="flex min-h-[27rem] flex-col px-5 pb-6 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Pill className={live ? 'bg-lime text-lime-foreground' : 'bg-black/60 text-white'}>
            {bucket === 'finished' && result === 'win' && <Trophy className="h-3.5 w-3.5" />}
            {status}
          </Pill>
          <Pill className="bg-black/60 text-white">
            <Clock className="h-3.5 w-3.5" />
            {live
              ? t('Zostało {time}', { time: timeLeftLabel(challenge.endDate) })
              : t('do {date}', { date: deadlineLabel(challenge.endDate) })}
          </Pill>
        </div>

        <div className="mt-auto pt-16">
          <p className="eyebrow">{t('Wyścig biegowy do')}</p>
          <p className="font-poster mt-1 pt-0.5 text-[4.5rem]">{target} km</p>
          <p className="mt-1 text-sm text-foreground/85">
            {t('Kto pierwszy na mecie, ten wygrywa · do {date}', { date: deadlineLabel(challenge.endDate, 'd MMMM yyyy') })}
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 divide-x divide-white/25 border-t border-white/25 pt-4">
          <HeroRunner side={sides.me} label={t('Ty')} color={HERO_ME_COLOR} showKm={hasRace} winner={challenge.winnerId === myId} />
          <HeroRunner
            side={sides.opponent}
            label={opponentName}
            color={OPPONENT_COLOR}
            showKm={hasRace && !sides.opponent.hidden}
            winner={!!challenge.winnerId && challenge.winnerId !== myId}
          />
        </div>

        {live && (
          <p className="mt-4 flex items-center gap-1.5 text-sm font-semibold">
            {lead.tone === 'ahead' && <Zap aria-hidden className="h-4 w-4 text-lime" />}
            {lead.tone === 'behind' && <Flame aria-hidden className="h-4 w-4 text-brand" />}
            {lead.tone === 'behind' ? t('{lead} — goń!', { lead: lead.text }) : lead.text}
          </p>
        )}

        {challenge.message && (
          <p className="font-deck mt-3 break-words text-[1.0625rem] leading-snug text-foreground/85">
            „{challenge.message}” — {socialName(challenge.challenger)}
          </p>
        )}
      </div>
    </header>
  );
}

function HeroRunner({ side, label, color, showKm, winner }: { side: ChallengeSides['me']; label: string; color: string; showKm: boolean; winner: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-3 first:pl-0 last:pr-0 max-[359px]:gap-2 max-[359px]:px-2">
      <span className="relative shrink-0 rounded-full p-[3px]" style={{ backgroundColor: color }}>
        <SocialAvatar user={side.user} className="h-12 w-12 border-2 border-neutral-900 max-[359px]:h-9 max-[359px]:w-9" />
        {winner && (
          <span className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-gold text-black">
            <Trophy className="h-3.5 w-3.5" />
          </span>
        )}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{label}</p>
        {showKm && (
          <p className="num mt-0.5 whitespace-nowrap text-[2rem] max-[359px]:text-[1.625rem]">
            <KmCount value={side.km} delay={0.2} />
            <span className="ml-1 font-body text-sm font-semibold text-foreground/85">km</span>
          </p>
        )}
      </div>
    </div>
  );
}

function LiveCard({ challenge, sides }: { challenge: ChallengeDetail; sides: ChallengeSides }) {
  const remaining = Math.max(0, challenge.targetKm - sides.me.km);
  const perDay = kmPerDayNeeded(remaining, challenge.endDate);
  const opponentRemaining = Math.max(0, challenge.targetKm - sides.opponent.km);

  return (
    <motion.section data-tour="challenge-live" variants={rise} className="grid grid-cols-2 gap-3">
      <StatTile
        label={t('Do mety')}
        value={<KmCount value={remaining} delay={0.24} />}
        unit="km"
        hint={sides.opponent.hidden ? t('Rywal: postęp ukryty do końca') : t('Rywal: {km} km', { km: formatChallengeKm(opponentRemaining) })}
      />
      <StatTile
        label={t('Twoje tempo na metę')}
        value={perDay !== null ? <KmCount value={Math.round(perDay * 10) / 10} delay={0.28} /> : '—'}
        unit={perDay !== null ? t('km/dzień') : undefined}
        hint={perDay !== null ? t('przez {time}', { time: timeLeftLabel(challenge.endDate) }) : t('Ostatnia prosta!')}
      />
    </motion.section>
  );
}

const CONFETTI_COLORS = ['hsl(var(--food))', 'hsl(var(--lime))', 'hsl(var(--primary))', 'hsl(var(--run))'];

/** The trophy lands and throws confetti — once, when the win card shows. */
function WinBurst() {
  return (
    <div className="relative mx-auto mb-3 grid h-14 w-14 place-items-center">
      {Array.from({ length: 14 }, (_, i) => {
        const angle = (i / 14) * Math.PI * 2;
        const distance = 70 + (i % 3) * 22;
        return (
          <motion.span
            key={i}
            aria-hidden
            className="absolute h-2 w-1.5 rounded-[1px]"
            style={{ backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length] }}
            initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
            animate={{
              x: Math.cos(angle) * distance,
              y: Math.sin(angle) * distance + 24,
              scale: [0, 1, 1],
              opacity: [1, 1, 0],
              rotate: 240 + i * 30,
            }}
            transition={{ duration: 1.3, delay: 0.36 + (i % 4) * 0.03, ease: EASE_OUT }}
          />
        );
      })}
      <motion.span
        className="relative block"
        initial={{ scale: 0, rotate: -30 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ ...STAMP, delay: 0.32 }}
      >
        <Trophy className="h-10 w-10 text-gold" />
      </motion.span>
    </div>
  );
}

function ResultCard({
  challenge,
  sides,
  result,
  onRematch,
}: {
  challenge: ChallengeDetail;
  sides: ChallengeSides;
  result: 'win' | 'loss' | 'draw';
  onRematch: () => void;
}) {
  const opponentName = socialName(sides.opponent.user);
  const target = formatChallengeKm(challenge.targetKm);

  const title =
    result === 'win' ? t('Wygrywasz!') : result === 'draw' ? t('Remis') : t('Wygrywa {name}', { name: opponentName });
  const reason =
    challenge.outcome === 'forfeit'
      ? result === 'win'
        ? t('{name} poddał(a) wyzwanie.', { name: opponentName })
        : t('Wyzwanie zostało poddane.')
      : challenge.outcome === 'target'
        ? result === 'win'
          ? t('Pierwsza meta na {target} km — {date}.', {
              target,
              date: formatDate(new Date(sides.me.reachedAt ?? challenge.completedAt ?? challenge.endDate), 'd MMMM, HH:mm'),
            })
          : t('{name} przebiega {target} km przed Tobą.', { name: opponentName, target })
        : result === 'draw'
          ? t('Do terminu nikt nie dobiegł do celu, a wynik jest równy.')
          : result === 'win'
            ? t('Do terminu nikt nie dobiegł do celu — masz więcej kilometrów.')
            : t('Do terminu nikt nie dobiegł do celu — {name} ma więcej kilometrów.', { name: opponentName });

  return (
    <motion.section
      data-tour="challenge-result"
      variants={rise}
      className={cn(
        'relative overflow-hidden rounded-2xl p-5 text-center',
        'bg-card'
      )}
    >
      {result === 'win' && <WinBurst />}
      <p className="relative font-poster break-words pt-0.5 text-[2rem]">{title}</p>
      <p className="relative mx-auto mt-2 max-w-xs text-sm text-muted-foreground">{reason}</p>
      {result === 'win' && challenge.rewardPoints ? (
        <p className="mt-3 inline-flex rounded-full bg-gold px-3 py-1 text-sm font-bold text-black">
          +{plural(challenge.rewardPoints, 'FitCoin', 'FitCoiny', 'FitCoinów')}
        </p>
      ) : null}
      <Button variant="secondary" className="relative mt-4 w-full" onClick={onRematch}>
        <RotateCcw />
        {t('Rewanż')}
      </Button>
    </motion.section>
  );
}

function RunsList({ challenge, sides }: { challenge: ChallengeDetail; sides: ChallengeSides }) {
  const myId = sides.me.user.userId;

  return (
    <motion.section data-tour="challenge-runs" variants={rise}>
      <SectionHeader title={t('Biegi w wyzwaniu')} />
      {challenge.runs.length === 0 ? (
        <EmptyState
          icon={Footprints}
          title={t('Jeszcze nikt nie pobiegł')}
          description={t('Nagraj bieg w aplikacji albo dodaj go ręcznie. Kilometry doliczą się same.')}
          action={
            <Button asChild size="sm">
              <Link to="/athlete/running">{t('Biegnij')}</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">
          {challenge.runs.map((run, index) => {
            const isMine = run.userId === myId;
            const side = isMine ? sides.me : sides.opponent;
            return (
              <motion.li
                key={run.id}
                className="flex items-center gap-3 px-3.5 py-3"
                initial={{ opacity: 0, x: isMine ? -28 : 28 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={staggerDelay(index)}
              >
                <span className="rounded-full p-[2px]" style={{ backgroundColor: isMine ? ME_COLOR : OPPONENT_COLOR }}>
                  <SocialAvatar user={side.user} className="h-9 w-9 border-2 border-card" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {isMine ? t('Ty') : socialName(side.user)}
                    {run.title && <span className="font-normal text-muted-foreground"> · {run.title}</span>}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    <span className="inline-block first-letter:uppercase">
                      {formatDate(new Date(run.date), 'EEEE, d MMM · HH:mm')}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 num text-2xl">
                  +{formatChallengeKm(run.distanceKm)}
                  <span className="ml-0.5 font-body text-xs font-semibold text-muted-foreground">km</span>
                </span>
              </motion.li>
            );
          })}
        </ul>
      )}
    </motion.section>
  );
}
