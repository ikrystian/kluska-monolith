import { GroupHeader, SectionHeader } from '@/components/ui/section';
import { RARITY, rarityOf, rewardIcon, tint } from '@/components/rewards/reward-meta';
import type { Rarity } from '@/hooks/useRewards';
import { resolveMediaUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { t, tv } from '@/i18n';
import type { AthleteProfileData } from './AthleteProfileSections';

type AchievementBadge = NonNullable<AthleteProfileData['gamification']['achievementBadges']>[number];

/** Medals under the featured one on the profile: two full rows on a phone, one on a tablet. */
const PREVIEW_MEDALS = 6;

const RARITY_ORDER: Rarity[] = ['legendary', 'epic', 'rare', 'common'];

/** Rarest group first, the newest first inside it. The backend keeps unlock order, so the newest are last. */
function groupByRarity(badges: AchievementBadge[]) {
  const newestFirst = [...badges].reverse();
  return RARITY_ORDER.map(key => {
    const rarity = RARITY[key];
    return { key, rarity, badges: newestFirst.filter(badge => rarityOf(badge.rarity) === rarity) };
  }).filter(group => group.badges.length > 0);
}

/** A coin with a metal rim in the colour of its rarity; the badge's own artwork fills the middle. */
function Medal({ badge, featured }: { badge: AchievementBadge; featured?: boolean }) {
  const Icon = rewardIcon(badge.icon);
  const { color } = rarityOf(badge.rarity);

  return (
    <span
      aria-hidden
      className={cn('block shrink-0 rounded-full', featured ? 'h-[6.5rem] w-[6.5rem] p-[5px]' : 'h-[4.5rem] w-[4.5rem] p-[3px]')}
      style={{
        background: `linear-gradient(145deg, color-mix(in srgb, ${color} 50%, white), ${color} 45%, color-mix(in srgb, ${color} 55%, black))`,
        boxShadow: featured ? `0 10px 36px ${tint(color, 35)}` : undefined,
      }}
    >
      <span
        className="grid h-full w-full place-items-center overflow-hidden rounded-full"
        style={{ background: `color-mix(in srgb, ${color} 16%, hsl(var(--card)))`, color }}
      >
        {badge.iconUrl ? (
          <img src={resolveMediaUrl(badge.iconUrl)} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <Icon className={featured ? 'h-12 w-12' : 'h-7 w-7'} strokeWidth={1.75} />
        )}
      </span>
    </span>
  );
}

/** `preview` names the rarity of each medal; one or two of them stand beside their names, as they would not fill a row. */
function MedalGrid({ badges, preview }: { badges: AchievementBadge[]; preview?: boolean }) {
  const beside = preview && badges.length < 3;
  return (
    <ul className={cn('stagger-rise grid gap-x-3 gap-y-5', beside ? 'grid-cols-2' : 'grid-cols-3 md:grid-cols-6')}>
      {badges.map(badge => {
        const rarity = rarityOf(badge.rarity);
        return (
          <li key={badge.id} className={cn('flex min-w-0 items-center', beside ? 'gap-3' : 'flex-col gap-2.5 text-center')}>
            <Medal badge={badge} />
            <div className="w-full min-w-0">
              <p className="line-clamp-2 text-balance hyphens-auto break-words text-[13px] font-semibold leading-tight">{tv(badge.name)}</p>
              {preview && (
                <p className="mt-1 text-[11px] font-semibold" style={{ color: rarity.color }}>
                  {rarity.label}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** How many achievements of each rarity; says nothing new when they are all alike. */
function RarityTally({ groups }: { groups: ReturnType<typeof groupByRarity> }) {
  if (groups.length < 2) return null;
  return (
    <div className="relative px-5 pb-5">
      <div aria-hidden className="flex h-1.5 gap-[3px]">
        {groups.map(({ key, rarity, badges }) => (
          <span key={key} className="min-w-1.5 rounded-full" style={{ flex: `${badges.length} 1 0`, background: rarity.color }} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-4">
        {groups.map(({ key, rarity, badges }) => (
          <li key={key} className="flex flex-col gap-1">
            <span className="num text-xl" style={{ color: rarity.color }}>
              {badges.length}
            </span>
            <span className="text-[11px] font-medium leading-none text-muted-foreground">{rarity.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The rarest achievement leads as one big medal, the others follow without
 * tiles. With `moreHref` only the first ones are shown and the header links to
 * the rest; without it every achievement is here.
 */
export function AchievementsSection({ badges, moreHref }: { badges: AchievementBadge[]; moreHref?: string }) {
  if (badges.length === 0) return null;
  const groups = groupByRarity(badges);
  const [featured, ...others] = groups.flatMap(group => group.badges);
  const medals = moreHref ? others.slice(0, PREVIEW_MEDALS) : others;
  const rarity = rarityOf(featured.rarity);

  return (
    <section>
      <SectionHeader title={t('Osiągnięcia')} count={badges.length} href={medals.length < others.length ? moreHref : undefined} />

      <div className="relative isolate overflow-hidden rounded-2xl bg-card">
        <div
          aria-hidden
          className="absolute inset-0 -z-10"
          style={{ background: `radial-gradient(circle at 84% 30%, ${tint(rarity.color, 24)}, transparent 62%)` }}
        />
        <div className="flex items-center gap-4 p-5">
          <div className="min-w-0 flex-1">
            <p className="eyebrow" style={{ color: rarity.color }}>
              {rarity.label}
            </p>
            <p className="font-poster mt-2 hyphens-auto break-words text-[2rem] leading-[0.98]">{tv(featured.name)}</p>
          </div>
          <Medal badge={featured} featured />
        </div>
        <RarityTally groups={groups} />
      </div>

      {medals.length > 0 && (
        <div className="mt-5">
          <MedalGrid badges={medals} preview />
        </div>
      )}
    </section>
  );
}

/** Every achievement, one group per rarity. */
export function AchievementsByRarity({ badges }: { badges: AchievementBadge[] }) {
  return (
    <div className="space-y-7">
      {groupByRarity(badges).map(group => (
        <section key={group.key}>
          <GroupHeader
            className="mb-4 border-t border-border pt-3"
            title={<span style={{ color: group.rarity.color }}>{group.rarity.label}</span>}
            summary={group.badges.length}
          />
          <MedalGrid badges={group.badges} />
        </section>
      ))}
    </div>
  );
}
