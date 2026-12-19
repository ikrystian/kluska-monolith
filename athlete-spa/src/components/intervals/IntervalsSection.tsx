import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ChevronRight, Copy, Flag, Pencil, Play, Plus, RotateCcw, Timer, Trash2 } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useCollection, useDeleteDoc } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { useIntervalTimers } from '@/hooks/useIntervalTimers';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { formatDate, t } from '@/i18n';
import type { WorkoutLog } from '@/models/types';
import { blankInterval } from '@/lib/intervals/presets';
import { EFFORT_LABELS, progressByTimer, type TimerProgress } from '@/lib/intervals/session-log';
import { RESUME_INTERVAL_PATH, useActiveInterval } from '@/lib/intervals/active-session';
import {
  buildTimeline,
  formatDuration,
  formatLength,
  intervalFormula,
  intervalStats,
  type IntervalEntry,
} from '@/lib/intervals/timeline';
import { IntervalEditorSheet, type IntervalDraft } from './IntervalEditorSheet';
import { IntervalStructure } from './IntervalStructure';
import { SEGMENT_FILL } from './interval-colors';


/** The whole session as one strip: every segment as wide as it is long. */
export function IntervalBar({ entry, className }: { entry: IntervalEntry; className?: string }) {
  const segments = useMemo(() => buildTimeline(entry.config, false), [entry.config]);
  return (
    <div aria-hidden className={cn('flex h-2 gap-px overflow-hidden rounded-full', className)}>
      {segments.map((segment, index) => (
        <span key={index} className={SEGMENT_FILL[segment.kind]} style={{ flexGrow: segment.seconds, flexBasis: 0, minWidth: 1 }} />
      ))}
    </div>
  );
}

export const intervalSessionPath = (entry: IntervalEntry) => `/athlete/intervals/session?key=${encodeURIComponent(entry.key)}`;

function IntervalCard({ entry, progress, onOpen }: { entry: IntervalEntry; progress?: TimerProgress; onOpen: () => void }) {
  const stats = intervalStats(entry.config);
  const changed = !!entry.preset && !!entry.doc;
  return (
    <button type="button" onClick={onOpen} className="flex w-[10.5rem] shrink-0 snap-start flex-col rounded-2xl bg-card p-3.5 text-left press">
      <span className="eyebrow flex items-center gap-1.5">
        {entry.tag}
        {changed && <span className="text-primary">· {t('zmieniony')}</span>}
      </span>
      <span className="mt-1 line-clamp-2 font-display text-xl font-bold uppercase leading-[1.02]">{entry.config.name}</span>
      {progress && (
        <span className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-volt">
          <Check className="h-3 w-3" strokeWidth={3} /> {t('{count}× · {date}', { count: progress.count, date: progress.lastDate ? formatDate(progress.lastDate, 'd MMM') : '' })}
        </span>
      )}
      <IntervalBar entry={entry} className="mt-3" />
      <span className="mt-auto flex items-center justify-between gap-2 pt-2.5 text-xs text-muted-foreground">
        <span className="truncate">
          <span className="num text-[13px] text-foreground">{formatLength(stats.totalSec)}</span> · {intervalFormula(entry.config)}
        </span>
        <Play className="h-3.5 w-3.5 shrink-0 fill-primary text-primary" />
      </span>
    </button>
  );
}

