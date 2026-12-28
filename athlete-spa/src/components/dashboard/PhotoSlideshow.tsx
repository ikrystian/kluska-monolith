import { useEffect, useRef, useState } from 'react';
import { PHOTO_FOCUS } from '@/lib/photos';

const SLIDE_MS = 7000;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Photos filling the parent, slowly cross-fading one into the next. A single
 * photo, or a user who prefers reduced motion, gets a still picture.
 *
 * Only the photos shown so far and the next one are mounted, so opening the
 * screen does not download the whole set.
 */
export function PhotoSlideshow({ photos }: { photos: readonly string[] }) {
  const [step, setStep] = useState(0);
  const nextRef = useRef<HTMLImageElement>(null);
  const count = photos.length;
  const animated = count > 1 && !reducedMotion();

  useEffect(() => {
    if (!animated) return;
    const timer = setInterval(() => {
      const next = nextRef.current;
      // Stay on the current photo until the next one is ready (slow network, offline).
      if (!document.hidden && next?.complete && next.naturalWidth > 0) setStep(s => s + 1);
    }, SLIDE_MS);
    return () => clearInterval(timer);
  }, [animated]);

  const current = step % count;
  const previous = step > 0 ? (step - 1) % count : -1;
  const next = (step + 1) % count;

  return (
    <div aria-hidden className="absolute inset-0 isolate">
      {photos.slice(0, animated ? step + 2 : 1).map((src, i) => (
        <img
          key={src}
          ref={animated && i === next ? nextRef : undefined}
          src={src}
          alt=""
          // The new photo fades in over the previous one, which stays opaque underneath: no dark dip halfway.
          className={`absolute inset-0 h-full w-full object-cover ${
            i === current ? 'z-20 opacity-100 transition-opacity duration-[2000ms] ease-in-out' : i === previous ? 'z-10 opacity-100' : 'opacity-0'
          }`}
          style={{ objectPosition: PHOTO_FOCUS[src] ?? '50% 40%' }}
        />
      ))}
    </div>
  );
}
