import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Minus, Plus, Trash2 } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { useCreateDoc, useUpdateDoc } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import type { IntervalConfig, IntervalStep, IntervalStepKind, IntervalTimer } from '@/models/types';
import { KIND_DOT } from './IntervalStructure';
import { SEGMENT_LABELS, formatDuration, formatLength, intervalStats, sanitizeInterval } from '@/lib/intervals/timeline';

/** What the editor is opened on. */
export interface IntervalDraft {
  config: IntervalConfig;
  /** Existing document to update; absent → a new one is created. */
  docId?: string;
  /** Editing a preset: the new document replaces it. */
  presetKey?: string;
  title: string;
}

/** Bigger steps for longer times, so 4 minutes is not 48 taps away. */
const stepFor = (seconds: number, direction: 1 | -1) => {
  const probe = direction === 1 ? seconds : seconds - 1;
  return probe < 60 ? 5 : probe < 300 ? 15 : 30;
};

/** "1:30" → 90, "90" → 90, "" → null. */
function parseDuration(text: string): number | null {
  const value = text.trim();
  if (!value) return null;
  if (value.includes(':')) {
    const parts = value.split(':').map(part => Number(part || 0));
    if (parts.some(part => !Number.isFinite(part) || part < 0)) return null;
    return parts.reduce((sum, part) => sum * 60 + part, 0);
  }
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

const roundButton = 'grid h-10 w-10 shrink-0 place-items-center rounded-md border border-border press active:bg-secondary disabled:opacity-35';

/** − m:ss + ; the middle can be typed into ("1:30" or "90"). */
function DurationField({ value, onChange, min = 0, label, zeroLabel }: { value: number; onChange: (seconds: number) => void; min?: number; label: string; zeroLabel?: string }) {
  const [text, setText] = useState(formatDuration(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setText(formatDuration(value));
  }, [value, editing]);

  const change = (next: number) => {
    onChange(Math.min(7200, Math.max(min, next)));
    haptic('tap');
  };

  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" aria-label={t('Mniej')} disabled={value <= min} onClick={() => change(value - stepFor(value, -1))} className={roundButton}>
        <Minus className="h-4 w-4" />
      </button>
      <input
        aria-label={label}
        inputMode="numeric"
        value={!editing && value === 0 && zeroLabel ? zeroLabel : text}
        onFocus={event => {
          setEditing(true);
          setText(formatDuration(value));
          requestAnimationFrame(() => event.target.select());
        }}
        onChange={event => setText(event.target.value)}
        onBlur={() => {
          setEditing(false);
          const parsed = parseDuration(text);
          if (parsed !== null) onChange(Math.min(7200, Math.max(min, parsed)));
        }}
        onKeyDown={event => {
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
        }}
        className={cn('num h-10 w-[4.75rem] rounded-md bg-transparent text-center text-[1.375rem] outline-none focus:bg-secondary', value === 0 && !editing && 'text-muted-foreground')}
      />
      <button type="button" aria-label={t('Więcej')} disabled={value >= 7200} onClick={() => change(value + stepFor(value, 1))} className={roundButton}>
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

function CountField({ value, onChange, min, max, label }: { value: number; onChange: (value: number) => void; min: number; max: number; label: string }) {
  const change = (next: number) => {
    onChange(Math.min(max, Math.max(min, next)));
    haptic('tap');
  };
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" aria-label={t('Mniej')} disabled={value <= min} onClick={() => change(value - 1)} className={roundButton}>
        <Minus className="h-4 w-4" />
      </button>
      <span className="num w-[4.75rem] text-center text-[1.375rem]">{value}</span>
      <button type="button" aria-label={t('Więcej')} disabled={value >= max} onClick={() => change(value + 1)} className={roundButton}>
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

/** A labelled row of the form: name on the left, control on the right. */
function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border py-3">
      <div className="min-w-0">
        <p className="text-[15px] font-semibold leading-tight">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h3 className="font-label mt-6 border-b border-border pb-2 text-[11px] font-semibold text-muted-foreground">{children}</h3>;
}


function StepRow({
  step,
  index,
  count,
  onChange,
  onMove,
  onRemove,
}: {
  step: IntervalStep;
  index: number;
  count: number;
  onChange: (step: IntervalStep) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  const iconButton = 'grid h-9 w-9 place-items-center rounded-md text-muted-foreground press active:bg-secondary disabled:opacity-30';
  return (
    <li className="border-b border-border py-3">
      <div className="flex items-center gap-2">
        <span className="num w-6 shrink-0 text-center text-sm text-muted-foreground">{index + 1}</span>
        <div role="radiogroup" aria-label={t('Rodzaj kroku')} className="flex shrink-0 overflow-hidden rounded-md border border-border">
          {(['work', 'rest'] as const).map(kind => (
            <button
              key={kind}
              type="button"
              role="radio"
              aria-checked={step.kind === kind}
              onClick={() => onChange({ ...step, kind })}
              className={cn(
                'press flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold transition-colors',
                step.kind === kind ? (kind === 'work' ? 'bg-primary text-primary-foreground' : 'bg-volt text-volt-foreground') : 'text-muted-foreground'
              )}
            >
              {SEGMENT_LABELS[kind]}
            </button>
          ))}
        </div>
        <span className="flex-1" />
        <button type="button" aria-label={t('Wyżej')} disabled={index === 0} onClick={() => onMove(-1)} className={iconButton}>
          <ArrowUp className="h-4 w-4" />
        </button>
        <button type="button" aria-label={t('Niżej')} disabled={index === count - 1} onClick={() => onMove(1)} className={iconButton}>
          <ArrowDown className="h-4 w-4" />
        </button>
        <button type="button" aria-label={t('Usuń krok')} disabled={count === 1} onClick={onRemove} className={cn(iconButton, 'active:text-destructive')}>
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2 flex items-center gap-2 pl-8">
        <Input
          value={step.label ?? ''}
          onChange={event => onChange({ ...step, label: event.target.value.slice(0, 60) })}
          placeholder={step.kind === 'work' ? t('np. Pompki') : SEGMENT_LABELS.rest}
          aria-label={t('Nazwa kroku')}
          className="h-10 min-w-0 flex-1"
        />
        <DurationField value={step.seconds} min={1} onChange={seconds => onChange({ ...step, seconds })} label={t('Czas kroku')} />
      </div>
    </li>
  );
}

export function IntervalEditorSheet({
  draft,
  userId,
  onOpenChange,
  onSaved,
}: {
  draft: IntervalDraft | null;
  userId: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (timer: IntervalTimer) => void;
}) {
  const { toast } = useToast();
  const { createDoc, isLoading: creating } = useCreateDoc();
  const { updateDoc, isLoading: updating } = useUpdateDoc();
  const [config, setConfig] = useState<IntervalConfig | null>(null);

  useEffect(() => {
    if (draft) setConfig({ ...draft.config, steps: draft.config.steps.map(step => ({ ...step })) });
  }, [draft]);

  const stats = useMemo(() => (config ? intervalStats(sanitizeInterval(config)) : null), [config]);
  const saving = creating || updating;

  const patch = (next: Partial<IntervalConfig>) => setConfig(prev => (prev ? { ...prev, ...next } : prev));
  const setStep = (index: number, step: IntervalStep) => patch({ steps: config!.steps.map((current, i) => (i === index ? step : current)) });
  const moveStep = (index: number, direction: -1 | 1) => {
    const steps = [...config!.steps];
    const target = index + direction;
    [steps[index], steps[target]] = [steps[target], steps[index]];
    patch({ steps });
    haptic('tap');
  };
  const removeStep = (index: number) => patch({ steps: config!.steps.filter((_, i) => i !== index) });
  const addStep = (kind: IntervalStepKind) => {
    const last = [...config!.steps].reverse().find(step => step.kind === kind);
    patch({ steps: [...config!.steps, { kind, seconds: last?.seconds ?? (kind === 'work' ? 30 : 15) }] });
    haptic('tap');
  };

  const save = async () => {
    if (!config || !draft || !userId) return;
    const clean = sanitizeInterval(config);
    try {
      const saved: IntervalTimer = draft.docId
        ? { ...(await updateDoc('intervalTimers', draft.docId, clean)), id: draft.docId }
        : await createDoc('intervalTimers', { ...clean, ownerId: userId, ...(draft.presetKey ? { presetKey: draft.presetKey } : {}) });
      haptic('success');
      toast({ title: t('Zapisano interwał'), description: clean.name });
      onSaved({ ...clean, presetKey: draft.presetKey, ...saved, ownerId: userId });
    } catch {
      haptic('warning');
      toast({ title: t('Błąd'), description: t('Nie udało się zapisać interwału.'), variant: 'destructive' });
    }
  };

  return (
    <Sheet open={!!draft} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[92dvh] pb-0" onOpenAutoFocus={event => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle>{draft?.title}</SheetTitle>
          <SheetDescription>
            {draft?.presetKey && !draft.docId
              ? t('Zmiany zastąpią gotowy interwał. Oryginał przywrócisz w każdej chwili.')
              : t('Rozgrzewka, runda powtarzana kilka razy i schłodzenie.')}
          </SheetDescription>
        </SheetHeader>

        {config && (
          <form
            className="flex min-h-0 flex-col"
            onSubmit={event => {
              event.preventDefault();
              void save();
            }}
          >
            <div className="mt-4 space-y-2">
              <Input value={config.name} onChange={event => patch({ name: event.target.value.slice(0, 80) })} placeholder={t('Nazwa')} aria-label={t('Nazwa')} className="h-12 text-base font-semibold" />
              <Textarea
                value={config.description ?? ''}
                onChange={event => patch({ description: event.target.value.slice(0, 500) })}
                placeholder={t('Opis (opcjonalnie)')}
                aria-label={t('Opis')}
                rows={2}
              />
            </div>

            <Heading>{t('Runda')}</Heading>
            <ol>
              {config.steps.map((step, index) => (
                <StepRow
                  key={index}
                  step={step}
                  index={index}
                  count={config.steps.length}
                  onChange={next => setStep(index, next)}
                  onMove={direction => moveStep(index, direction)}
                  onRemove={() => removeStep(index)}
                />
              ))}
            </ol>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" disabled={config.steps.length >= 50} onClick={() => addStep('work')}>
                <span className={cn('h-2 w-2 rounded-full', KIND_DOT.work)} /> {t('Dodaj pracę')}
              </Button>
              <Button type="button" variant="outline" disabled={config.steps.length >= 50} onClick={() => addStep('rest')}>
                <span className={cn('h-2 w-2 rounded-full', KIND_DOT.rest)} /> {t('Dodaj przerwę')}
              </Button>
            </div>

            <Heading>{t('Powtórzenia')}</Heading>
            <Row label={t('Rundy')} hint={t('Ile razy powtórzyć rundę')}>
              <CountField value={config.rounds} min={1} max={100} onChange={rounds => patch({ rounds })} label={t('Rundy')} />
            </Row>
            <Row label={t('Serie')} hint={t('Bloki rund z dłuższą przerwą')}>
              <CountField value={config.sets} min={1} max={20} onChange={sets => patch({ sets })} label={t('Serie')} />
            </Row>
            {config.sets > 1 && (
              <Row label={t('Przerwa między seriami')}>
                <DurationField value={config.setRestSec} onChange={setRestSec => patch({ setRestSec })} label={t('Przerwa między seriami')} zeroLabel={t('brak')} />
              </Row>
            )}
            <Row label={t('Bez ostatniej przerwy')} hint={t('Ostatnia runda serii kończy się na pracy')}>
              <Switch checked={config.skipLastRest} onCheckedChange={skipLastRest => patch({ skipLastRest })} aria-label={t('Bez ostatniej przerwy')} />
            </Row>

            <Heading>{t('Przed i po')}</Heading>
            <Row label={SEGMENT_LABELS.warmup}>
              <DurationField value={config.warmupSec} onChange={warmupSec => patch({ warmupSec })} label={SEGMENT_LABELS.warmup} zeroLabel={t('brak')} />
            </Row>
            <Row label={SEGMENT_LABELS.cooldown}>
              <DurationField value={config.cooldownSec} onChange={cooldownSec => patch({ cooldownSec })} label={SEGMENT_LABELS.cooldown} zeroLabel={t('brak')} />
            </Row>

            {/* Total and save stay in reach while scrolling through a long round. */}
            <div className="sticky bottom-0 z-10 -mx-5 mt-6 flex items-center gap-3 border-t border-border bg-popover px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
              <div className="min-w-0 flex-1">
                <p className="eyebrow">{t('Razem')}</p>
                <p className="num text-[1.5rem] leading-none">
                  {stats ? formatLength(stats.totalSec) : '—'}
                  {stats && stats.workSec > 0 && (
                    <span className="ml-2 font-body text-xs font-semibold normal-case text-muted-foreground">{t('praca {time}', { time: formatDuration(stats.workSec) })}</span>
                  )}
                </p>
              </div>
              <Button type="submit" size="lg" disabled={saving || !userId} className="px-6">
                {saving && <Loader2 className="animate-spin" />}
                {t('Zapisz')}
              </Button>
            </div>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}
