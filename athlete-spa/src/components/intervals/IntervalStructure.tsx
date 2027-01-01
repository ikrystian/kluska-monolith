import type { ReactNode } from 'react';
import type { IntervalConfig, IntervalStepKind } from '@/models/types';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { SEGMENT_LABELS, formatStepLength, stepLabel } from '@/lib/intervals/timeline';

/** Colour of a step kind: work wears the action colour, rest stays neutral. */
export const KIND_DOT: Record<IntervalStepKind, string> = { work: 'bg-primary', rest: 'bg-muted-foreground/60' };

function StructureRow({ dot, label, value }: { dot?: string; label: ReactNode; value: string }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <span className={cn('h-2 w-2 shrink-0 rounded-full', dot ?? 'bg-muted-foreground/40')} />
      <span className="min-w-0 flex-1 truncate text-[15px]">{label}</span>
      <span className="num text-[1.0625rem]">{value}</span>
    </li>
  );
}

/** Warm-up, the round's steps (× rounds × sets) and cool-down, one line each. */
export function IntervalStructure({ config, className }: { config: IntervalConfig; className?: string }) {
  return (
    <ul className={cn('divide-y divide-border', className)}>
      {config.warmupSec > 0 && <StructureRow label={SEGMENT_LABELS.warmup} value={formatStepLength(config.warmupSec)} />}
      <li className="py-2">
        <p className="font-label text-[11px] font-semibold text-muted-foreground">
          {config.sets > 1
            ? t('Serie × {sets} · rundy × {rounds}', { sets: config.sets, rounds: config.rounds })
            : config.rounds > 1
              ? t('Runda × {rounds}', { rounds: config.rounds })
              : t('Runda')}
        </p>
        <ul className="mt-1">
          {config.steps.map((step, index) => (
            <StructureRow key={index} dot={KIND_DOT[step.kind]} label={stepLabel(step)} value={formatStepLength(step.seconds)} />
          ))}
        </ul>
      </li>
      {config.sets > 1 && config.setRestSec > 0 && <StructureRow label={SEGMENT_LABELS.setRest} value={formatStepLength(config.setRestSec)} />}
      {config.cooldownSec > 0 && <StructureRow label={SEGMENT_LABELS.cooldown} value={formatStepLength(config.cooldownSec)} />}
    </ul>
  );
}
