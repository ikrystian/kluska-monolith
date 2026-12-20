'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, Info, Loader2, Save, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { RelationPicker } from '@/components/admin/resource/RelationPicker';
import {
  SurveyQuestionsEditor,
  createEmptyQuestion,
  toSurveyQuestionPayload,
  validateSurveyQuestions,
  type SurveyQuestionDraft,
} from '@/components/trainer/SurveyQuestionsEditor';
import { useToast } from '@/hooks/use-toast';
import {
  createAdminRecord,
  deleteAdminRecord,
  updateAdminRecord,
  useAdminRecord,
  useLookupValues,
  type AdminRecord,
} from '@/lib/admin/client';

const LIST_HREF = '/admin/data/surveys';
const USERS = { resource: 'users' };

type SurveyStatus = 'draft' | 'active' | 'closed';

const STATUS_LABELS: Record<SurveyStatus, string> = {
  active: 'Aktywna (widoczna dla sportowców)',
  draft: 'Szkic (niewidoczna)',
  closed: 'Zamknięta (nie przyjmuje odpowiedzi)',
};

interface FormValues {
  title: string;
  description: string;
  status: SurveyStatus;
  trainerId: string;
  trainerName: string;
  assignedAthleteIds: string[];
  questions: SurveyQuestionDraft[];
}

function valuesOf(record: AdminRecord): FormValues {
  return {
    title: record.title ?? '',
    description: record.description ?? '',
    status: record.status ?? 'draft',
    trainerId: record.trainerId ?? '',
    trainerName: record.trainerName ?? '',
    assignedAthleteIds: record.assignedAthleteIds ?? [],
    questions: (record.questions ?? []).map((question: Partial<SurveyQuestionDraft>) => ({
      ...createEmptyQuestion(),
      ...question,
      options: question.options ?? [],
    })),
  };
}

const toBody = (values: FormValues): Record<string, unknown> => ({
  ...values,
  title: values.title.trim(),
  trainerName: values.trainerName.trim(),
  questions: toSurveyQuestionPayload(values.questions),
});

