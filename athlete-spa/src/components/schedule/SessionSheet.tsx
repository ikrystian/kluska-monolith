import { useState } from 'react';
import { addMinutes, format } from 'date-fns';
import { Check, Pencil, Trash2 } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SectionHeader } from '@/components/ui/section';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api-client';
import { formatDate, t } from '@/i18n';

export interface TrainingSessionData {
  id: string;
  trainerId: string;
  trainerName: string;
  athleteId: string;
  athleteName: string;
  title: string;
  description?: string;
  date: string;
  duration: number;
  location?: string;
  status: 'scheduled' | 'confirmed' | 'completed' | 'cancelled';
  notes?: string;
}

type Status = TrainingSessionData['status'];

const STATUS: Record<Status, { label: string; badge: 'secondary' | 'default' | 'volt' | 'destructive' }> = {
  scheduled: { label: t('Czeka na potwierdzenie'), badge: 'secondary' },
  confirmed: { label: t('Potwierdzona'), badge: 'default' },
  completed: { label: t('Ukończona'), badge: 'volt' },
  cancelled: { label: t('Anulowana'), badge: 'destructive' },
};

type Draft = Pick<TrainingSessionData, 'title' | 'description' | 'location' | 'notes' | 'status'>;

interface SessionSheetProps {
  session: TrainingSessionData | null;
  onOpenChange: (open: boolean) => void;
  onUpdate: () => void;
  /** The trainer edits and removes the session, the athlete confirms it. */
  isTrainer: boolean;
}

/** A session with a trainer: when, where, its status, and what the person looking at it can do with it. */
export function SessionSheet({ session, onOpenChange, onUpdate, isTrainer }: SessionSheetProps) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const close = () => {
    setDraft(null);
    onOpenChange(false);
  };

  const send = async (init: RequestInit, done: string, failed: string) => {
    if (!session) return false;
    setIsSaving(true);
    try {
      const response = await apiFetch(`/api/trainer/sessions/${session.id}`, init);
      if (!response.ok) throw new Error(`Status ${response.status}`);
      toast({ title: done, variant: 'success' });
      onUpdate();
      return true;
    } catch (error) {
      console.error('Session update failed:', error);
      toast({ title: failed, variant: 'destructive' });
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const patch = (body: Partial<TrainingSessionData>, done: string, failed: string) =>
    send({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, done, failed);

  const confirm = async () => {
    if (await patch({ status: 'confirmed' }, t('Udział w sesji potwierdzony'), t('Nie udało się potwierdzić sesji'))) close();
  };
  const save = async () => {
    if (draft && (await patch(draft, t('Sesja została zaktualizowana'), t('Nie udało się zaktualizować sesji')))) close();
  };
  const remove = async () => {
    if (await send({ method: 'DELETE' }, t('Sesja została usunięta'), t('Nie udało się usunąć sesji'))) close();
  };

  const field = (key: 'title' | 'location', label: string) =>
    draft && (
      <div className="space-y-2">
        <Label htmlFor={`session-${key}`}>{label}</Label>
        <Input id={`session-${key}`} value={draft[key] ?? ''} onChange={event => setDraft({ ...draft, [key]: event.target.value })} />
      </div>
    );
  const area = (key: 'description' | 'notes', label: string) =>
    draft && (
      <div className="space-y-2">
        <Label htmlFor={`session-${key}`}>{label}</Label>
        <Textarea id={`session-${key}`} value={draft[key] ?? ''} onChange={event => setDraft({ ...draft, [key]: event.target.value })} />
      </div>
    );

  const date = session ? new Date(session.date) : null;
  const facts: [string, string | undefined][] =
    session && date
      ? [
          [t('Godzina'), `${format(date, 'HH:mm')}–${format(addMinutes(date, session.duration), 'HH:mm')}`],
          isTrainer ? [t('Sportowiec'), session.athleteName] : [t('Trener'), session.trainerName],
          [t('Miejsce'), session.location],
        ]
      : [];

  return (
    <Sheet open={!!session} onOpenChange={open => !open && close()}>
      <SheetContent>
        {session && date && (
          <>
            <SheetHeader>
              {!draft && <Badge variant={STATUS[session.status].badge} className="w-fit">{STATUS[session.status].label}</Badge>}
              <SheetTitle>{draft ? t('Edytuj sesję') : session.title}</SheetTitle>
              <SheetDescription className="first-letter:uppercase">{formatDate(date, 'EEEE, d MMMM yyyy')}</SheetDescription>
            </SheetHeader>

            {draft ? (
              <div className="mt-5 space-y-4">
                {field('title', t('Tytuł'))}
                {area('description', t('Opis'))}
                {field('location', t('Miejsce'))}
                <div className="space-y-2">
                  <Label htmlFor="session-status">{t('Status')}</Label>
                  <Select value={draft.status} onValueChange={status => setDraft({ ...draft, status: status as Status })}>
                    <SelectTrigger id="session-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(STATUS) as Status[]).map(status => (
                        <SelectItem key={status} value={status}>{STATUS[status].label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {area('notes', t('Notatki trenera'))}
                <div className="grid gap-2.5 pt-2">
                  <Button onClick={save} loading={isSaving} disabled={!draft.title.trim()}>{t('Zapisz')}</Button>
                  <Button variant="ghost" onClick={() => setDraft(null)} disabled={isSaving}>{t('Anuluj')}</Button>
                </div>
              </div>
            ) : (
              <div className="mt-5 space-y-6">
                <dl className="divide-y divide-border border-y border-border">
                  {facts.map(
                    ([label, value]) =>
                      value && (
                        <div key={label} className="flex items-baseline justify-between gap-4 py-3">
                          <dt className="text-sm text-muted-foreground">{label}</dt>
                          <dd className="min-w-0 break-words text-right text-[15px] font-semibold tabular-nums">{value}</dd>
                        </div>
                      )
                  )}
                </dl>
                {session.description && (
                  <section>
                    <SectionHeader title={t('Opis')} />
                    <p className="whitespace-pre-line text-[15px] leading-relaxed">{session.description}</p>
                  </section>
                )}
                {isTrainer && session.notes && (
                  <section>
                    <SectionHeader title={t('Notatki')} />
                    <p className="whitespace-pre-line text-[15px] leading-relaxed">{session.notes}</p>
                  </section>
                )}
                {isTrainer ? (
                  <div className="grid gap-2.5">
                    <Button
                      onClick={() =>
                        setDraft({ title: session.title, description: session.description, location: session.location, notes: session.notes, status: session.status })
                      }
                    >
                      <Pencil /> {t('Edytuj')}
                    </Button>
                    <ConfirmDialog
                      trigger={
                        <Button variant="ghost" className="text-destructive" disabled={isSaving}>
                          <Trash2 /> {t('Usuń')}
                        </Button>
                      }
                      title={t('Usunąć sesję?')}
                      description={t('Sesja zniknie z kalendarza. Tego nie da się cofnąć.')}
                      confirmLabel={t('Usuń')}
                      onConfirm={remove}
                    />
                  </div>
                ) : (
                  session.status === 'scheduled' && (
                    <Button className="w-full" onClick={confirm} loading={isSaving}>
                      {!isSaving && <Check />} {t('Potwierdź udział')}
                    </Button>
                  )
                )}
              </div>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
