import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Loader2, MessageSquare, Send } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useCreateDoc, useUser } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import type { UserProfile } from '@/lib/types';
import { t, tv } from '@/i18n';
import { INQUIRY_GOALS } from './trainer-meta';

const MAX_MESSAGE = 1000;

interface TrainerInquirySheetProps {
  trainer: Pick<UserProfile, 'id' | 'name'>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Offer the athlete asked about; pre-fills the message. */
  topic?: string;
}

/** Bottom sheet where an athlete introduces themselves and asks a trainer about working together. */
export function TrainerInquirySheet({ trainer, open, onOpenChange, topic }: TrainerInquirySheetProps) {
  const { user } = useUser();
  const { toast } = useToast();
  const { createDoc, isLoading } = useCreateDoc();
  const [goal, setGoal] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  // A fresh form every time the sheet opens; the topic only seeds the message.
  useEffect(() => {
    if (!open) return;
    setSent(false);
    setGoal(null);
    setMessage(topic ? t('Interesuje mnie: {topic}. ', { topic }) : '');
  }, [open, topic]);

  const canSend = !!goal && message.trim().length >= 10 && !isLoading;

  const submit = async () => {
    if (!user || !goal) return;
    try {
      await createDoc('trainerRequests', {
        athleteId: user.uid,
        athleteName: user.name,
        trainerId: trainer.id,
        goal,
        message: message.trim(),
        status: 'pending',
      });
      haptic('success');
      setSent(true);
    } catch {
      toast({
        title: t('Nie udało się wysłać zapytania'),
        description: t('Sprawdź połączenie i spróbuj ponownie.'),
        variant: 'destructive',
      });
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5"
      >
        {sent ? (
          <div className="flex flex-col items-center py-6 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-volt/15 text-volt">
              <CheckCircle2 className="h-8 w-8" />
            </span>
            <SheetTitle className="mt-4 font-headline text-2xl font-bold">{t('Zapytanie wysłane')}</SheetTitle>
            <SheetDescription className="mt-1 max-w-xs">
              {t('{name} dostanie Twoją wiadomość i odpowie w czacie. Możesz też od razu napisać dalej.', { name: trainer.name })}
            </SheetDescription>
            <Button asChild className="mt-6 h-12 w-full text-base">
              <Link to={`/athlete/chat?userId=${trainer.id}`}>
                <MessageSquare className="mr-2 h-4 w-4" /> {t('Przejdź do czatu')}
              </Link>
            </Button>
            <Button variant="ghost" className="mt-2 w-full" onClick={() => onOpenChange(false)}>
              {t('Zamknij')}
            </Button>
          </div>
        ) : (
          <>
            <SheetHeader className="mb-5 text-left">
              <SheetTitle className="font-headline text-2xl font-bold">{t('Zapytaj o współpracę')}</SheetTitle>
              <SheetDescription>
                {t('Powiedz trenerowi, nad czym chcesz pracować — łatwiej dobierze plan i odpisze konkretnie.')}
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-5">
              <div>
                <p className="mb-2 text-xs font-semibold text-muted-foreground">{t('Twój cel')}</p>
                <div className="flex flex-wrap gap-2">
                  {INQUIRY_GOALS.map(g => (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={goal === g}
                      onClick={() => setGoal(g)}
                      className={cn(
                        'rounded-full border px-4 py-2 text-sm font-semibold transition-colors active:scale-95',
                        goal === g
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border/70 bg-card text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {tv(g)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="inquiry-message" className="mb-2 block text-xs font-semibold text-muted-foreground">
                  {t('Wiadomość')}
                </label>
                <Textarea
                  id="inquiry-message"
                  value={message}
                  onChange={e => setMessage(e.target.value.slice(0, MAX_MESSAGE))}
                  rows={5}
                  placeholder={t('Opisz doświadczenie, ile razy w tygodniu możesz trenować i czego oczekujesz.')}
                  className="rounded-2xl"
                />
                <p className="mt-1 text-right text-xs text-muted-foreground">
                  {message.length}/{MAX_MESSAGE}
                </p>
              </div>

              <Button className="h-12 w-full text-base" disabled={!canSend} onClick={submit}>
                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                {t('Wyślij zapytanie')}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                {t('Wysyłając zapytanie, udostępniasz trenerowi swoje imię i treść wiadomości.')}
              </p>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
