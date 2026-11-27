import { AnimatePresence, motion } from 'framer-motion';
import { CloudOff, UploadCloud } from 'lucide-react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { usePendingMutations } from '@/hooks/usePendingMutations';
import { plural, t } from '@/i18n';

/**
 * Strip under the header reporting connectivity and unsent work.
 *
 * Without it a failed fetch is indistinguishable from "you have no data": the
 * screens render their empty states and the athlete has no way to tell that
 * what they are looking at is a cached snapshot rather than the truth — nor
 * that the set they just logged is still sitting in a queue.
 */
export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  const pending = usePendingMutations();

  // Once back online with nothing queued there is nothing left to report.
  const visible = !isOnline || pending > 0;
  // The verb agrees with the count too, so the whole phrase is the plural form.
  const pendingText = plural(pending, 'zmiana czeka na wysłanie', 'zmiany czekają na wysłanie', 'zmian czeka na wysłanie');

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          role="status"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className={
            isOnline
              ? 'app-column fixed inset-x-0 top-[var(--app-top)] z-20 overflow-hidden bg-primary text-primary-foreground'
              : 'app-column fixed inset-x-0 top-[var(--app-top)] z-20 overflow-hidden bg-food text-black'
          }
        >
          <div className="flex items-center justify-center gap-2 px-4 py-2 text-center">
            {isOnline ? (
              <UploadCloud className="h-3.5 w-3.5 shrink-0 animate-pulse" />
            ) : (
              <CloudOff className="h-3.5 w-3.5 shrink-0" />
            )}
            <p className="text-xs font-semibold leading-tight">
              {isOnline
                ? t('Synchronizacja — {pending}', { pending: pendingText })
                : pending > 0
                  ? t('Brak połączenia — {pending}', { pending: pendingText })
                  : t('Brak połączenia — widzisz ostatnio zapisane dane')}
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
