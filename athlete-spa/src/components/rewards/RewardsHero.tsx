import { Link } from 'react-router-dom';
import { ChevronRight, Coins, Flame, Medal } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { pluralForm } from '@/lib/plural';
import { photos, PHOTO_FOCUS } from '@/lib/photos';
import { t } from '@/i18n';
import type { RewardsOverview } from '@/hooks/useRewards';
import { formatNumber, formatVolume } from './reward-meta';

function Counter({ icon: Icon, color, value, label }: { icon: LucideIcon; color: string; value: string; label: string }) {
  return (
    <div className="min-w-0 px-3 py-3 first:pl-0 last:pr-0">
      <p className="eyebrow flex items-center gap-1.5 truncate">
        <Icon className="h-3 w-3 shrink-0" style={{ color }} />
        <span className="truncate">{label}</span>
      </p>
      <p className="num mt-1 truncate text-[1.75rem]">{value}</p>
    </div>
  );
}

function Lifetime({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <div className="min-w-0">
      <p className="num text-[1.5rem]">
        {value}
        {unit && <span className="ml-1 font-body text-xs font-semibold text-muted-foreground">{unit}</span>}
      </p>
      <p className="mt-1 truncate text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

/**
 * Poziom, seria i dorobek „od początku” — to, za co aplikacja nagradza.
 * Poziom stoi na zdjęciu odpoczynku na bieżni: to, co już wybiegane.
 */
export function RewardsHero({ overview }: { overview: RewardsOverview }) {
  const { profile, stats } = overview;
  const xpPercent = profile.xpForNextLevel > 0 ? Math.min(100, (profile.currentXP / profile.xpForNextLevel) * 100) : 0;
  const xpLeft = Math.max(0, profile.xpForNextLevel - profile.currentXP);
  const volume = formatVolume(stats.totalVolumeKg);

  return (
    <section>
      <div className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
        <img
          src={photos.restTrack}
          alt=""
          aria-hidden
          className="absolute inset-0 -z-10 h-full w-full object-cover"
          style={{ objectPosition: PHOTO_FOCUS[photos.restTrack] }}
        />
        <span aria-hidden className="photo-scrim absolute inset-0 -z-10" />

        <div className="flex min-h-[17rem] flex-col justify-end px-5 pb-5 pt-14">
          <p className="eyebrow">{t('Cele i nagrody')}</p>
          <div className="mt-2 flex items-end justify-between gap-3">
            <p className="font-poster text-[4.5rem]">
              <span className="mr-2 align-top text-[0.3em] text-foreground/80">{t('Poziom')}</span>
              {profile.level}
            </p>
            <p className="pb-2 text-right text-[12px] tabular-nums text-foreground/80">
              <span className="num block text-[1.25rem] text-foreground">
                {formatNumber(profile.currentXP, 0)}
                <span className="text-foreground/60">/{formatNumber(profile.xpForNextLevel, 0)}</span>
              </span>
              XP
            </p>
          </div>
          <div
            className="mt-3 h-1 bg-white/20"
            role="progressbar"
            aria-label={t('Postęp poziomu')}
            aria-valuenow={Math.round(xpPercent)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full bg-primary transition-[width] duration-300" style={{ width: `${xpPercent}%` }} />
          </div>
          <p className="font-deck mt-2 text-[1rem] text-foreground/80">
            {t('{xp} XP do poziomu {level}', { xp: formatNumber(xpLeft, 0), level: profile.level + 1 })}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 divide-x divide-border border-b border-border">
        <Counter
          icon={Flame}
          color="hsl(var(--primary))"
          value={String(profile.streakDays)}
          label={t('{days} serii', { days: pluralForm(profile.streakDays, 'dzień', 'dni', 'dni') })}
        />
        <Counter
          icon={Medal}
          color="hsl(var(--social))"
          value={`${profile.achievementCount}/${profile.achievementTotal}`}
          label={t('Osiągnięcia')}
        />
        <Counter icon={Coins} color="hsl(var(--food))" value={formatNumber(profile.currentFitCoins, 0)} label="FitCoins" />
      </div>

      <div className="pt-3.5">
        <p className="eyebrow">{t('Twój dorobek')}</p>
        <div className="mt-2 grid grid-cols-3 gap-3">
          <Lifetime value={volume.value} unit={volume.unit} label={t('Podniesione')} />
          <Lifetime value={formatNumber(stats.workoutCount, 0)} label={t('Treningi')} />
          <Lifetime value={formatNumber(stats.prCount, 0)} label={t('Rekordy')} />
        </div>
      </div>

      <Link
        to="/athlete/goals?tab=rewards"
        replace
        className="row-tap mt-3 flex items-center justify-between border-y border-border py-3 text-sm font-semibold"
      >
        {t('Wymień FitCoins na nagrody i zobacz ranking')}
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </Link>
    </section>
  );
}
