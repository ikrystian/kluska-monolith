import { useId } from 'react';
import { SUMMARY_COLORS, fmtNumber } from '@/components/dashboard/summary-visuals';
import { Skeleton } from '@/components/ui/skeleton';
import { pluralForm, t } from '@/i18n';

/** Combat weight of a T-55 main battle tank. */
const T55_TONS = 36;
const MAX_TANK_ICONS = 10;
const ROAD_WHEELS_X = [10, 18, 26, 34, 42];

/** Lifted tonnage expressed in T-55 tanks. */
export const tonsToTanks = (tons: number) => tons / T55_TONS;

/** "2 czołgi T-55", "1,5 czołgu T-55", "< 0,1 czołgu T-55". */
function tanksLabel(count: number): string {
  const rounded = count >= 10 ? Math.round(count) : Math.round(count * 10) / 10;
  if (count > 0 && rounded === 0) return t('{count} czołgu T-55', { count: `< ${fmtNumber(0.1, 1)}` });
  // Fractions take the genitive singular in Polish, so they get their own text.
  if (!Number.isInteger(rounded)) return t('{count} czołgu T-55', { count: fmtNumber(rounded, 1) });
  return `${fmtNumber(rounded)} ${pluralForm(rounded, 'czołg T-55', 'czołgi T-55', 'czołgów T-55')}`;
}

/** Side silhouette of a T-55: tracks, hull, dome turret, long gun. */
function TankShape() {
  return (
    <>
      <rect x="3" y="21" width="46" height="9" rx="4.5" />
      <path d="M2 21 L8 15 H47 L52 21 Z" />
      <path d="M17 15 C18 8.5 23 7 29 7 C35 7 38.5 9 39.5 15 Z" />
      <rect x="37" y="9.3" width="25" height="2.4" rx="1" />
    </>
  );
}

/** One tank, coloured from the left up to `fill` (0–1). */
function TankIcon({ fill }: { fill: number }) {
  const clipId = useId();
  return (
    <svg viewBox="0 0 64 32" className="h-6 w-12" aria-hidden>
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="0" width={64 * fill} height="32" />
        </clipPath>
      </defs>
      <g className="fill-foreground/10">
        <TankShape />
      </g>
      <g clipPath={`url(#${clipId})`} style={{ fill: SUMMARY_COLORS.strength }}>
        <TankShape />
      </g>
      {ROAD_WHEELS_X.map(cx => (
        <circle key={cx} cx={cx} cy="25.5" r="2.6" className="fill-card" />
      ))}
    </svg>
  );
}

/** Row of tanks, the last one partly filled; whole tanks past the limit become "+N". */
function TankRow({ count }: { count: number }) {
  const whole = Math.floor(count);
  const overflow = whole - MAX_TANK_ICONS;

  return (
    <div
      className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-1.5"
      role="img"
      aria-label={t('{count} czołgu T-55', { count: fmtNumber(count, 1) })}
    >
      {Array.from({ length: Math.min(whole + 1, MAX_TANK_ICONS) }, (_, i) => (
        <TankIcon key={i} fill={Math.min(1, count - i)} />
      ))}
      {overflow > 0 && (
        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-bold tabular-nums">+{fmtNumber(overflow)}</span>
      )}
    </div>
  );
}

/** "Ciężka artyleria": the tonnage lifted in the period, counted in tanks. */
export function TankCard({ tons, isLoading }: { tons: number; isLoading: boolean }) {
  const count = tonsToTanks(tons);

  return (
    <div className="rounded-2xl bg-card p-4">
      <p className="eyebrow">{t('Ciężka artyleria')}</p>
      {isLoading ? (
        <Skeleton className="mt-2 h-7 w-40" />
      ) : (
        <p className="mt-1.5 font-headline text-xl font-bold leading-tight tracking-tight">{tanksLabel(count)}</p>
      )}
      <TankRow count={count} />
      <p className="mt-2 text-xs text-muted-foreground">
        {t('{tons} t podniesione · 1 T-55 waży ok. {weight} t', { tons: fmtNumber(tons, 1), weight: T55_TONS })}
      </p>
    </div>
  );
}
