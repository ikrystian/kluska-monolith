import type { ComponentProps, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, type AppIcon } from '@/components/icons';
import { cn } from '@/lib/utils';
import { PhotoBackdrop } from '@/components/ui/photo-banner';
import { t } from '@/i18n';

/** Krój tytułu sekcji, także tam, gdzie linię nad nim daje sama lista. */
export const sectionTitleClass = 'font-display text-[1.375rem] font-extrabold uppercase leading-none';

interface SectionHeaderProps {
  title: ReactNode;
  /** Mała, szeroka etykieta nad tytułem; tytuł jest wtedy większy. */
  kicker?: ReactNode;
  /** Zdanie pod tytułem. */
  note?: ReactNode;
  /** Liczba pozycji obok tytułu; zero się nie pokazuje. */
  count?: number;
  /** Tytuł w kolorze akcji: sekcja czeka na decyzję. */
  accent?: boolean;
  href?: string;
  linkLabel?: string;
  action?: ReactNode;
  /** Id tytułu, dla `aria-labelledby` sekcji. */
  id?: string;
  className?: string;
}

/**
 * Nagłówek sekcji jak w gazecie: cienka linia nad, wąskie wersaliki, po prawej
 * droga do całego ekranu. Linia oddziela sekcje zamiast ramki wokół każdej.
 */
export function SectionHeader({ title, kicker, note, count, accent, href, linkLabel = t('Wszystko'), action, id, className }: SectionHeaderProps) {
  return (
    <div data-section-header className={cn('mb-3 flex min-h-6 justify-between gap-3 border-t border-border pt-3', kicker || note ? 'items-end' : 'items-center', className)}>
      <div className="min-w-0">
        {kicker && <p className="eyebrow mb-1">{kicker}</p>}
        <h2
          id={id}
          className={cn(
            sectionTitleClass,
            kicker && 'text-[1.75rem]',
            accent && 'text-primary'
          )}
        >
          {title}
          {count !== undefined && count > 0 && <span className="num ml-2 text-[0.9375rem] text-muted-foreground">{count}</span>}
        </h2>
        {note && <p className="font-deck mt-1 text-[1.0625rem] leading-snug text-muted-foreground">{note}</p>}
      </div>
      {action}
      {href && !action && (
        <Link to={href} className={sectionActionClass}>
          {linkLabel}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

const sectionActionClass =
  'press hit font-label -my-2 flex shrink-0 items-center gap-1 py-2 text-[11px] font-semibold text-muted-foreground active:text-foreground disabled:opacity-50';

/** Mała akcja po prawej stronie nagłówka: ten sam wygląd co link `href`, ale przycisk. */
export function SectionAction({ className, type = 'button', ...props }: ComponentProps<'button'>) {
  return <button type={type} className={cn(sectionActionClass, className)} {...props} />;
}

/** Tytuł wewnątrz karty: mniejszy niż nagłówek sekcji i bez linii, bo oddziela go sama karta. */
export function CardHeading({ title, note, icon, action, className }: { title: ReactNode; note?: ReactNode; icon?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      {icon}
      <div className="min-w-0 flex-1">
        <h3 className="text-[15px] font-bold leading-snug">{title}</h3>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * Nazwa rzeczy na ekranie szczegółów. `poster` na zdjęciach i w krótkich
 * nazwach (trener, bieg, plan), `text` dla długich tekstów redakcyjnych.
 * Długie słowo się łamie, a nazwa zajmuje najwyżej trzy wiersze.
 */
export function ScreenTitle({ variant = 'poster', as: Tag = 'h2', className, ...props }: ComponentProps<'h2'> & { variant?: 'poster' | 'text'; as?: 'h1' | 'h2' | 'p' }) {
  return (
    <Tag
      className={cn(
        'line-clamp-3 min-w-0 break-words hyphens-auto',
        variant === 'poster' ? 'font-poster pt-0.5 text-[2.5rem]' : 'font-headline text-2xl font-bold leading-tight tracking-tight',
        className
      )}
      {...props}
    />
  );
}

/** Nagłówek grupy na długiej liście (miesiąc, dzień): etykieta, a po prawej suma grupy. */
export function GroupHeader({ title, summary, className }: { title: ReactNode; summary?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-2 flex items-baseline justify-between gap-3', className)}>
      <h3 className="eyebrow min-w-0 truncate">{title}</h3>
      {summary && <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">{summary}</span>}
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
  role,
}: {
  icon?: AppIcon;
  /** Bez tytułu zostaje samo zdanie, do krótkich notatek w liście. */
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  photo?: string;
  role?: 'alert';
}) {
  if (photo) {
    return (
      <div className={cn('on-photo relative isolate overflow-hidden rounded-2xl bg-neutral-900', className)}>
        <PhotoBackdrop src={photo} />
        <div className="relative flex min-h-[15rem] flex-col justify-end p-5">
          {title && <p className="font-poster text-[2.25rem]">{title}</p>}
          {description && <p className="font-deck mt-2 max-w-[20rem] text-[1.0625rem] leading-snug text-foreground/85">{description}</p>}
          {action && <div className="mt-4">{action}</div>}
        </div>
      </div>
    );
  }

  return (
    // Under a section header the header's own line is enough.
    <div role={role} className={cn('border-t border-border py-6 [[data-section-header]+&]:border-t-0 [[data-section-header]+&]:pt-1', className)}>
      {Icon && <Icon className="mb-3 h-5 w-5 text-muted-foreground" strokeWidth={1.75} />}
      {title && <p className="font-display text-[1.75rem] font-extrabold uppercase leading-[0.95]">{title}</p>}
      {description && (
        <p className={cn('font-deck max-w-[22rem] text-[1.0625rem] leading-snug text-muted-foreground', title && 'mt-2')}>{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Tall condensed value with a small unit. */
export function BigNumber({ value, unit, className }: { value: ReactNode; unit?: string; className?: string }) {
  return (
    <span className={cn('num', className)}>
      {value}
      {unit && <span className="font-body ml-1 text-[max(0.42em,0.6875rem)] font-semibold text-muted-foreground">{unit}</span>}
    </span>
  );
}
