import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import type { HealthSource } from '@/models/types';

/** Brand names, so they are not translated. Also the order they are named in. */
const SOURCE_NAMES: Record<HealthSource, string> = {
  'google-health': 'Google Health',
  'health-connect': 'Health Connect',
};

const SOURCES = Object.keys(SOURCE_NAMES) as HealthSource[];

export function healthSourceName(source: HealthSource): string {
  return SOURCE_NAMES[source];
}

interface SourceLabelProps {
  /** Sources of the values on show; repeats and gaps are fine. */
  sources: ReadonlyArray<HealthSource | null | undefined>;
  className?: string;
}

/**
 * The quiet "Źródło: Google Health" line under a card. Names both sources when
 * the values come from both, and renders nothing when there is no value.
 */
export function SourceLabel({ sources, className }: SourceLabelProps) {
  const present = SOURCES.filter(source => sources.includes(source));
  if (present.length === 0) return null;

  const names =
    present.length === 1
      ? SOURCE_NAMES[present[0]]
      : t('{first} i {second}', { first: SOURCE_NAMES[present[0]], second: SOURCE_NAMES[present[1]] });

  return <p className={cn('text-xs text-muted-foreground', className)}>{t('Źródło: {source}', { source: names })}</p>;
}
