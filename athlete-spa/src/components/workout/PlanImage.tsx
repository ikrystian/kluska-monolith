import { useEffect, useState, type ReactNode } from 'react';
import { ZoomIn } from 'lucide-react';
import { ImageLightbox } from '@/components/shared/ImageLightbox';
import { resolveMediaUrl } from '@/lib/api-client';
import { usePlayOnceMediaUrl } from '@/lib/gif';
import { gymPhotoForName, PHOTO_FOCUS } from '@/lib/photos';
import { resolveStoredImageUrl } from '@/lib/upload';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

/** Resolves a stored workout plan image path (`/upload-data/...` or URL) for `<img src>`. */
export function resolvePlanImageUrl(imageUrl?: string | null): string | undefined {
  if (!imageUrl) return undefined;
  const normalized = resolveStoredImageUrl(imageUrl);
  return normalized ? resolveMediaUrl(normalized) : undefined;
}

/** Square thumbnail for plan list rows, falling back to the provided icon when absent or broken. */
export function PlanImageThumb({
  imageUrl,
  fallback,
  className,
  playGifOnce = false,
}: {
  imageUrl?: string | null;
  fallback: ReactNode;
  className?: string;
  playGifOnce?: boolean;
}) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [imageUrl]);

  const src = resolvePlanImageUrl(imageUrl);
  const { resolvedSrc, isResolving } = usePlayOnceMediaUrl(src, playGifOnce);
  if (!src || broken) return <>{fallback}</>;
  if (isResolving || !resolvedSrc) {
    return <span aria-hidden="true" className={cn('h-10 w-10 shrink-0 rounded-xl bg-muted', className)} />;
  }

  return (
    <img
      src={resolvedSrc}
      alt=""
      loading="lazy"
      onError={() => setBroken(true)}
      className={cn('h-10 w-10 shrink-0 rounded-xl object-cover', className)}
    />
  );
}

/**
 * The plan's picture filling its whole parent (which must be `relative`), with
 * the scrim that keeps text on it readable. A plan without a picture, or with a
 * broken one, gets a gym photo, so a cover is never an empty box. `focus` is
 * the `object-position` for a picture without its own focus point.
 */
export function PlanCover({ imageUrl, planName, focus = '50% 50%' }: { imageUrl?: string | null; planName: string; focus?: string }) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [imageUrl]);

  const own = broken ? undefined : resolvePlanImageUrl(imageUrl);
  const { resolvedSrc, isResolving } = usePlayOnceMediaUrl(own, true);
  const src = own ? resolvedSrc : gymPhotoForName(planName);

  return (
    <>
      {isResolving || !src ? (
        <span aria-hidden className="absolute inset-0 animate-pulse bg-neutral-800" />
      ) : (
        <img
          src={src}
          alt=""
          aria-hidden
          loading="lazy"
          decoding="async"
          onError={() => own && setBroken(true)}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: PHOTO_FOCUS[src] ?? focus }}
        />
      )}
      <span aria-hidden className="photo-scrim absolute inset-0" />
    </>
  );
}

/**
 * Full-width workout plan image banner that opens in a full-screen lightbox on tap
 * so detailed plan graphics remain legible on mobile.
 */
export function PlanImageBanner({
  imageUrl,
  planName,
  className,
  playGifOnce = false,
}: {
  imageUrl?: string | null;
  planName: string;
  className?: string;
  playGifOnce?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    setBroken(false);
  }, [imageUrl]);

  const stored = imageUrl ? resolveStoredImageUrl(imageUrl) : '';
  const src = stored ? resolveMediaUrl(stored) : undefined;
  const { resolvedSrc, isResolving } = usePlayOnceMediaUrl(src, playGifOnce);
  if (!src || broken) return null;
  if (isResolving || !resolvedSrc) {
    return <div aria-hidden="true" className={cn('h-48 w-full animate-pulse bg-muted', className)} />;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setLightboxIndex(0)}
        aria-label={t('Powiększ zdjęcie planu')}
        className={cn('group relative block w-full overflow-hidden bg-muted text-left', className)}
      >
        <img
          src={resolvedSrc}
          alt={planName}
          loading="lazy"
          onError={() => setBroken(true)}
          className="h-48 w-full object-cover transition-transform duration-200 group-active:scale-[0.99]"
        />
        <span className="pointer-events-none absolute bottom-2.5 right-2.5 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm">
          <ZoomIn className="h-4 w-4" />
        </span>
      </button>
      <ImageLightbox
        images={[stored]}
        index={lightboxIndex}
        onIndexChange={setLightboxIndex}
        title={planName}
        playGifOnce={playGifOnce}
      />
    </>
  );
}
