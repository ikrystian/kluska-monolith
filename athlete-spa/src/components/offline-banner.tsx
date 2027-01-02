import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight, CloudOff, TriangleAlert, UploadCloud } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { usePendingMutations } from '@/hooks/usePendingMutations';
import { offlineQueue } from '@/lib/offline-queue';
import { cn } from '@/lib/utils';
import { formatDate, plural, t } from '@/i18n';

/** The autosave of a running workout waits for a fraction of a second every time; that is not news. */
const SYNC_NOTICE_DELAY_MS = 3_000;

function useHeldFor(value: boolean, delayMs: number): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!value) {
      setHeld(false);
      return;
    }
    const timer = setTimeout(() => setHeld(true), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return held;
}

/**
 * Strip under the header reporting connectivity and unsent work.
 *
 * Without it a failed fetch is indistinguishable from "you have no data": the
 * screens render their empty states and the athlete has no way to tell that
 * what they are looking at is a cached snapshot rather than the truth — nor
 * that the set they just logged is still sitting in a queue, or that the
 * server refused it.
 */
export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  const { waiting, refused } = usePendingMutations();
  const isSyncing = useHeldFor(isOnline && waiting > 0, SYNC_NOTICE_DELAY_MS);
  const [isOpen, setIsOpen] = useState(false);

  const kind = refused > 0 ? 'refused' : !isOnline ? 'offline' : isSyncing ? 'syncing' : null;
  // The verb agrees with the count too, so the whole phrase is the plural form.
  const pendingText = plural(waiting, 'zmiana czeka na wysłanie', 'zmiany czekają na wysłanie', 'zmian czeka na wysłanie');
  const Icon = kind === 'refused' ? TriangleAlert : kind === 'offline' ? CloudOff : UploadCloud;

  return (
    <>
      <AnimatePresence initial={false}>
        {kind && (
          <motion.div
            id="offline-strip"
            role="status"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className={cn(
              // In the flow, so it pushes the screen down instead of covering it.
              'app-column relative z-20 mt-[var(--content-top)] shrink-0 overflow-hidden',
              kind === 'refused' && 'bg-destructive text-destructive-foreground',
              kind === 'offline' && 'bg-warning text-warning-foreground',
              kind === 'syncing' && 'bg-primary text-primary-foreground'
            )}
          >
            <button
              type="button"
              disabled={kind !== 'refused'}
              onClick={() => setIsOpen(true)}
              className="hit flex w-full items-center justify-center gap-2 px-4 py-2 text-center"
            >
              <Icon className={cn('h-3.5 w-3.5 shrink-0', kind === 'syncing' && 'animate-pulse')} />
              <span className="text-xs font-semibold leading-tight">
                {kind === 'refused'
                  ? plural(refused, 'zmiana nie została zapisana', 'zmiany nie zostały zapisane', 'zmian nie zostało zapisanych')
                  : kind === 'syncing'
                    ? t('Synchronizacja — {pending}', { pending: pendingText })
                    : waiting > 0
                      ? t('Brak połączenia — {pending}', { pending: pendingText })
                      : t('Brak połączenia — widzisz ostatnio zapisane dane')}
              </span>
              {kind === 'refused' && <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <RefusedChangesSheet open={isOpen && refused > 0} onOpenChange={setIsOpen} />
    </>
  );
}

const CHANGE_LABELS: Record<string, string> = {
  workoutLogs: t('Trening'),
  runningSessions: t('Bieg'),
  cyclingSessions: t('Przejażdżka'),
  pushupSessions: t('Pompki'),
  waterEntries: t('Napój'),
  bodyMeasurements: t('Pomiar'),
  habits: t('Nawyk'),
  habitlogs: t('Nawyk'),
};

/** Writes the server refused: they stay on the phone until the athlete sends them again or gives them up. */
function RefusedChangesSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [isSending, setIsSending] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);

  const sendAgain = async () => {
    setIsSending(true);
    await offlineQueue.retryRefused();
    setIsSending(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="space-y-4">
        <SheetHeader>
          <SheetTitle>{t('Niezapisane zmiany')}</SheetTitle>
          <SheetDescription>{t('Serwer ich nie przyjął. Nadal są na tym telefonie, więc możesz wysłać je jeszcze raz.')}</SheetDescription>
        </SheetHeader>
        <ul className="divide-y divide-border">
          {open &&
            offlineQueue.refused().map((entry) => (
              <li key={entry.id} className="flex items-baseline justify-between gap-4 py-3">
                <span className="font-semibold">{CHANGE_LABELS[entry.collection] ?? t('Inna zmiana')}</span>
                <span className="text-sm text-muted-foreground">{formatDate(entry.createdAt, 'd MMMM, HH:mm')}</span>
              </li>
            ))}
        </ul>
        <div className="grid gap-2">
          <Button onClick={sendAgain} disabled={isSending}>
            {t('Wyślij ponownie')}
          </Button>
          <Button variant="ghost" className="text-destructive" onClick={() => setIsConfirming(true)} disabled={isSending}>
            {t('Usuń z telefonu')}
          </Button>
        </div>
        <ConfirmDialog
          open={isConfirming}
          onOpenChange={setIsConfirming}
          title={t('Usunąć niezapisane zmiany?')}
          description={t('Nie da się ich potem odzyskać.')}
          confirmLabel={t('Usuń')}
          onConfirm={() => offlineQueue.discardRefused()}
        />
      </SheetContent>
    </Sheet>
  );
}
