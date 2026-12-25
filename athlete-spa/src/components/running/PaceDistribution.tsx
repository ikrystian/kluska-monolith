import { useMemo, useState } from 'react';
import { ChevronDown, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SectionHeader } from '@/components/ui/section';
import { cn } from '@/lib/utils';
import { formatPaceSec, paceDistribution, parsePaceSec, zoneRangeLabel, type PaceSample } from '@/lib/run-pace';
import { t } from '@/i18n';

function formatDuration(totalSeconds: number) {
  const s = Math.round(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

const SOURCE_LABEL = {
  custom: t('ustawione przez Ciebie'),
  estimated: t('szacowane z Twojego najszybszego biegu'),
  fallback: t('szacowane z tego biegu'),
} as const;

interface PaceDistributionProps {
  samples: PaceSample[];
  thresholdSecPerKm: number;
  thresholdSource: keyof typeof SOURCE_LABEL;
  onThresholdChange: (secPerKm: number | null) => void;
  /** False when a trainer views an athlete's run. */
  isOwn?: boolean;
}

/** Strava-style "pace distribution": time spent in each pace zone, one bar per zone. */
export function PaceDistribution({
  samples,
  thresholdSecPerKm,
  thresholdSource,
  onThresholdChange,
  isOwn = true,
}: PaceDistributionProps) {
  const buckets = useMemo(() => paceDistribution(samples, thresholdSecPerKm), [samples, thresholdSecPerKm]);

  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const parsedDraft = parsePaceSec(draft);

  const openEditor = (open: boolean) => {
    if (open) setDraft(formatPaceSec(thresholdSecPerKm));
    setEditorOpen(open);
  };

  return (
    <div>
      <SectionHeader
        title={t('Rozkład tempa')}
        action={
          <Popover open={editorOpen} onOpenChange={openEditor}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="-my-2 -mr-3 px-3 text-muted-foreground">
                <Pencil />
                {t('Tempo progowe')}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 space-y-3">
              <div>
                <p className="text-sm font-semibold">{t('Tempo progowe')}</p>
                <p className="text-xs text-muted-foreground">{t('Tempo, które utrzymasz przez ok. 60 minut (min:s na km).')}</p>
              </div>
              <Input
                inputMode="numeric"
                placeholder={t('np. 5:00')}
                value={draft}
                onChange={e => setDraft(e.target.value)}
                aria-invalid={draft !== '' && parsedDraft === null}
              />
              <div className="flex justify-between gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    onThresholdChange(null);
                    setEditorOpen(false);
                  }}
                >
                  {t('Szacuj automatycznie')}
                </Button>
                <Button
                  size="sm"
                  disabled={parsedDraft === null}
                  onClick={() => {
                    onThresholdChange(parsedDraft);
                    setEditorOpen(false);
                  }}
                >
                  {t('Zapisz')}
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        }
      />
      <p className="-mt-1 mb-5 text-[13px] text-muted-foreground">
        {t('Tempo progowe {pace}/km · {source}', {
          pace: formatPaceSec(thresholdSecPerKm),
          source:
            !isOwn && thresholdSource === 'estimated'
              ? t('szacowane z najszybszego biegu sportowca')
              : SOURCE_LABEL[thresholdSource],
        })}
      </p>

      <ul className="space-y-5" aria-label={t('Czas w strefach tempa')}>
        {buckets.map(({ zone, seconds, pct }, i) => (
          <li key={zone.id} className={cn(seconds === 0 && 'opacity-50')}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-[15px] font-semibold">
                <span className="mr-1.5 text-muted-foreground">Z{i + 1}</span>
                {zone.name}
              </span>
              <span className="flex shrink-0 items-baseline gap-3">
                <span className="text-[13px] tabular-nums text-muted-foreground">{formatDuration(seconds)}</span>
                <span className="num w-12 text-right text-[1.375rem]">{Math.round(pct)}%</span>
              </span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${pct}%`,
                  minWidth: pct > 0 ? 6 : 0,
                  background: `var(--surface-shade), ${zone.color}`,
                }}
              />
            </div>
          </li>
        ))}
      </ul>

      <Collapsible className="mt-5">
        <CollapsibleTrigger className="group flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground">
          {t('Co oznaczają strefy?')}
          <ChevronDown className="h-3.5 w-3.5 transition-transform group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-2 space-y-2">
          {buckets.map(({ zone }, i) => (
            <div key={zone.id} className="flex gap-2 text-xs">
              <span className="mt-0.5 h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: zone.color }} />
              <p>
                <span className="font-semibold">
                  Z{i + 1} {zone.name}
                </span>{' '}
                <span className="tabular-nums text-muted-foreground">({zoneRangeLabel(zone, thresholdSecPerKm)}/km)</span> —{' '}
                <span className="text-muted-foreground">{zone.description}</span>
              </p>
            </div>
          ))}
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
