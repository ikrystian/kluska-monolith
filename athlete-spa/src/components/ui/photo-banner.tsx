import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { PHOTO_FOCUS } from '@/lib/photos';

/**
 * Samo tło okładki: zdjęcie w dobrym kadrze i przyciemnienie. Rodzic dostaje
 * klasy `on-photo relative isolate overflow-hidden bg-neutral-900`.
 */
export function PhotoBackdrop({
  src,
  soft,
  eager,
  focus,
  className,
}: {
  src: string;
  soft?: boolean;
  /** Zdjęcie widoczne od razu po wejściu na ekran. */
  eager?: boolean;
  /** Kadr inny niż domyślny dla zdjęcia (`object-position`). */
  focus?: string;
  className?: string;
}) {
  return (
    <>
      <img
        src={src}
        alt=""
        aria-hidden
        loading={eager ? undefined : 'lazy'}
        decoding="async"
        className={cn('absolute inset-0 -z-10 h-full w-full object-cover', className)}
        style={{ objectPosition: focus ?? PHOTO_FOCUS[src] ?? '50% 50%' }}
      />
      <span aria-hidden className={cn('absolute inset-0 -z-10', soft ? 'photo-scrim-soft' : 'photo-scrim')} />
    </>
  );
}

interface PhotoBannerProps {
  src: string;
  /** Mała, szeroka etykieta nad tytułem: data, dział, licznik. */
  eyebrow?: ReactNode;
  title?: ReactNode;
  /** Lead pod tytułem, szeryfową kursywą. */
  deck?: ReactNode;
  children?: ReactNode;
  /** Na całą szerokość ekranu, bez zaokrągleń: otwiera ekran. */
  bleed?: boolean;
  /** Prawy górny róg: licznik, przycisk zamknięcia. */
  corner?: ReactNode;
  to?: string;
  state?: unknown;
  className?: string;
  titleClassName?: string;
  /** Wysokość zdjęcia; domyślnie proporcja 4:5 przy bleed, 16:10 w treści. */
  heightClassName?: string;
  soft?: boolean;
}

/**
 * Zdjęcie z tekstem na nim, jak okładka działu w magazynie. Tekst zawsze jasny
 * (`.on-photo`), bo przyciemnienie należy do zdjęcia, nie do motywu.
 */
export function PhotoBanner({
  src,
  eyebrow,
  title,
  deck,
  children,
  bleed,
  corner,
  to,
  state,
  className,
  titleClassName,
  heightClassName,
  soft,
}: PhotoBannerProps) {
  const body = (
    <>
      <PhotoBackdrop src={src} soft={soft} />
      {corner && <div className="absolute right-3 top-3 z-10">{corner}</div>}
      <div className={cn('relative flex h-full flex-col justify-end', bleed ? 'px-5 pb-5 pt-16' : 'p-4 pt-12')}>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        {title && (
          <h2 className={cn('font-poster mt-1.5 text-[2.75rem]', bleed && 'text-[3.5rem]', titleClassName)}>{title}</h2>
        )}
        {deck && <p className="font-deck mt-2 text-[1.125rem] leading-snug text-foreground/85">{deck}</p>}
        {children}
      </div>
    </>
  );

  const classes = cn(
    'on-photo relative isolate block overflow-hidden bg-neutral-900',
    bleed ? '-mx-4 rounded-none' : 'rounded-2xl',
    heightClassName ?? (bleed ? 'min-h-[25rem]' : 'min-h-[12rem]'),
    to && 'press-card',
    className
  );

  if (to) {
    return (
      <Link to={to} state={state} className={classes}>
        {body}
      </Link>
    );
  }
  return <section className={classes}>{body}</section>;
}