/** Preview of one timer: numbers, structure and what can be done with it. */
/** The athlete's sessions of one timer: totals and the latest few, each opening its history entry. */
function TimerProgressSection({ progress, workTotal }: { progress: TimerProgress; workTotal: number }) {
  const latest = progress.logs.slice(0, 5);
  return (
    <section className="mt-5">
      <h3 className="font-label border-b border-border pb-2 text-[11px] font-semibold text-muted-foreground">{t('Twoje postępy')}</h3>
      <div className="grid grid-cols-3 divide-x divide-border border-b border-border">
        {(
          [
            [t('Sesje'), String(progress.count)],
            [t('W całości'), String(progress.completedCount)],
            [t('Praca łącznie'), formatLength(progress.totalWorkSec)],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="px-3 py-3 first:pl-0">
            <p className="eyebrow">{label}</p>
            <p className="num mt-1 text-[1.375rem]">{value}</p>
          </div>
        ))}
      </div>
      <ul className="stagger-rise divide-y divide-border">
        {latest.map(log => {
          const data = log.interval!;
          const ratio = data.workTotal > 0 ? data.workDone / data.workTotal : 0;
          return (
            <li key={log.id}>
              <Link to={`/athlete/history/${log.id}`} state={{ title: log.workoutName }} className="row-tap flex items-center gap-3 py-2.5">
                <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-full', data.completed ? 'bg-lime text-lime-foreground' : 'bg-secondary text-muted-foreground')}>
                  {data.completed ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <Flag className="h-3.5 w-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold capitalize leading-tight">{formatDate(new Date(log.endTime ?? log.startTime ?? 0), 'EEE, d MMM')}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {[
                      t('{done}/{total} interwałów', { done: data.workDone, total: data.workTotal || workTotal }),
                      t('praca {time}', { time: formatDuration(data.workSec) }),
                      data.effort ? EFFORT_LABELS[data.effort] : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <span aria-hidden className="h-1.5 w-12 shrink-0 overflow-hidden rounded-full bg-secondary">
                  <span className="block h-full bg-volt" style={{ width: `${Math.round(ratio * 100)}%` }} />
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
              </Link>
            </li>
          );
        })}
      </ul>
      {progress.count > latest.length && (
        <Link to="/athlete/history?filter=interval" className="mt-1 inline-flex items-center gap-1 py-2 text-sm font-semibold text-primary">
          {t('Wszystkie sesje ({count})', { count: progress.count })} <ChevronRight className="h-4 w-4" />
        </Link>
      )}
    </section>
  );
}

function IntervalDetailSheet({
  entry,
  progress,
  onOpenChange,
  onStart,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  entry: IntervalEntry | null;
  progress?: TimerProgress;
  onOpenChange: (open: boolean) => void;
  onStart: (entry: IntervalEntry) => void;
  onEdit: (entry: IntervalEntry) => void;
  onDuplicate: (entry: IntervalEntry) => void;
  onDelete: (entry: IntervalEntry) => void;
}) {
  const config = entry?.config;
  const stats = config ? intervalStats(config) : null;
  return (
    <Sheet open={!!entry} onOpenChange={onOpenChange}>
      <SheetContent side="bottom">
        {entry && config && stats && (
          <>
            <SheetHeader>
              <p className="eyebrow">
                {entry.tag}
                {entry.preset && entry.doc ? ` · ${t('Twoja wersja')}` : ''}
              </p>
              <SheetTitle className="font-display text-[2rem] font-extrabold uppercase leading-none">{config.name}</SheetTitle>
              {config.description ? <SheetDescription>{config.description}</SheetDescription> : <SheetDescription className="sr-only">{intervalFormula(config)}</SheetDescription>}
            </SheetHeader>

            <div className="mt-4 grid grid-cols-3 divide-x divide-border border-y border-border">
              {(
                [
                  [t('Czas'), formatDuration(stats.totalSec)],
                  [t('Praca'), formatDuration(stats.workSec)],
                  [t('Interwały'), String(stats.workCount)],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="px-3 py-3 first:pl-0">
                  <p className="eyebrow">{label}</p>
                  <p className="num mt-1 text-[1.5rem]">{value}</p>
                </div>
              ))}
            </div>

            <IntervalBar entry={entry} className="mt-4 h-3" />

            <IntervalStructure config={config} className="mt-3" />

            {progress && <TimerProgressSection progress={progress} workTotal={stats.workCount} />}

            <Button size="lg" className="mt-5 h-14 w-full text-base" onClick={() => onStart(entry)}>
              <Play className="fill-current" /> {t('Start')}
            </Button>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => onEdit(entry)}>
                <Pencil /> {t('Edytuj')}
              </Button>
              <Button variant="outline" onClick={() => onDuplicate(entry)}>
                <Copy /> {t('Duplikuj')}
              </Button>
            </div>
            {entry.doc && (
              <Button variant="ghost" className="mt-2 w-full text-muted-foreground" onClick={() => onDelete(entry)}>
                {entry.preset ? (
                  <>
                    <RotateCcw /> {t('Przywróć oryginał')}
                  </>
                ) : (
                  <>
                    <Trash2 /> {t('Usuń')}
                  </>
                )}
              </Button>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Intervals left running or unsaved: the way back to them, shown above everything else on the training screen. */
export function UnfinishedIntervalBanner() {
  const active = useActiveInterval();
  if (!active) return null;
  return (
    <Link to={RESUME_INTERVAL_PATH} className="flex items-center gap-3 rounded-2xl bg-primary px-4 py-3 text-primary-foreground press">
      <Timer className="h-5 w-5 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold uppercase tracking-wide opacity-80">
          {active.status === 'done' ? t('Niezapisane interwały') : t('Niezakończone interwały')}
        </span>
        <span className="block truncate text-[15px] font-bold">{active.name}</span>
      </span>
      <span className="text-sm font-semibold">{active.status === 'done' ? t('Zapisz') : t('Wróć')}</span>
      <ChevronRight className="h-4 w-4 shrink-0" />
    </Link>
  );
}

/**
 * "Interwały" on the training screen: the athlete's own timers and the
 * ready-made ones in a row, each opening a preview with Start / Edit /
 * Duplicate. Editing a preset saves the athlete's version in its place.
 */
export function IntervalsSection({ renderHeader }: { renderHeader: (props: { count: number; action: ReactNode }) => ReactNode }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { own, presets, isLoading, refetch, userId } = useIntervalTimers();
  const { deleteDoc, isLoading: deleting } = useDeleteDoc();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<IntervalDraft | null>(null);
  const [toDelete, setToDelete] = useState<IntervalEntry | null>(null);

  const entries = useMemo(() => [...own, ...presets], [own, presets]);

  // Saved interval sessions (workout logs with an `interval` block) — the progress of each timer.
  const { data: intervalLogs } = useCollection<WorkoutLog>(
    userId ? 'workoutLogs' : null,
    userId ? { athleteId: userId, status: 'completed', interval: { $exists: true } } : undefined,
    { sort: { endTime: -1 }, limit: 300, omit: ['exercises'] }
  );
  const progress = useMemo(() => progressByTimer(intervalLogs), [intervalLogs]);
  const selected = entries.find(entry => entry.key === selectedKey) ?? null;

  const openEditor = (next: IntervalDraft) => {
    setSelectedKey(null);
    setDraft(next);
  };

  const edit = (entry: IntervalEntry) =>
    openEditor({
      config: entry.config,
      docId: entry.doc?.id,
      presetKey: entry.preset?.key,
      title: entry.preset && !entry.doc ? t('Zmień gotowy interwał') : t('Edytuj interwał'),
    });

  const duplicate = (entry: IntervalEntry) =>
    openEditor({ config: { ...entry.config, name: t('{name} (kopia)', { name: entry.config.name }) }, title: t('Nowy interwał') });

  const remove = async () => {
    if (!toDelete?.doc) return;
    try {
      await deleteDoc('intervalTimers', toDelete.doc.id);
      haptic('impact');
      toast({ title: toDelete.preset ? t('Przywrócono oryginał') : t('Usunięto interwał'), description: toDelete.preset?.name ?? toDelete.config.name });
      setToDelete(null);
      setSelectedKey(null);
      refetch();
    } catch {
      toast({ title: t('Błąd'), description: t('Nie udało się usunąć interwału.'), variant: 'destructive' });
    }
  };

  return (
    <section data-tour="log-intervals">
      {renderHeader({
        count: entries.length,
        action: (
          <button
            type="button"
            onClick={() => openEditor({ config: blankInterval(), title: t('Nowy interwał') })}
            className="press -my-3 inline-flex items-center gap-1 py-3 text-sm font-semibold text-primary transition-opacity active:opacity-70"
          >
            <Plus className="h-4 w-4" /> {t('Nowy')}
          </button>
        ),
      })}

      {isLoading ? (
        <div className="-mx-4 flex gap-2.5 overflow-hidden px-4">
          {[1, 2, 3].map(i => (
            <Skeleton key={i} className="h-[9.5rem] w-[10.5rem] shrink-0 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-px-4 px-4 pb-1">
          {own.length === 0 && (
            <button
              type="button"
              onClick={() => openEditor({ config: blankInterval(), title: t('Nowy interwał') })}
              className="flex w-[10.5rem] shrink-0 snap-start flex-col justify-between rounded-2xl border border-dashed border-border p-3.5 text-left press"
            >
              <Timer className="h-5 w-5 text-primary" />
              <span>
                <span className="block font-display text-xl font-bold uppercase leading-[1.02]">{t('Własny interwał')}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{t('Ułóż rundę po swojemu')}</span>
              </span>
            </button>
          )}
          {entries.map(entry => (
            <IntervalCard key={entry.key} entry={entry} progress={progress.get(entry.key)} onOpen={() => setSelectedKey(entry.key)} />
          ))}
        </div>
      )}

      <IntervalDetailSheet
        entry={selected}
        progress={selected ? progress.get(selected.key) : undefined}
        onOpenChange={open => {
          if (!open) setSelectedKey(null);
        }}
        onStart={entry => navigate(intervalSessionPath(entry))}
        onEdit={edit}
        onDuplicate={duplicate}
        onDelete={setToDelete}
      />

      <IntervalEditorSheet
        draft={draft}
        userId={userId}
        onOpenChange={open => {
          if (!open) setDraft(null);
        }}
        onSaved={timer => {
          setDraft(null);
          refetch();
          // Back to the preview of what was just saved, ready to start.
          setSelectedKey(timer.presetKey ? `preset:${timer.presetKey}` : `id:${timer.id}`);
        }}
      />

      <AlertDialog open={!!toDelete} onOpenChange={open => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{toDelete?.preset ? t('Przywrócić oryginał?') : t('Usunąć interwał?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete?.preset
                ? t('Twoje zmiany w „{name}” znikną, a wróci gotowa wersja.', { name: toDelete.preset.name })
                : t('„{name}” zniknie z listy. Tego nie da się cofnąć.', { name: toDelete?.config.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={event => {
                event.preventDefault();
                void remove();
              }}
              className={toDelete?.preset ? undefined : 'bg-destructive text-destructive-foreground hover:bg-destructive/90'}
            >
              {toDelete?.preset ? t('Przywróć') : t('Usuń')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
