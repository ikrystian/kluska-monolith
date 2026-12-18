import type { ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ChevronRight, Coins, Flame, MapPin, Medal, Pencil } from 'lucide-react';
import { Facebook, Instagram, Twitter } from '@/components/ui/social-icons';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { useGamificationProfile } from '@/hooks/useGamification';
import { useUser } from '@/lib/db-hooks';
import { resolveMediaUrl } from '@/lib/api-client';
import { placeholderImages } from '@/lib/placeholder-images';
import { haptic } from '@/lib/haptics';
import { pluralForm } from '@/lib/plural';
import { fmtNumber } from '@/components/dashboard/summary-visuals';
import { t } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { cn } from '@/lib/utils';
import { AvatarWinterBeanie, CardCornerSnow, CardFrostHighlight, SnowflakeMark } from '@/components/winter/WinterAccents';
import { photos } from '@/lib/photos';

const ROLE_LABELS: Record<string, string> = {
  athlete: t('Sportowiec'),
  trainer: t('Trener'),
  admin: t('Administrator'),
};

const getInitials = (name: string | null | undefined) =>
  name
    ? name
      .split(' ')
      .filter(Boolean)
      .map(n => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()
    : 'U';

/** One counter under the athlete card; all three open achievements. */
function StatTile({
  icon: Icon,
  color,
  value,
  label,
  isLoading,
  href,
  snow,
}: {
  href: string;
  icon: ComponentType<{ className?: string }>;
  color: string;
  value: number;
  label: string;
  isLoading: boolean;
  snow?: boolean;
}) {
  return (
    <Link to={href} onClick={() => haptic('tap')} className="row-tap relative flex min-w-0 flex-col py-3.5 pl-3 first:pl-0">
      {snow && <CardFrostHighlight />}
      <span className="eyebrow flex items-center gap-1.5 truncate">
        <span style={{ color }}><Icon className="h-3.5 w-3.5" /></span>
        <span className="truncate">{label}</span>
      </span>
      {isLoading ? <Skeleton className="mt-2 h-8 w-12" /> : <span className="num mt-1.5 text-[2.25rem]">{fmtNumber(value)}</span>}
    </Link>
  );
}

/**
 * Top of the "Ty" tab — the athlete card: photo, level with the XP bar toward
 * the next one, and tiles for streak, coins and badges that open achievements.
 */
export function ProfileHero({ onEditProfile, onEditAvatar }: { onEditProfile: () => void; onEditAvatar: () => void }) {
  const { user } = useUser();
  const { userProfile, isLoading } = useUserProfile();
  const { stats, isLoading: statsLoading } = useGamificationProfile();
  const snow = useSnow();

  const fallbackAvatar = placeholderImages.find(img => img.id === 'avatar-male');
  const avatarSrc = userProfile?.avatarUrl ? resolveMediaUrl(userProfile.avatarUrl) : fallbackAvatar?.imageUrl;
  const level = stats?.level ?? 1;
  const xpPercent = stats && stats.xpForNextLevel > 0 ? Math.min(100, (stats.currentXP / stats.xpForNextLevel) * 100) : 0;
  const xpLeft = stats ? Math.max(0, stats.xpForNextLevel - stats.currentXP) : 0;
  const streak = stats?.streaks.workout ?? 0;
  const badges = stats?.achievementCount ?? 0;

  const socialLinks = [
    { href: userProfile?.socialLinks?.instagram, icon: Instagram, label: 'Instagram' },
    { href: userProfile?.socialLinks?.facebook, icon: Facebook, label: 'Facebook' },
    { href: userProfile?.socialLinks?.twitter, icon: Twitter, label: 'Twitter / X' },
  ].filter((l): l is { href: string; icon: typeof Instagram; label: string } => Boolean(l.href));

  const role = user?.isGuest ? t('Gość') : ROLE_LABELS[userProfile?.role ?? ''] ?? t('Sportowiec');
  const statsPending = statsLoading && !stats;

  return (
    <section>
      <div className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
        <img
          src={photos.chalkDark}
          alt=""
          aria-hidden
          className="absolute inset-0 -z-10 h-full w-full object-cover"
          style={{ objectPosition: '50% 40%' }}
        />
        <span aria-hidden className="photo-scrim absolute inset-0 -z-10" />
        {snow && (
          <>
            <CardFrostHighlight />
            <CardCornerSnow className="absolute left-0 top-0 w-24 opacity-90" />
            <SnowflakeMark className="absolute -right-6 -top-6 h-32 w-32 text-white/10" />
          </>
        )}

        <div className="flex min-h-[19rem] flex-col justify-end px-5 pb-5 pt-14">
          <div className="flex items-end gap-4">
            <div className="relative shrink-0">
              <Avatar className={cn('h-[88px] w-[88px] rounded-xl ring-2 ring-white/80', snow && 'ring-sky-200/70')}>
                {avatarSrc && <AvatarImage src={avatarSrc} alt={t('Awatar użytkownika')} className="object-cover" />}
                <AvatarFallback className="rounded-xl bg-neutral-800 font-display text-3xl font-bold text-white">
                  {isLoading ? '' : getInitials(userProfile?.name)}
                </AvatarFallback>
              </Avatar>
              {snow && <AvatarWinterBeanie className="absolute -left-1.5 -top-3.5 h-9 w-12 -rotate-12" />}
              <button
                type="button"
                onClick={onEditAvatar}
                aria-label={t('Zmień zdjęcie profilowe')}
                className="absolute -bottom-2 -right-2 grid h-8 w-8 place-items-center rounded-md bg-white text-neutral-900 transition-transform active:scale-90"
              >
                <Camera className="h-4 w-4" />
              </button>
            </div>
            <div className="min-w-0 flex-1 pb-1">
              {isLoading && !userProfile ? (
                <Skeleton className="h-4 w-28" />
              ) : (
                <p className="eyebrow flex min-w-0 items-center gap-1.5">
                  <span className="shrink-0">{role}</span>
                  {userProfile?.location && (
                    <>
                      <span aria-hidden>·</span>
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{userProfile.location}</span>
                    </>
                  )}
                </p>
              )}
              <p className="font-poster mt-1.5 truncate text-[2.75rem]">{userProfile?.name || t('Ty')}</p>
            </div>
          </div>

          <Link
            to="/athlete/goals"
            onClick={() => haptic('tap')}
            aria-label={t('Poziom {level}. Do następnego brakuje {xp} XP', { level, xp: xpLeft })}
            className="relative mt-5 block border-t border-white/25 pt-3"
          >
            <div className="flex items-baseline justify-between gap-3">
              <p className="flex items-baseline gap-2">
                <span className="eyebrow">{t('Poziom')}</span>
                <span className="num text-[2rem] text-lime">{statsPending ? '–' : level}</span>
              </p>
              <span className="flex items-center gap-0.5 text-xs font-semibold tabular-nums">
                {statsPending ? ' ' : t('{xp} XP do poziomu {level}', { xp: fmtNumber(xpLeft), level: level + 1 })}
                <ChevronRight className="h-3.5 w-3.5 opacity-70" />
              </span>
            </div>
            <div className="mt-2 h-[3px] overflow-hidden bg-white/20">
              <div
                className="h-full bg-lime transition-[width] duration-1000 ease-out"
                style={{ width: `${Math.max(xpPercent, xpPercent > 0 ? 3 : 0)}%` }}
              />
            </div>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-3 divide-x divide-border border-b border-border">
        <StatTile href="/athlete/goals" icon={Flame} color="hsl(var(--primary))" value={streak} label={pluralForm(streak, 'dzień serii', 'dni serii', 'dni serii')} isLoading={statsPending} snow={snow} />
        <StatTile href="/athlete/goals?tab=rewards" icon={Coins} color="hsl(var(--food))" value={stats?.currentFitCoins ?? 0} label="FitCoins" isLoading={statsPending} snow={snow} />
        <StatTile href="/athlete/goals?tab=achievements" icon={Medal} color="hsl(var(--social))" value={badges} label={pluralForm(badges, 'odznaka', 'odznaki', 'odznak')} isLoading={statsPending} snow={snow} />
      </div>

      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          onClick={onEditProfile}
          disabled={!userProfile}
          className="pressable inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-md border border-foreground/25 px-4 text-sm font-semibold disabled:opacity-50"
        >
          <Pencil className="h-3.5 w-3.5" />
          {t('Edytuj profil')}
        </button>
        {socialLinks.map(({ href, icon: Icon, label }) => (
          <a
            key={label}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label}
            className="pressable grid h-11 w-11 shrink-0 place-items-center rounded-md border border-foreground/25"
          >
            <Icon className="h-4 w-4" />
          </a>
        ))}
      </div>
    </section>
  );
}
