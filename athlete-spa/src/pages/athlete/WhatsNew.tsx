import { useEffect, useRef } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/section';
import { UpdateCard } from '@/components/whats-new/UpdateCard';
import { useProductUpdates } from '@/lib/product-updates';
import { Sparkles } from '@/components/icons';
import { t } from '@/i18n';
import { ScreenLoadError } from '@/components/ui/states';

/** Every announcement, newest first. Opening the screen counts as having seen them. */
export default function WhatsNewPage() {
  const { updates, isLoading, failed, retry, markSeen } = useProductUpdates();

  // Which entries were new on arrival, kept so their badge survives being marked as seen.
  const newOnArrival = useRef<Set<string> | null>(null);
  if (!isLoading && newOnArrival.current === null) {
    newOnArrival.current = new Set(updates.filter(update => update.isNew).map(update => update.id));
  }

  useEffect(() => {
    if (!isLoading && updates.some(update => update.isNew)) void markSeen(updates[0].publishedAt);
  }, [isLoading, updates, markSeen]);

  if (isLoading) {
    return (
      <div className="page space-y-4" aria-busy="true">
        {[0, 1].map(row => (
          <div key={row} className="space-y-3 rounded-2xl bg-card p-4">
            <Skeleton className="aspect-[2/1] w-full rounded-2xl" />
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-4 w-full" />
          </div>
        ))}
      </div>
    );
  }

  if (failed) return <ScreenLoadError onRetry={retry} />;

  if (updates.length === 0) {
    return (
      <div className="page">
        <EmptyState icon={Sparkles} title={t('Na razie bez nowości')} description={t('Napiszemy tutaj, gdy w aplikacji pojawi się coś nowego.')} />
      </div>
    );
  }

  return (
    <div data-tour="whatsnew-list" className="page space-y-4">
      {updates.map(update => (
        <div key={update.id} className="rounded-2xl bg-card p-4">
          <UpdateCard update={update} highlight={newOnArrival.current?.has(update.id)} />
        </div>
      ))}
    </div>
  );
}
