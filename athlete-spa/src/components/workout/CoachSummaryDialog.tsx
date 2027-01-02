import { useEffect, useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useDoc, useUser } from '@/lib/db-hooks';
import { apiFetch, resolveMediaUrl } from '@/lib/api-client';
import type { UserProfile } from '@/lib/types';
import { t } from '@/i18n';
import { Dumbbell } from '@/components/icons';

/**
 * AI coach's take on a finished workout or run: the trainer's avatar next to a chat
 * bubble. The summary is generated on the first open and stored on the session by
 * the API, so every later open (here or on another device) reads it back.
 */
export function CoachSummaryDialog({
  path,
  body,
  title,
  savedSummary,
  open,
  onOpenChange,
}: {
  /** Endpoint that writes the summary, and what it needs besides the session itself. */
  path: string;
  body?: unknown;
  title: string;
  savedSummary?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user } = useUser();
  const { data: profile } = useDoc<UserProfile>('users', user?.uid ?? null);
  // Athletes with their own trainer see that trainer's face; others get the generic coach.
  const { data: trainer } = useDoc<UserProfile>('users', profile?.trainerId ?? null);

  const [summary, setSummary] = useState<string | null>(savedSummary ?? null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (savedSummary) setSummary(savedSummary);
  }, [savedSummary]);

  const loadSummary = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await apiFetch(path, {
        method: 'POST',
        ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      });
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const data = await response.json();
      setSummary(data.summary);
    } catch {
      setError(t('Trener chwilowo nie odpowiada. Spróbuj ponownie za chwilę.'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (open && !summary && !isLoading && !error) loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, summary]);

  const coachName = trainer?.name || t('Trener');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">{t('Analiza treningu przygotowana przez trenera AI')}</DialogDescription>
        </DialogHeader>
        <div className="flex items-start gap-3">
          <Avatar className="h-14 w-14 shrink-0">
            {trainer?.avatarUrl && <AvatarImage src={resolveMediaUrl(trainer.avatarUrl)} alt={coachName} className="object-cover" />}
            <AvatarFallback>{trainer ? coachName.charAt(0) : <Dumbbell className="h-6 w-6" />}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="mb-1 eyebrow">{coachName}</p>
            <div className="rounded-2xl rounded-tl-none bg-muted p-4 text-sm leading-relaxed">
              {isLoading ? (
                <div className="space-y-2" aria-label={t('Trener pisze…')}>
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              ) : error ? (
                <div className="space-y-3">
                  <p className="text-destructive">{error}</p>
                  <Button size="sm" variant="secondary" onClick={loadSummary}>{t('Spróbuj ponownie')}</Button>
                </div>
              ) : (
                <p className="whitespace-pre-line">{summary}</p>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
