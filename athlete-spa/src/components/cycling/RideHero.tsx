import { PhotoBackdrop } from '@/components/ui/photo-banner';
import type { CyclingSession } from '@/lib/types';
import { photos } from '@/lib/photos';
import { formatDate, formatDecimal, t } from '@/i18n';
import { RIDE_TYPE_LABEL, formatRideClock, rideSpeed, speedValue } from './cycling-format';

/** Photo per ride type; the frame keeps the rider above the text. */
const HERO_PHOTO = {
  stationary: { src: photos.ride, focus: '50% 80%' },
  outdoor: { src: photos.ridePov, focus: '50% 45%' },
} as const;

function HeroStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="min-w-0">
      <dt className="eyebrow truncate">{label}</dt>
      <dd className="num mt-1.5 text-[2rem]">
        {value}
        {unit && <span className="font-body ml-1 text-xs font-semibold text-muted-foreground">{unit}</span>}
      </dd>
    </div>
  );
}

/**
 * Opens a ride the way `RunHero` opens a run: photo, date, the distance as the
 * headline with time and speed under it. Without a distance the time leads.
 */
export function RideHero({ session }: { session: CyclingSession }) {
  const rideType = session.rideType ?? 'stationary';
  const photo = HERO_PHOTO[rideType];
  const speed = rideSpeed(session);

  return (
    <section className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
      <PhotoBackdrop src={photo.src} focus={photo.focus} eager />
      <div className="flex min-h-[27rem] flex-col justify-end px-5 pb-6 pt-16">
        <p className="mb-3 self-start rounded-full bg-ride px-2.5 py-1 text-xs font-bold text-white dark:text-lime-foreground">
          {RIDE_TYPE_LABEL[rideType]}
        </p>
        <p className="eyebrow">{formatDate(new Date(session.date), 'EEEE, d MMMM yyyy, HH:mm')}</p>
        <h2 className="font-poster mt-3 text-[6rem]">
          {session.distance ? (
            <>
              {formatDecimal(session.distance, 2)}
              <span className="ml-2 text-[2rem]">km</span>
            </>
          ) : (
            formatRideClock(session.duration)
          )}
        </h2>
        {(session.distance || speed) && (
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-white/25 pt-4">
            {session.distance ? <HeroStat label={t('Czas')} value={formatRideClock(session.duration)} /> : null}
            {speed ? <HeroStat label={t('Śr. prędkość')} value={speedValue(speed)} unit="km/h" /> : null}
          </dl>
        )}
      </div>
    </section>
  );
}
