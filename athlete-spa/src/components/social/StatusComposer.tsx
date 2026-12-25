import { useState, type FormEvent } from 'react';
import { useSWRConfig } from 'swr';
import { Camera, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { apiFetch } from '@/lib/api-client';
import { toast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { SOCIAL_KEYS, type SocialUserSummary } from '@/lib/friends';
import { SocialAvatar } from './SocialAvatar';
import { t } from '@/i18n';

const MAX_STATUS_LENGTH = 280;

const QUICK_PROMPTS = [
  t('🔥 Mocny trening za mną!'),
  t('🏃 Bieg zaliczony'),
  t('💪 Nowy rekord życiowy!'),
  t('🔋 Dzień regeneracji'),
];

/** One line until it is tapped; then prompts, the character count and the publish button appear. */
export function StatusComposer({ meSummary, onCreatePost }: { meSummary?: SocialUserSummary; onCreatePost?: () => void }) {
  const { mutate } = useSWRConfig();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const trimmed = text.trim();
  const remaining = MAX_STATUS_LENGTH - text.length;
  const expanded = focused || text.length > 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed || trimmed.length > MAX_STATUS_LENGTH) return;

    setIsPosting(true);
    try {
      const response = await apiFetch(SOCIAL_KEYS.statuses, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
      });
      if (!response.ok) throw new Error(`Request failed: ${response.status}`);
      haptic('tap');
      setText('');
      setFocused(false);
      await mutate(SOCIAL_KEYS.statuses);
    } catch (error) {
      console.error('Failed to post status:', error);
      toast({
        title: t('Błąd'),
        description: t('Nie udało się opublikować statusu. Spróbuj ponownie.'),
        variant: 'destructive',
      });
    } finally {
      setIsPosting(false);
    }
  };

  const applyQuickPrompt = (prompt: string) => {
    setText(prev => {
      const next = prev.trim() ? `${prev.trim()} ${prompt}` : prompt;
      return next.slice(0, MAX_STATUS_LENGTH);
    });
    setFocused(true);
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl bg-card p-2.5">
      <div className={cn('flex gap-3', expanded ? 'items-start' : 'items-center')}>
        {meSummary && <SocialAvatar user={meSummary} className="h-10 w-10 shrink-0" />}
        <label htmlFor="friends-status" className="sr-only">
          {t('Twój status')}
        </label>
        <Textarea
          id="friends-status"
          value={text}
          onFocus={() => setFocused(true)}
          onChange={e => setText(e.target.value)}
          maxLength={MAX_STATUS_LENGTH}
          rows={expanded ? 3 : 1}
          placeholder={expanded ? t('Jak poszedł trening? Napisz znajomym…') : t('Jak poszedł trening?')}
          className={cn(
            'min-h-0 min-w-0 flex-1 resize-none border-0 bg-transparent bg-none px-0 py-2 text-[15px] shadow-none focus-visible:ring-0 focus-visible:ring-offset-0',
            !expanded && 'overflow-hidden placeholder:whitespace-nowrap'
          )}
        />
        {onCreatePost && (
          <button
            type="button"
            onClick={onCreatePost}
            aria-label={t('Dodaj zdjęcie lub film')}
            className="press grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-foreground"
          >
            <Camera className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>

      {expanded && (
        <>
          <div className="no-scrollbar -mx-2.5 mt-2 flex gap-2 overflow-x-auto px-2.5">
            {QUICK_PROMPTS.map(prompt => (
              <button
                key={prompt}
                type="button"
                onClick={() => applyQuickPrompt(prompt)}
                className="press h-9 shrink-0 rounded-full bg-secondary px-3.5 text-xs font-medium"
              >
                {prompt}
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-end gap-3">
            <span className={cn('text-xs tabular-nums', remaining < 20 ? 'text-primary' : 'text-muted-foreground')}>{remaining}</span>
            <Button type="submit" size="sm" disabled={!trimmed || isPosting} className="h-10 gap-1.5 px-4">
              {isPosting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {t('Opublikuj')}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
