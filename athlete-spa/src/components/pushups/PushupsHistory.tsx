import { useState } from 'react';
import { ChevronRight, CloudOff, Flag, Loader2, Repeat, Target, Trash2, Zap, type LucideIcon } from 'lucide-react';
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
import type { PushupSession, PushupSessionKind } from '@/models/types';
import {
  FEEDBACK_LABELS,
  PUSHUP_COLOR,
  formatClock,
  formatSets,
  levelLabel,
  pushupsCount,
  sessionSubtitle,
  sessionTitle,
} from './pushups-format';
import { formatDate, t } from '@/i18n';

const PAGE_SIZE = 15;

const KIND_ICONS: Record<PushupSessionKind, LucideIcon> = {
  training: Repeat,
  test: Target,
  free: Zap,
  start: Flag,
};

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-secondary/60 p-3">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-display text-xl font-bold tabular-nums">{value}</p>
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
                <SheetTitle>{sessionTitle(session)}</SheetTitle>
                <SheetDescription className="first-letter:uppercase">{formatDate(session.date, 'EEEE, d MMMM yyyy · HH:mm')}</SheetDescription>
              </SheetHeader>

              {session.kind === 'start' ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  {t('Plan ustawiony ręcznie na {level}, od dnia 1.', { level: levelLabel(session.nextLevel ?? 1) })}
                </p>
              ) : (
                <>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <Fact label={t('Razem')} value={pushupsCount(session.total)} />
                    <Fact label={session.kind === 'test' ? t('Wynik testu') : t('Najlepsza seria')} value={String(session.maxSet)} />
                    {session.durationSec ? <Fact label={t('Czas')} value={formatClock(session.durationSec)} /> : null}
                    {session.restSeconds ? <Fact label={t('Przerwa')} value={`${session.restSeconds} s`} /> : null}
                  </div>

                  {session.sets.length > 1 || planned.length > 0 ? (
                    <ol className="mt-4 divide-y divide-border/50 rounded-2xl bg-card">
                      {session.sets.map((reps, index) => {
                        const target = planned[index];
                        const missed = target !== undefined && reps < target;
                        return (
                          <li key={index} className="flex items-center justify-between px-4 py-2.5 text-sm">
                            <span className="font-semibold text-muted-foreground">{t('Seria {n}', { n: index + 1 })}</span>
                            <span className="tabular-nums">
                              <span className={cn('font-bold', missed && 'text-destructive')}>{reps}</span>
                              {target !== undefined && (
                                <span className="text-muted-foreground">
                                  {' / '}
                                  {index === planned.length - 1 ? `${target}+` : target}
                                </span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  ) : null}

                  {session.kind === 'training' && (
                    <p className="mt-3 text-sm text-muted-foreground">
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

/** Every entry, newest first, paged; a tap opens its sets and lets it be deleted. */
export function PushupsHistory({ sessions, onChanged }: { sessions: PushupSession[]; onChanged: () => void }) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<PushupSession | null>(null);
  const latestPlanEntry = sessions.find(session => session.kind !== 'free' && typeof session.nextLevel === 'number');

  return (
    <>
      <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">
        {sessions.slice(0, limit).map(session => {
          const Icon = KIND_ICONS[session.kind];
          return (
            <button
              key={session.id}
              type="button"
              onClick={() => {
                haptic('tap');
                setSelected(session);
              }}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors active:bg-secondary"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center" style={{ color: PUSHUP_COLOR }}>
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-semibold">{sessionTitle(session)}</span>
                  {session.__offline && <CloudOff className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label={t('Czeka na połączenie')} />}
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted-foreground first-letter:uppercase">{sessionSubtitle(session)}</span>
                {session.kind !== 'start' && session.sets.length > 0 && (
                  <span className="mt-1 block truncate text-xs tabular-nums text-muted-foreground">{formatSets(session.sets)}</span>
                )}
              </span>
              {session.kind !== 'start' ? (
                <span className="shrink-0 text-right">
                  <span className="block font-display text-xl font-bold leading-none tabular-nums">{session.total}</span>
                  <span className="mt-1 block text-xs font-semibold text-muted-foreground">{session.kind === 'test' ? t('max') : t('razem')}</span>
                </span>
              ) : null}
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70" />
            </button>
          );
        })}
      </div>
      {sessions.length > limit && (
        <Button variant="outline" className="mt-3 w-full" onClick={() => setLimit(value => value + PAGE_SIZE)}>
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
    </>
  );
}
