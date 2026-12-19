import { useMemo, useState } from 'react';
import { CloudOff, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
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
import { useDeleteDoc } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import type { PushupSession } from '@/models/types';
import { FEEDBACK_LABELS, KIND_LABELS, formatClock, levelLabel, sessionTitle } from './pushups-format';
import { PushupsHeading } from './pushups-ui';
import { formatDate, pluralForm, t } from '@/i18n';

const PAGE_SIZE = 20;

/** Label + condensed value, no box — the facts of one entry. */
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 py-3">
      <p className="eyebrow truncate">{label}</p>
      <p className="num mt-1 text-[1.75rem]">{value}</p>
    </div>
  );
}

function SessionSheet({
  session,
  isLatestPlanEntry,
  onOpenChange,
  onDeleted,
}: {
  session: PushupSession | null;
  isLatestPlanEntry: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const { deleteDoc, isLoading } = useDeleteDoc();
  const { toast } = useToast();
  const [confirm, setConfirm] = useState(false);

  const remove = async () => {
    if (!session) return;
    try {
      await deleteDoc('pushupSessions', session.id);
      haptic('success');
      toast({ title: t('Usunięto wpis') });
      setConfirm(false);
      onOpenChange(false);
      onDeleted();
    } catch {
      haptic('warning');
      toast({ title: t('Błąd'), description: t('Nie udało się usunąć wpisu.'), variant: 'destructive' });
    }
  };

  const planned = session?.plannedSets ?? [];

  return (
    <>
      <Sheet open={session !== null} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5"
        >
          {session && (
            <>
              <SheetHeader className="text-left">
                <p className="eyebrow">{KIND_LABELS[session.kind]}</p>
                <SheetTitle className="font-display text-[1.75rem] font-extrabold uppercase leading-none">{sessionTitle(session)}</SheetTitle>
                <SheetDescription className="first-letter:uppercase">{formatDate(session.date, 'EEEE, d MMMM yyyy · HH:mm')}</SheetDescription>
              </SheetHeader>

              {session.kind === 'start' ? (
                <p className="font-deck mt-4 text-[1.0625rem] text-muted-foreground">
                  {t('Plan ustawiony ręcznie na {level}, od dnia 1.', { level: levelLabel(session.nextLevel ?? 1) })}
                </p>
              ) : (
                <>
                  <div className="mt-4 grid grid-cols-2 gap-x-4 border-y border-border">
                    <Fact label={t('Razem')} value={String(session.total)} />
                    <Fact label={session.kind === 'test' ? t('Wynik testu') : t('Najlepsza seria')} value={String(session.maxSet)} />
                    {session.durationSec ? <Fact label={t('Czas')} value={formatClock(session.durationSec)} /> : null}
                    {session.restSeconds ? <Fact label={t('Przerwa')} value={`${session.restSeconds} s`} /> : null}
                  </div>

                  {(session.sets.length > 1 || planned.length > 0) && (
                    <ol className="mt-4 divide-y divide-border border-y border-border">
                      {session.sets.map((reps, index) => {
                        const target = planned[index];
                        const missed = target !== undefined && reps < target;
                        return (
                          <li key={index} className="flex items-center justify-between py-2.5">
                            <span className="font-label text-[11px] font-semibold text-muted-foreground">{t('Seria {n}', { n: index + 1 })}</span>
                            <span className="num text-[1.5rem]">
                              <span className={cn(missed ? 'text-destructive' : target !== undefined && 'text-volt')}>{reps}</span>
                              {target !== undefined && (
                                <span className="ml-1 font-body text-xs font-medium text-muted-foreground">
                                  / {index === planned.length - 1 ? `${target}+` : target}
                                </span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {session.kind === 'training' && (
                    <p className="font-deck mt-3 text-[1.0625rem] leading-snug text-muted-foreground">
                      {session.completed ? t('Dzień zaliczony.') : t('Nie wszystkie serie wyszły — dzień do powtórki.')}
                      {session.feedback ? ` ${t('Ocena: {value}.', { value: FEEDBACK_LABELS[session.feedback] })}` : ''}
                    </p>
                  )}
                </>
              )}

              {isLatestPlanEntry && (
                <p className="mt-3 text-xs text-muted-foreground">
                  {t('To ostatni wpis, który przesunął plan — po usunięciu plan wróci do poprzedniego miejsca.')}
                </p>
              )}

              <Button variant="outline" className="mt-5 w-full text-destructive" onClick={() => setConfirm(true)}>
                <Trash2 />
                {t('Usuń wpis')}
              </Button>
            </>
          )}
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Usunąć ten wpis?')}</AlertDialogTitle>
            <AlertDialogDescription>{t('Tej operacji nie można cofnąć.')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={event => {
                event.preventDefault();
                void remove();
              }}
              disabled={isLoading}
              className="bg-destructive text-destructive-foreground"
            >
              {isLoading && <Loader2 className="animate-spin" />}
              {t('Usuń')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Every entry, newest first, grouped by month like the measurement log; a tap opens its sets. */
export function PushupsHistory({ sessions, onChanged }: { sessions: PushupSession[]; onChanged: () => void }) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<PushupSession | null>(null);
  const latestPlanEntry = sessions.find(session => session.kind !== 'free' && typeof session.nextLevel === 'number');

  const groups = useMemo(() => {
    const result: { month: string; entries: PushupSession[] }[] = [];
    for (const session of sessions.slice(0, limit)) {
      const month = formatDate(session.date, 'LLLL yyyy');
      const last = result[result.length - 1];
      if (last?.month === month) last.entries.push(session);
      else result.push({ month, entries: [session] });
    }
    return result;
  }, [sessions, limit]);

  return (
    <section>
      <PushupsHeading kicker={t('Dziennik')} title={t('Historia')} />
      <div className="space-y-6">
        {groups.map(group => (
          <div key={group.month}>
            <h3 className="eyebrow mb-1">{group.month}</h3>
            <ul className="stagger-rise divide-y divide-border border-y border-border">
              {group.entries.map(session => (
                <li key={session.id}>
                  <button
                    type="button"
                    onClick={() => {
                      haptic('tap');
                      setSelected(session);
                    }}
                    className="row-tap flex w-full gap-4 py-3.5 text-left"
                  >
                    <div className="w-12 shrink-0 text-center">
                      <p className="num text-[2.25rem]">{formatDate(session.date, 'd')}</p>
                      <p className="font-label mt-1 text-[10px] font-bold text-muted-foreground">{formatDate(session.date, 'EEE')}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[15px] font-semibold">{sessionTitle(session)}</p>
                        {session.__offline && <CloudOff className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label={t('Czeka na połączenie')} />}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {session.kind === 'start'
                          ? t('Plan ustawiony ręcznie na {level}, od dnia 1.', { level: levelLabel(session.nextLevel ?? 1) })
                          : session.kind === 'training'
                            ? `${KIND_LABELS.training} · ${formatDate(session.date, 'HH:mm')}`
                            : formatDate(session.date, 'HH:mm')}
                      </p>
                      {session.kind !== 'start' && session.sets.length > 1 && (
                        <ul className="mt-2 flex flex-wrap gap-1.5">
                          {session.sets.map((reps, index) => {
                            const target = session.plannedSets?.[index];
                            return (
                              <li
                                key={index}
                                className={cn(
                                  'rounded-sm border border-border px-1.5 py-0.5 text-xs font-semibold tabular-nums',
                                  target !== undefined && reps < target && 'border-destructive/50 text-destructive'
                                )}
                              >
                                {reps}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                    {session.kind !== 'start' && (
                      <div className="shrink-0 text-right">
                        <p className={cn('num text-[2rem]', session.kind === 'test' && 'text-volt')}>
                          {session.kind === 'test' ? session.maxSet : session.total}
                        </p>
                        <p className="font-label mt-1 text-[9px] font-bold text-muted-foreground">
                          {session.kind === 'test' ? t('max') : pluralForm(session.total, 'pompka', 'pompki', 'pompek')}
                        </p>
                      </div>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {sessions.length > limit && (
        <Button variant="outline" className="mt-4 w-full" onClick={() => setLimit(value => value + PAGE_SIZE)}>
          {t('Pokaż starsze ({count})', { count: sessions.length - limit })}
        </Button>
      )}

      <SessionSheet
        session={selected}
        isLatestPlanEntry={Boolean(selected && latestPlanEntry && selected.id === latestPlanEntry.id)}
        onOpenChange={open => {
          if (!open) setSelected(null);
        }}
        onDeleted={onChanged}
      />
    </section>
  );
}