/** Formularz ankiety w panelu admina. `surveyId` równe null tworzy nową. */
export function SurveyForm({ surveyId }: { surveyId: string | null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { data, error, mutate } = useAdminRecord(surveyId ? 'surveys' : null, surveyId, true);
  const record = data?.data ?? null;

  const [values, setValues] = useState<FormValues | null>(() =>
    surveyId
      ? null
      : {
          title: '',
          description: '',
          status: 'draft',
          trainerId: searchParams.get('f.trainerId') ?? '',
          trainerName: '',
          assignedAthleteIds: [searchParams.get('f.assignedAthleteIds')].filter((id): id is string => Boolean(id)),
          questions: [createEmptyQuestion()],
        }
  );
  /** Ostatnio zapisany stan: zapisujemy tylko pola, które się od niego różnią. */
  const [savedValues, setSavedValues] = useState<FormValues | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Tylko pierwsze wczytanie: odświeżenie danych w tle nie może skasować zmian w formularzu.
  useEffect(() => {
    if (!record || savedValues) return;
    const loaded = valuesOf(record);
    setValues(loaded);
    setSavedValues(loaded);
  }, [record, savedValues]);

  // Imię autora jest zapisane w ankiecie, więc po zmianie autora trzeba je uzupełnić.
  const trainerId = values?.trainerId ?? '';
  const { items: trainers } = useLookupValues('users', trainerId ? [trainerId] : []);
  const pickedName = trainers.find((item) => item.value === trainerId)?.label;
  const savedTrainerId = savedValues?.trainerId ?? '';
  useEffect(() => {
    if (!pickedName || trainerId === savedTrainerId) return;
    setValues((current) => (current ? { ...current, trainerName: pickedName } : current));
  }, [pickedName, trainerId, savedTrainerId]);

  const set = (updates: Partial<FormValues>) => setValues((current) => (current ? { ...current, ...updates } : current));

  if (!values) {
    return (
      <div className="container mx-auto space-y-4 p-4 md:p-8">
        {error ? (
          <>
            <p className="text-sm text-destructive">{error.message}</p>
            <Button asChild variant="outline">
              <Link href={LIST_HREF}>Wróć do ankiet</Link>
            </Button>
          </>
        ) : (
          <>
            <Skeleton className="h-10 w-1/2" />
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-64 w-full" />
          </>
        )}
      </div>
    );
  }

  const body = toBody(values);
  const savedBody = savedValues ? toBody(savedValues) : {};
  const changes = Object.fromEntries(
    Object.entries(body).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(savedBody[key]))
  );
  const hasChanges = Object.keys(changes).length > 0;
  const responseCount = data?.relations?.find((relation) => relation.resource === 'surveyResponses')?.count ?? 0;

  const save = async () => {
    const problem = !values.title.trim()
      ? 'Tytuł jest wymagany'
      : !values.trainerId
        ? 'Wybierz autora ankiety'
        : !values.trainerName.trim()
          ? 'Imię autora jest wymagane'
          : validateSurveyQuestions(values.questions);
    if (problem) {
      toast({ title: 'Nie można zapisać', description: problem, variant: 'destructive' });
      return;
    }

    setSaving(true);
    try {
      if (surveyId) {
        const saved = await updateAdminRecord('surveys', surveyId, changes);
        const next = valuesOf(saved);
        setValues(next);
        setSavedValues(next);
        void mutate();
        toast({ title: 'Zapisano', description: saved.title });
      } else {
        const created = await createAdminRecord('surveys', body);
        toast({ title: 'Utworzono ankietę', description: created.title });
        router.replace(`${LIST_HREF}/${created.id}`);
      }
    } catch (failure) {
      toast({
        title: 'Nie udało się zapisać',
        description: failure instanceof Error ? failure.message : 'Spróbuj ponownie.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!surveyId) return;
    setDeleting(true);
    try {
      await deleteAdminRecord('surveys', surveyId);
      toast({ title: 'Usunięto ankietę' });
      router.replace(LIST_HREF);
    } catch (failure) {
      toast({
        title: 'Nie udało się usunąć',
        description: failure instanceof Error ? failure.message : 'Spróbuj ponownie.',
        variant: 'destructive',
      });
      setDeleting(false);
    }
  };

  return (
    <div className="container mx-auto space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <Link href={LIST_HREF} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
            <ArrowLeft className="h-4 w-4" /> Ankiety
          </Link>
          <h1 className="break-words font-headline text-3xl font-bold">
            {surveyId ? savedValues?.title || 'Ankieta' : 'Nowa ankieta'}
          </h1>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {surveyId && (
            <Button asChild variant="outline">
              <Link href={`/admin/data/surveyResponses?f.surveyId=${surveyId}`}>
                Odpowiedzi ({responseCount}) <ArrowUpRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          )}
          {surveyId && (
            <Button variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="mr-2 h-4 w-4" /> Usuń
            </Button>
          )}
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Informacje podstawowe</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="survey-title">Tytuł *</Label>
                <Input id="survey-title" value={values.title} onChange={(event) => set({ title: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="survey-description">Opis</Label>
                <Textarea
                  id="survey-description"
                  rows={3}
                  value={values.description}
                  onChange={(event) => set({ description: event.target.value })}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pytania ({values.questions.length})</CardTitle>
              <CardDescription>Otwarte (sportowiec wpisuje tekst) albo zamknięte (wybiera jedną z opcji).</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {responseCount > 0 && (
                <div className="flex gap-2 rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    Ta ankieta ma już odpowiedzi ({responseCount}). Zmieniona treść pytania pojawi się też przy starych
                    odpowiedziach, a odpowiedzi na usunięte pytanie przestaną być widoczne u trenera.
                  </p>
                </div>
              )}
              <SurveyQuestionsEditor collapsible questions={values.questions} onChange={(questions) => set({ questions })} />
            </CardContent>
          </Card>
        </div>

        <Card className="lg:sticky lg:top-4">
          <CardHeader>
            <CardTitle>Publikacja</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={values.status} onValueChange={(status: SurveyStatus) => set({ status })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(STATUS_LABELS).map(([status, label]) => (
                    <SelectItem key={status} value={status}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Autor *</Label>
              <RelationPicker
                relation={USERS}
                value={values.trainerId}
                onChange={(value) => set({ trainerId: typeof value === 'string' ? value : '' })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="survey-author-name">Imię autora (widzi je sportowiec) *</Label>
              <Input
                id="survey-author-name"
                value={values.trainerName}
                onChange={(event) => set({ trainerName: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Sportowcy ({values.assignedAthleteIds.length})</Label>
              <RelationPicker
                relation={USERS}
                multiple
                value={values.assignedAthleteIds}
                onChange={(value) => set({ assignedAthleteIds: Array.isArray(value) ? value : [] })}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Przyciski po lewej: powiadomienia wyskakują w prawym dolnym rogu i zasłaniałyby „Zapisz”. */}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t bg-background px-4 py-3 md:-mx-8 md:px-8">
        <Button onClick={save} disabled={saving || !hasChanges}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          {surveyId ? 'Zapisz zmiany' : 'Utwórz ankietę'}
        </Button>
        <Button asChild variant="outline">
          <Link href={LIST_HREF}>{hasChanges ? 'Anuluj' : 'Wróć'}</Link>
        </Button>
        {surveyId && hasChanges && <span className="text-sm text-muted-foreground">Niezapisane zmiany</span>}
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Usunąć tę ankietę?</AlertDialogTitle>
            <AlertDialogDescription>
              Ankieta „{savedValues?.title}” zostanie trwale usunięta razem z odpowiedziami ({responseCount}). Tej operacji
              nie można cofnąć.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Anuluj</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void remove();
              }}
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Usuń
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
