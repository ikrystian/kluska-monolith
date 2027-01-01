import type { ReactNode } from 'react';
import { CloudOff, SearchX, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/section';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

interface LoadErrorProps {
  onRetry: () => void;
  title?: string;
  description?: string;
  /** One line, for a card whose other content is already on screen. */
  inline?: boolean;
  className?: string;
}

/** A request failed: what happened and a way to try again. */
export function LoadError({ onRetry, title, description, inline, className }: LoadErrorProps) {
  if (inline) {
    return (
      <div role="alert" className={cn('flex items-center justify-between gap-3 text-sm', className)}>
        <span className="min-w-0 text-muted-foreground">{title ?? t('Nie udało się pobrać danych.')}</span>
        <button type="button" onClick={onRetry} className="press -my-2 shrink-0 py-2 font-semibold text-primary active:opacity-70">
          {t('Spróbuj ponownie')}
        </button>
      </div>
    );
  }
  return (
    <EmptyState
      role="alert"
      className={className}
      icon={CloudOff}
      title={title ?? t('Nie udało się wczytać danych')}
      description={description ?? t('Sprawdź połączenie i spróbuj ponownie.')}
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          {t('Spróbuj ponownie')}
        </Button>
      }
    />
  );
}

/** `LoadError` for a screen that has nothing else to show. */
export function ScreenLoadError({ onRetry, title }: { onRetry: () => void; title?: string }) {
  return (
    <div className="page">
      <LoadError onRetry={onRetry} title={title} />
    </div>
  );
}

interface Read {
  data: unknown;
  error: unknown;
  refetch: () => void;
}

/**
 * Retry for the reads that failed with nothing cached to show instead, or
 * `null` when there is none. Check it before the empty state: a failed read
 * and "nothing here yet" look the same to `data`.
 */
export function failedReads(...reads: Read[]): (() => void) | null {
  const failed = reads.filter(read => read.error && (read.data === null || read.data === undefined));
  return failed.length > 0 ? () => failed.forEach(read => read.refetch()) : null;
}

interface NotFoundProps {
  title: string;
  description?: ReactNode;
  backTo: string;
  backLabel: string;
  icon?: LucideIcon;
}

/** Whole screen for a link to something that no longer exists. */
export function NotFound({ title, description, backTo, backLabel, icon = SearchX }: NotFoundProps) {
  return (
    <div className="page">
      <EmptyState
        icon={icon}
        title={title}
        description={description}
        action={
          <Button asChild variant="outline" size="sm">
            <Link to={backTo}>{backLabel}</Link>
          </Button>
        }
      />
    </div>
  );
}

/** A search or a set of filters that matched nothing: always the same words and the same way out. */
export function NoResults({ query, onClear, className }: { query?: string; onClear?: () => void; className?: string }) {
  return (
    <EmptyState
      icon={SearchX}
      className={className}
      title={t('Nic nie znaleziono')}
      description={query ? t('Brak wyników dla „{query}”.', { query }) : t('Zmień filtry albo szukaną frazę.')}
      action={
        onClear && (
          <Button variant="outline" size="sm" onClick={onClear}>
            {t('Wyczyść filtry')}
          </Button>
        )
      }
    />
  );
}

/** Next part of a long list. */
export function LoadMore({ onClick, loading, count, className }: { onClick: () => void; loading?: boolean; /** How many are still hidden. */ count?: number; className?: string }) {
  return (
    <Button type="button" variant="outline" className={cn('w-full', className)} loading={loading} onClick={onClick}>
      {count ? t('Pokaż więcej ({count})', { count }) : t('Pokaż więcej')}
    </Button>
  );
}

/** Fills the place of a chart that has nothing to draw. */
export function NoData({ title, hint, className }: { title?: string; hint?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-1 py-6 text-center text-sm text-muted-foreground', className)}>
      <p className={cn(hint && 'font-medium text-foreground')}>{title ?? t('Brak danych w tym okresie')}</p>
      {hint && <div className="max-w-[20rem] text-xs">{hint}</div>}
    </div>
  );
}
