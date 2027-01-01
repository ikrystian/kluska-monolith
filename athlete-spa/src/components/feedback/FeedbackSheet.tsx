import { useEffect, useState } from 'react';
import { Bug, CheckCircle2, Lightbulb, Loader2, Send } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api-client';
import { collectClientInfo, type ClientInfo } from '@/lib/client-info';
import { haptic } from '@/lib/haptics';
import { APP_VERSION } from '@/lib/product-updates';
import { t } from '@/i18n';

/** The same limits as the backend's `models/FeedbackReport.ts`. */
const MIN_MESSAGE = 5;
const MAX_MESSAGE = 2000;

type FeedbackType = 'bug' | 'suggestion';

const TYPE_OPTIONS = [
  { value: 'bug', label: t('Błąd'), icon: Bug },
  { value: 'suggestion', label: t('Sugestia'), icon: Lightbulb },
] as const;

/** Only what helps to repeat the bug; the note under the button tells the athlete about it. */
async function reportedClient(): Promise<Partial<ClientInfo>> {
  const { platform, appVersion, appBuild, osName, osVersion, manufacturer, model, webViewVersion, language } =
    await collectClientInfo();
  return { platform, appVersion: appVersion ?? APP_VERSION, appBuild, osName, osVersion, manufacturer, model, webViewVersion, language };
}

interface FeedbackSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** "Zgłoś błąd": says this is the app's first version and takes a bug or a suggestion for the admin panel. */
export function FeedbackSheet({ open, onOpenChange }: FeedbackSheetProps) {
  const { toast } = useToast();
  const [type, setType] = useState<FeedbackType>('bug');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  // Only the thank-you is cleared: an unsent message waits for the next time the sheet opens.
  useEffect(() => {
    if (open) setSent(false);
  }, [open]);

  const canSend = message.trim().length >= MIN_MESSAGE && !sending;

  const submit = async () => {
    setSending(true);
    try {
      const response = await apiFetch(
        '/api/feedback',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type, message: message.trim(), client: await reportedClient() }),
        },
        // Nothing the app shows depends on it.
        { affects: () => false }
      );
      if (!response.ok) {
        toast({
          title: t('Nie udało się wysłać zgłoszenia'),
          description:
            response.status === 429
              ? t('Wysłano już dużo zgłoszeń. Spróbuj ponownie później.')
              : t('Spróbuj ponownie za chwilę.'),
          variant: 'destructive',
        });
        return;
      }
      haptic('success');
      setMessage('');
      setType('bug');
      setSent(true);
    } catch {
      toast({
        title: t('Nie udało się wysłać zgłoszenia'),
        description: t('Sprawdź połączenie i spróbuj ponownie.'),
        variant: 'destructive',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom">
        {sent ? (
          <div className="flex flex-col items-center py-6 text-center">
            <CheckCircle2 aria-hidden className="h-10 w-10 text-volt" />
            <SheetTitle className="mt-4 text-2xl">{t('Dziękujemy za zgłoszenie!')}</SheetTitle>
            <SheetDescription className="mt-1 max-w-xs">
              {t('Przeczytamy je i wykorzystamy przy kolejnych wersjach aplikacji.')}
            </SheetDescription>
            <Button className="mt-6 h-12 w-full text-base" onClick={() => onOpenChange(false)}>
              {t('Zamknij')}
            </Button>
          </div>
        ) : (
          <>
            <SheetHeader className="mb-5">
              <SheetTitle className="text-2xl">{t('Zgłoś błąd')}</SheetTitle>
              <SheetDescription>
                {t('To pierwsza wersja aplikacji, więc coś może jeszcze nie działać. Daj nam znać. Sugestie też są mile widziane!')}
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-4">
              <SegmentedControl label={t('Rodzaj zgłoszenia')} options={TYPE_OPTIONS} value={type} onChange={setType} />

              <div>
                <label htmlFor="feedback-message" className="mb-2 block eyebrow">
                  {type === 'bug' ? t('Co nie działa?') : t('Co możemy poprawić?')}
                </label>
                <Textarea
                  id="feedback-message"
                  value={message}
                  onChange={event => setMessage(event.target.value)}
                  maxLength={MAX_MESSAGE}
                  rows={5}
                  placeholder={
                    type === 'bug'
                      ? t('Napisz, na którym ekranie to się stało i co trzeba zrobić, żeby błąd się powtórzył.')
                      : t('Opisz swój pomysł albo to, czego Ci brakuje.')
                  }
                />
                <p className="mt-1 text-right text-xs tabular-nums text-muted-foreground">
                  {message.length}/{MAX_MESSAGE}
                </p>
              </div>

              <Button className="h-12 w-full text-base" disabled={!canSend} onClick={submit}>
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {t('Wyślij zgłoszenie')}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                {t('Dołączymy Twoje konto, wersję aplikacji oraz system i model urządzenia.')}
              </p>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
