import { useState } from 'react';
import useSWR from 'swr';
import { Star } from '@/components/icons';
import { apiFetch } from '@/lib/api-client';
import { jsonFetcher } from '@/lib/db-hooks';
import { haptic } from '@/lib/haptics';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { Section, Testimonials, type Testimonial } from '@/components/trainers/TrainerProfileSections';
import { formatDate, formatDecimal, plural, t } from '@/i18n';
import { EmptyState } from '@/components/ui/section';

interface TrainerReview {
  id: string;
  rating: number;
  text: string;
  athleteName: string;
  createdAt: string;
  updatedAt: string;
  mine: boolean;
}

export interface ReviewsResponse {
  reviews: TrainerReview[];
  average: number | null;
  count: number;
}

const MAX_TEXT = 600;
export const reviewsKey = (trainerId: string) => `/api/trainers/${trainerId}/reviews`;

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={t('Ocena {value} z 5', { value })}>
      {[1, 2, 3, 4, 5].map(n => (
        <Star
          key={n}
          className={cn('h-4 w-4', n <= Math.round(value) ? 'fill-volt text-volt' : 'text-muted-foreground/40', className)}
        />
      ))}
    </span>
  );
}

/**
 * Opinie o trenerze. Każdy je widzi; dodać (albo zmienić) może tylko podopieczny
 * przypisany do tego trenera.
 */
export function TrainerReviews({ trainerId, canReview, testimonials = [] }: { trainerId: string; canReview: boolean; /** Quotes the trainer put on the card; they close the same section. */ testimonials?: Testimonial[] }) {
  const { data, mutate, isLoading } = useSWR<ReviewsResponse>(reviewsKey(trainerId), jsonFetcher);
  const { toast } = useToast();
  const mine = data?.reviews.find(review => review.mine);
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  const showForm = canReview && (!mine || editing);

  const startEditing = () => {
    setRating(mine?.rating ?? 0);
    setText(mine?.text ?? '');
    setEditing(true);
  };

  const submit = async () => {
    if (!rating || saving) return;
    setSaving(true);
    try {
      const response = await apiFetch(reviewsKey(trainerId), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, text: text.trim() }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || t('Nie udało się zapisać opinii.'));
      await mutate();
      setEditing(false);
      haptic('success');
      toast({ title: t('Dziękujemy!'), description: t('Twoja opinia została zapisana.') });
    } catch (error) {
      toast({
        title: t('Nie udało się zapisać opinii'),
        description: error instanceof Error ? error.message : t('Spróbuj ponownie.'),
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Section title={t('Opinie podopiecznych')}>
      {data && data.count > 0 && data.average !== null && (
        <div className="mb-4 flex items-end gap-3">
          <span className="num text-[3.25rem]">{formatDecimal(data.average, 1)}</span>
          <div className="pb-1">
            <Stars value={data.average} />
            <p className="eyebrow mt-1">{plural(data.count, 'opinia', 'opinie', 'opinii')}</p>
          </div>
        </div>
      )}

      {canReview && !showForm && mine && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-md border border-border p-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold">{t('Twoja opinia')}</p>
            <Stars value={mine.rating} className="mt-1 h-3.5 w-3.5" />
          </div>
          <Button variant="outline" size="sm" onClick={startEditing}>{t('Zmień')}</Button>
        </div>
      )}

      {showForm && (
        <div className="mb-4 space-y-3 rounded-md border border-border p-4">
          <p className="text-sm font-semibold">{mine ? t('Zmień opinię') : t('Dodaj opinię')}</p>
          <div role="radiogroup" aria-label={t('Ocena trenera')} className="flex gap-1">
            {[1, 2, 3, 4, 5].map(n => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={t('{n} z 5', { n })}
                onClick={() => {
                  haptic('tap');
                  setRating(n);
                }}
                className="grid h-10 w-10 place-items-center rounded-full press"
              >
                <Star className={cn('h-7 w-7', n <= rating ? 'fill-volt text-volt' : 'text-muted-foreground/40')} />
              </button>
            ))}
          </div>
          <Textarea
            value={text}
            onChange={e => setText(e.target.value.slice(0, MAX_TEXT))}
            placeholder={t('Co pomogło Ci w pracy z trenerem? (opcjonalnie)')}
            rows={3}
          />
          <p className="text-right text-xs text-muted-foreground">{text.length}/{MAX_TEXT}</p>
          <div className="flex justify-end gap-2">
            {mine && (
              <Button variant="secondary" onClick={() => setEditing(false)} disabled={saving}>{t('Anuluj')}</Button>
            )}
            <Button onClick={submit} disabled={!rating || saving}>
              {mine ? t('Zapisz zmiany') : t('Dodaj opinię')}
            </Button>
          </div>
        </div>
      )}

      {isLoading && !data && <Skeleton className="h-24 rounded-md" />}

      {data && data.reviews.length === 0 && testimonials.length === 0 && (
        <EmptyState title={t('Brak opinii')} description={t('Nie ma jeszcze opinii o tym trenerze.')} />
      )}

      {data && data.reviews.length > 0 && (
        <ul className="stagger-rise divide-y divide-border border-y border-border">
          {data.reviews.map(review => (
            <li key={review.id} className="py-4">
              <div className="flex items-center justify-between gap-3">
                <Stars value={review.rating} className="h-3.5 w-3.5" />
                <span className="text-xs text-muted-foreground">
                  {formatDate(new Date(review.createdAt), 'd MMM yyyy')}
                </span>
              </div>
              {review.text && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{review.text}</p>}
              <p className="font-label mt-2 text-[11px] font-semibold text-muted-foreground">
                {review.athleteName}{review.mine && ` · ${t('Ty')}`}
              </p>
            </li>
          ))}
        </ul>
      )}

      {testimonials.length > 0 && (
        <div className={cn(data && data.reviews.length > 0 && 'mt-5')}>
          <p className="eyebrow mb-3">{t('Wybrane przez trenera')}</p>
          <Testimonials items={testimonials} />
        </div>
      )}
    </Section>
  );
}
