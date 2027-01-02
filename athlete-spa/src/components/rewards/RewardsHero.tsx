import { Link } from 'react-router-dom';
import { Coins, Flame, Medal } from '@/components/icons';
import { pluralForm } from '@/lib/plural';
import { photos } from '@/lib/photos';
import { t } from '@/i18n';
import type { RewardsOverview } from '@/hooks/useRewards';
import { formatNumber, formatVolume } from './reward-meta';
import { Stat, StatRow } from '@/components/ui/stat';
import { PhotoBackdrop } from '@/components/ui/photo-banner';
import { RowChevron } from '@/components/ui/pill';
import { Progress } from '@/components/ui/progress';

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
        <PhotoBackdrop src={photos.restTrack} eager />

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
          <Progress size="sm" className="mt-3" indicatorClassName="bg-lime" value={xpPercent} aria-label={t('Postęp poziomu')} />
          <p className="font-deck mt-2 text-[1rem] text-foreground/80">
            {t('{xp} XP do poziomu {level}', { xp: formatNumber(xpLeft, 0), level: profile.level + 1 })}
          </p>
        </div>
      </div>

      <StatRow
        className="border-t-0"
        items={[
          {
            icon: Flame,
            color: 'hsl(var(--primary))',
            value: profile.streakDays,
            label: t('{days} serii', { days: pluralForm(profile.streakDays, 'dzień', 'dni', 'dni') }),
          },
          {
            icon: Medal,
            color: 'hsl(var(--social))',
            value: `${profile.achievementCount}/${profile.achievementTotal}`,
            label: t('Osiągnięcia'),
          },
          { icon: Coins, color: 'hsl(var(--food))', value: formatNumber(profile.currentFitCoins, 0), label: t('FitCoiny') },
        ]}
      />

      <div className="pt-3.5">
        <p className="eyebrow">{t('Twój dorobek')}</p>
        <div className="mt-2 grid grid-cols-3 gap-3">
          <Stat size="sm" value={volume.value} unit={volume.unit} label={t('Objętość')} />
          <Stat size="sm" value={formatNumber(stats.trainingCount ?? stats.workoutCount + stats.runCount, 0)} label={t('Treningi')} />
          <Stat size="sm" value={formatNumber(stats.prCount, 0)} label={t('Rekordy')} />
        </div>
      </div>

      <Link
        to="/athlete/goals?tab=rewards"
        replace
        className="row-tap mt-3 flex items-center justify-between border-y border-border py-3 text-sm font-semibold"
      >
        {t('Wymień FitCoiny na nagrody i zobacz ranking')}
        <RowChevron />
      </Link>
    </section>
  );
}
