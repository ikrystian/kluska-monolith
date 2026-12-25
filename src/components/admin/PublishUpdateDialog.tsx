'use client';

import { useEffect, useState } from 'react';
import { Loader2, Mail, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { UPDATE_AUDIENCE_LABEL, type ProductUpdateData, type UpdateLanguage } from '@/lib/product-updates';

interface Recipients {
  app: number;
  notification: number;
  email: number;
}

interface PublishUpdateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  update: ProductUpdateData | null;
  onPublished: (update: ProductUpdateData) => void;
}

const TEST_LANGUAGES: Record<UpdateLanguage, string> = { pl: 'Polski', en: 'English', de: 'Deutsch' };

/** The time `datetime-local` shows for "in an hour", in the admin's own time zone. */
function defaultSchedule(): string {
  const date = new Date(Date.now() + 60 * 60_000);
  date.setMinutes(0, 0, 0);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const people = (count: number) => `${count.toLocaleString('pl-PL')} ${count === 1 ? 'osoba' : 'os.'}`;

export function PublishUpdateDialog({ open, onOpenChange, update, onPublished }: PublishUpdateDialogProps) {
  const { toast } = useToast();
  const [schedule, setSchedule] = useState(false);
  const [publishAt, setPublishAt] = useState(defaultSchedule);
  const [notification, setNotification] = useState(true);
  const [email, setEmail] = useState(false);
  const [recipients, setRecipients] = useState<Recipients | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testLanguage, setTestLanguage] = useState<UpdateLanguage>('pl');

  useEffect(() => {
    if (!open || !update) return;
    setSchedule(update.status === 'scheduled');
    setPublishAt(update.publishAt ? toLocalInput(update.publishAt) : defaultSchedule());
    setNotification(update.channels.notification || update.status !== 'scheduled');
    setEmail(update.channels.email);
    setRecipients(null);

    let cancelled = false;
    fetch(`/api/admin/product-updates/${update.id}/recipients`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => !cancelled && setRecipients(data?.recipients ?? null))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, update]);

  if (!update) return null;

  const handleTest = async () => {
    setIsTesting(true);
    try {
      const response = await fetch(`/api/admin/product-updates/${update.id}/test-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: testLanguage }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || 'Nie udało się wysłać wiadomości.');
      toast({ title: 'Wysłano', description: `Testowy e-mail poszedł na ${data.to}.` });
    } catch (error) {
      toast({
        title: 'Błąd',
        description: error instanceof Error ? error.message : 'Nie udało się wysłać wiadomości.',
        variant: 'destructive',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handlePublish = async () => {
    setIsPublishing(true);
    try {
      const response = await fetch(`/api/admin/product-updates/${update.id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publishAt: schedule ? new Date(publishAt).toISOString() : null,
          notification,
          email,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || 'Nie udało się opublikować nowości.');

      const saved = data.update as ProductUpdateData;
      toast({
        title: saved.status === 'scheduled' ? 'Zaplanowano' : 'Opublikowano',
        description:
          saved.status === 'scheduled'
            ? 'Nowość pojawi się o wybranej porze.'
            : notification || email
              ? 'Nowość jest widoczna w aplikacji, a wpisy i e-maile są rozsyłane w tle.'
              : 'Nowość jest widoczna w aplikacji.',
      });
      onOpenChange(false);
      onPublished(saved);
    } catch (error) {
      toast({
        title: 'Błąd',
        description: error instanceof Error ? error.message : 'Nie udało się opublikować nowości.',
        variant: 'destructive',
      });
    } finally {
      setIsPublishing(false);
    }
  };

  const scheduleInvalid = schedule && (!publishAt || new Date(publishAt).getTime() <= Date.now());

  return (
    <Dialog open={open} onOpenChange={(next) => !isPublishing && onOpenChange(next)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Opublikuj „{update.title}”</DialogTitle>
          <DialogDescription>
            Odbiorcy: {UPDATE_AUDIENCE_LABEL[update.audience].toLowerCase()}. Okno „Co nowego” zobaczą wszyscy, także goście; wpis w dzwonku i e-mail
            dostają tylko konta z potwierdzonym adresem.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-3 rounded-lg border p-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="publish-schedule" className="cursor-pointer">Zaplanuj na później</Label>
                <p className="text-xs text-muted-foreground">Wyłączone: publikacja od razu.</p>
              </div>
              <Switch id="publish-schedule" checked={schedule} onCheckedChange={setSchedule} />
            </div>
            {schedule && (
              <div className="space-y-2">
                <Label htmlFor="publish-at">Kiedy</Label>
                <Input id="publish-at" type="datetime-local" value={publishAt} onChange={(event) => setPublishAt(event.target.value)} />
                {scheduleInvalid && <p className="text-xs text-destructive">Wybierz moment w przyszłości.</p>}
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-lg border p-3">
            <p className="text-sm font-semibold">Dodatkowo powiadom</p>
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="publish-notification" className="cursor-pointer">Wpis w dzwonku i push na telefon</Label>
                <p className="text-xs text-muted-foreground">
                  {recipients ? `Dostanie ${people(recipients.notification)}.` : 'Liczę odbiorców…'}
                </p>
              </div>
              <Switch id="publish-notification" checked={notification} onCheckedChange={setNotification} />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="publish-email" className="cursor-pointer">E-mail</Label>
                <p className="text-xs text-muted-foreground">
                  {recipients
                    ? `Dostanie ${people(recipients.email)} — wszyscy, którzy nie wyłączyli e-maili o nowościach.`
                    : 'Liczę odbiorców…'}
                </p>
              </div>
              <Switch id="publish-email" checked={email} onCheckedChange={setEmail} />
            </div>
            {email && (
              <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Zobacz, jak wygląda, zanim pójdzie do wszystkich:</span>
                <Select value={testLanguage} onValueChange={(value) => setTestLanguage(value as UpdateLanguage)}>
                  <SelectTrigger className="h-8 w-[110px]" aria-label="Język e-maila testowego">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(TEST_LANGUAGES) as UpdateLanguage[]).map((code) => (
                      <SelectItem key={code} value={code}>
                        {TEST_LANGUAGES[code]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button type="button" size="sm" variant="outline" disabled={isTesting} onClick={handleTest}>
                  {isTesting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                  Wyślij do mnie
                </Button>
              </div>
            )}
          </div>

          {email && recipients && recipients.email > 0 && !schedule && (
            <p className="rounded-lg bg-primary/10 p-3 text-sm">
              E-mail pójdzie od razu do <strong>{people(recipients.email)}</strong>. Tej wysyłki nie da się cofnąć.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" disabled={isPublishing} onClick={() => onOpenChange(false)}>
            Anuluj
          </Button>
          <Button type="button" disabled={isPublishing || scheduleInvalid} onClick={handlePublish}>
            {isPublishing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            {schedule ? 'Zaplanuj publikację' : 'Opublikuj teraz'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
