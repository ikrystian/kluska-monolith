import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PHOTO_FOCUS } from '@/lib/photos';
import { t } from '@/i18n';

/**
 * Nagłówek sekcji jak w gazecie: cienka linia nad, wąskie wersaliki, po prawej
 * droga do całego ekranu. Linia oddziela sekcje zamiast ramki wokół każdej.
 */
export function SectionHeader({ title, href, linkLabel = t('Wszystko'), action, className }: { title: ReactNode; href?: string; linkLabel?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('rule mb-3 flex min-h-6 items-center justify-between gap-3 pt-3', className)}>
      <h2 className="font-display text-[1.375rem] font-extrabold uppercase leading-none">{title}</h2>
      {action}
      {href && !action && (
        <Link to={href} className="font-label -my-2 flex shrink-0 items-center gap-1 py-2 text-[11px] font-semibold text-muted-foreground active:text-foreground">
          {linkLabel}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

/**
 * Co ekran mówi, gdy jeszcze nic na nim nie ma, i jeden następny krok. Ze
 * zdjęciem staje się małą okładką; bez niego to tekst pod linią, bez ikony w
 * kółku.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  photo,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  photo?: string;
}) {
  if (photo) {
    return (
      <div className={cn('on-photo relative isolate overflow-hidden rounded-2xl bg-neutral-900', className)}>
        <img
          src={photo}
          alt=""
          aria-hidden
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: PHOTO_FOCUS[photo] ?? '50% 50%' }}
        />
        <span aria-hidden className="photo-scrim absolute inset-0" />
        <div className="relative flex min-h-[15rem] flex-col justify-end p-5">
          <p className="font-poster text-[2.25rem]">{title}</p>
          {description && <p className="font-deck mt-2 max-w-[20rem] text-[1.0625rem] leading-snug text-foreground/85">{description}</p>}
          {action && <div className="mt-4">{action}</div>}
        </div>
      </div>
    );
  }

  return (
    <div className={cn('rule py-6', className)}>
      {Icon && <Icon className="mb-3 h-5 w-5 text-muted-foreground" strokeWidth={1.75} />}
      <p className="font-display text-[1.75rem] font-extrabold uppercase leading-[0.95]">{title}</p>
      {description && <p className="font-deck mt-2 max-w-[20rem] text-[1.0625rem] leading-snug text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Tall condensed value with a small unit. */
export function BigNumber({ value, unit, className }: { value: ReactNode; unit?: string; className?: string }) {
  return (
    <span className={cn('num', className)}>
      {value}
      {unit && <span className="font-body ml-1 text-[0.42em] font-semibold text-muted-foreground">{unit}</span>}
    </span>
  );
}
