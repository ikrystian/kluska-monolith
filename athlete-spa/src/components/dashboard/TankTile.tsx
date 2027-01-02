import { useId, type ReactNode } from 'react';
import { ComparisonNumber, ComparisonTile, SUMMARY_COLORS, fmtNumber } from '@/components/dashboard/summary-visuals';
import { pluralForm, t, tx } from '@/i18n';

/** Combat weight of a T-55 main battle tank. */
const T55_TONS = 36;

/** Road wheels, rear to front. The wider gap before the first one is what tells a T-55 from a T-62. */
const ROAD_WHEELS_X = [62, 94, 126, 158, 197];
const TRACK_PATH =
  'M26 58 H222 Q236 58 236 70 Q236 78 229 83 L208 98 Q204 100 199 100 H58 Q52 100 48 98 L18 83 Q12 78 12 71 Q12 58 26 58 Z';

/** Lifted tonnage expressed in T-55 tanks. */
const tonsToTanks = (tons: number) => tons / T55_TONS;

/** Rounds down, so a tank is never announced before it has been lifted in full. */
function floorTanks(count: number): number {
  return count >= 10 ? Math.floor(count) : Math.floor(count * 10) / 10;
}

/** "2 czołgi T-55", "1,5 czołgu T-55", "< 0,1 czołgu T-55", with the number on its own line. */
function TanksHeadline({ count }: { count: number }) {
  const shown = floorTanks(count);
  const number = (text: string): ReactNode => <ComparisonNumber>{text}</ComparisonNumber>;

  let content: ReactNode;
  if (count > 0 && shown === 0) {
    content = tx('{count} czołgu T-55', { count: number(`< ${fmtNumber(0.1, 1)}`) });
  } else if (!Number.isInteger(shown)) {
    // Fractions take the genitive singular in Polish, so they get their own text.
    content = tx('{count} czołgu T-55', { count: number(fmtNumber(shown, 1)) });
  } else {
    content = (
      <>
        {number(fmtNumber(shown))} {pluralForm(shown, 'czołg T-55', 'czołgi T-55', 'czołgów T-55')}
      </>
    );
  }
  return <>{content}</>;
}

/**
 * Side view of a T-55, facing right, in one colour (`currentColor`). Seams,
 * wheels and hatches are cut out with a mask, so the card shows through them.
 */
function Tank({ className }: { className?: string }) {
  const maskId = useId();
  return (
    <svg viewBox="0 0 340 102" className={className} aria-hidden>
      <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="340" height="102">
        <rect width="340" height="102" fill="white" />
        {/* the hull side behind the wheels is dimmer than the wheels */}
        <path d="M27 63 H221 Q231 63 231 71 Q231 76 226 80 L205 95 H52 L22 80 Q17 76 17 71 Q17 63 27 63 Z" fill="#555" />
        {ROAD_WHEELS_X.map(cx => (
          <g key={cx}>
            <circle cx={cx} cy="82" r="15" fill="black" />
            <circle cx={cx} cy="82" r="13" fill="white" />
            <circle cx={cx} cy="82" r="8" fill="none" stroke="black" strokeWidth="1.5" />
            <circle cx={cx} cy="82" r="2.5" fill="black" />
          </g>
        ))}
        {/* drive sprocket and idler */}
        {[28, 220].map(cx => (
          <g key={cx}>
            <circle cx={cx} cy="72" r="10.5" fill="black" />
            <circle cx={cx} cy="72" r="8.5" fill="white" />
            <circle cx={cx} cy="72" r="3" fill="black" />
          </g>
        ))}
        {/* seams: fender, stowage boxes, turret ring, mantlet, fume extractor */}
        <g stroke="black" strokeWidth="1.5" fill="none">
          <path d="M4 57.25 H244" />
          <path d="M12 52.5 H232" />
          <path d="M34 44 V52 M66 44 V52 M88 46 V52 M188 44 V52" />
          <path d="M88 44.75 H184" />
          <path d="M170 24 Q165 33 169 44" />
          <path d="M311 26 V38" />
          <path d="M108 20.25 H132" />
        </g>
      </mask>
      <g mask={`url(#${maskId})`} fill="currentColor">
        <path d={TRACK_PATH} />
        {/* fenders and hull */}
        <path d="M2 57 V54 Q2 52 5 52 L12 44 H190 L238 52 Q246 53 246 58 Z" />
        {/* rear fuel drum */}
        <circle cx="10" cy="40" r="7" />
        {/* turret, cupola, aerial */}
        <path d="M90 45 C90 31 103 20 124 19 H148 C166 21 178 31 180 45 Z" />
        <rect x="110" y="13" width="20" height="8" rx="3" />
        <path d="M103 27 L95 1 L96.5 0.5 L106 25 Z" />
        {/* searchlight */}
        <rect x="158" y="15" width="10" height="9" rx="3" />
        {/* gun with the fume extractor at the muzzle */}
        <path d="M172 28 L316 30 V35 L174 38 Z" />
        <rect x="311" y="28" width="26" height="9" rx="3" />
      </g>
    </svg>
  );
}

/** The tank being lifted now: a silhouette that gets its colour from the rear up to `fill` (0–1). */
function TankInProgress({ fill }: { fill: number }) {
  return (
    <div className="relative w-full border-b border-foreground/20">
      <Tank className="block w-full opacity-15" />
      <div
        className="absolute inset-0 transition-[clip-path] duration-300 ease-out motion-reduce:transition-none"
        style={{ clipPath: `inset(0 ${(1 - fill) * 100}% 0 0)`, color: SUMMARY_COLORS.strength }}
      >
        <Tank className="block w-full" />
      </div>
    </div>
  );
}

/** The tonnage lifted in the period, counted in tanks. */
export function TankTile({ tons, isLoading }: { tons: number; isLoading: boolean }) {
  const count = tonsToTanks(tons);
  const whole = Math.floor(count);
  const fill = count - whole;
  // Rounded up: "0 t left" would contradict a tank that is not full yet.
  const missing = fmtNumber(Math.ceil((1 - fill) * T55_TONS * 10) / 10, 1);

  return (
    <ComparisonTile
      isLoading={isLoading}
      art={<TankInProgress fill={isLoading ? 0 : fill} />}
      headline={<TanksHeadline count={count} />}
      note={whole > 0 ? t('Do kolejnego czołgu brakuje {tons} t', { tons: missing }) : t('Do pierwszego czołgu brakuje {tons} t', { tons: missing })}
    />
  );
}
