import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, MessageSquare, Send } from '@/components/icons';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Chip, ChipRow } from '@/components/ui/filter-chips';
import { useCreateDoc, useUser } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import type { UserProfile } from '@/lib/types';
import { t, tv } from '@/i18n';
import { INQUIRY_GOALS } from './trainer-meta';
import { Label } from '@/components/ui/label';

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
      <SheetContent>
        {sent ? (
          <div className="flex flex-col items-center py-6 text-center">
            <span className="grid h-16 w-16 place-items-center text-volt">
              <CheckCircle2 className="h-8 w-8" />
            </span>
            <SheetTitle>{t('Zapytanie wysłane')}</SheetTitle>
            <SheetDescription className="mt-1 max-w-xs">
              {t('{name} dostanie Twoją wiadomość i odpowie w czacie. Możesz też od razu napisać dalej.', { name: trainer.name })}
            </SheetDescription>
            <Button asChild className="mt-6 w-full">
              <Link to={`/athlete/chat?userId=${trainer.id}`}>
                <MessageSquare className="h-4 w-4" /> {t('Przejdź do czatu')}
              </Link>
            </Button>
            <Button variant="ghost" className="mt-2 w-full" onClick={() => onOpenChange(false)}>
              {t('Zamknij')}
            </Button>
          </div>
        ) : (
          <>
            <SheetHeader className="mb-5">
              <SheetTitle>{t('Zapytaj o współpracę')}</SheetTitle>
              <SheetDescription>
                {t('Powiedz trenerowi, nad czym chcesz pracować — łatwiej dobierze plan i odpisze konkretnie.')}
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-5">
              <div>
                <p className="mb-2 eyebrow">{t('Twój cel')}</p>
                <ChipRow wrap label={t('Twój cel')}>
                  {INQUIRY_GOALS.map(g => (
                    <Chip key={g} active={goal === g} onClick={() => setGoal(g)}>
                      {tv(g)}
                    </Chip>
                  ))}
                </ChipRow>
              </div>

              <div>
                <Label htmlFor="inquiry-message" className="mb-2 block">
                  {t('Wiadomość')}
                </Label>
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

              <Button className="w-full" disabled={!canSend} onClick={submit} loading={isLoading}>{!isLoading && <Send className="h-4 w-4" />}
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
