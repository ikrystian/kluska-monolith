import { useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Lock } from '@/components/icons';
import { useCollection, useCreateDoc, useDoc, useUser } from '@/lib/db-hooks';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { NotFound, ScreenLoadError } from '@/components/ui/states';
import { EmptyState, ScreenTitle } from '@/components/ui/section';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { choiceClass } from '@/components/ui/choice-card';

interface SurveyQuestion {
  id: string;
  type: 'open' | 'closed';
  text: string;
  options?: string[];
  required: boolean;
}

interface Survey {
  id: string;
  title: string;
  description?: string;
  trainerName: string;
  questions: SurveyQuestion[];
  status: 'draft' | 'active' | 'closed';
}

interface SurveyResponseRow {
  id: string;
  surveyId: string;
  athleteId: string;
}

/** Ankieta przypisana przez trenera: sportowiec odpowiada na pytania i wysyła odpowiedzi. */
export default function AthleteSurveyPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useUser();
  const { toast } = useToast();
  const { createDoc, isLoading: saving } = useCreateDoc();

  const { data: survey, isLoading, error, refetch } = useDoc<Survey>('surveys', id ?? null);
  const { data: responses, isLoading: responsesLoading, refetch: refetchResponses } = useCollection<SurveyResponseRow>(
    user && id ? 'surveyResponses' : null,
    user && id ? { surveyId: id, athleteId: user.uid } : undefined
  );
  const answered = (responses?.length ?? 0) > 0;

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  // Błędy pokazujemy dopiero po pierwszej próbie wysłania; potem znikają na bieżąco.
  const [attempted, setAttempted] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const missingRequired = useMemo(
    () => (survey?.questions ?? []).filter(q => q.required && !(answers[q.id] ?? '').trim()),
    [survey, answers]
  );

  if (isLoading || responsesLoading) {
    return (
      <div className="page space-y-4">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-32 rounded-2xl" />
      </div>
    );
  }

if (error && !survey) return <ScreenLoadError onRetry={refetch} />;

    if (!survey) {
    return (
      <NotFound
        title={t('Nie znaleziono ankiety')}
        description={t('Ta ankieta nie istnieje albo nie jest przypisana do Ciebie.')}
        backTo="/athlete/dashboard"
        backLabel={t('Wróć na Dziś')}
      />
    );
  }

  const closed = survey.status !== 'active';
  const done = answered || sent;

  const nothingAnswered = !survey.questions.some(q => (answers[q.id] ?? '').trim());

  const showQuestion = (index: number) => {
    const fieldset = formRef.current?.querySelectorAll('fieldset')[index];
    fieldset?.querySelector<HTMLElement>('textarea, [role="radio"]')?.focus({ preventScroll: true });
    fieldset?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const submit = async () => {
    if (!user || saving) return;
    setAttempted(true);
    if (missingRequired.length > 0 || nothingAnswered) {
      haptic('warning');
      showQuestion(missingRequired.length > 0 ? survey.questions.indexOf(missingRequired[0]) : 0);
      return;
    }
    try {
      await createDoc('surveyResponses', {
        surveyId: survey.id,
        athleteId: user.uid,
        athleteName: user.name,
        // Pominięte pytania opcjonalne nie trafiają do zapisu: model odrzuca pustą odpowiedź.
        answers: survey.questions
          .map(q => ({ questionId: q.id, answer: (answers[q.id] ?? '').trim() }))
          .filter(a => a.answer),
      });
      haptic('success');
      setSent(true);
      refetchResponses();
    } catch (error) {
      toast({
        title: t('Nie udało się wysłać ankiety'),
        description: error instanceof Error ? error.message : t('Spróbuj ponownie.'),
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="page space-y-4">

      <header data-tour="survey-header">
        <p className="eyebrow">{t('Ankieta od trenera · {name}', { name: survey.trainerName })}</p>
        <ScreenTitle as="h1" variant="text" className="mt-1">{survey.title}</ScreenTitle>
        {survey.description && <p className="mt-2 text-sm text-muted-foreground">{survey.description}</p>}
      </header>

      {done ? (
        <EmptyState
          icon={CheckCircle2}
          title={t('Dziękujemy za odpowiedzi!')}
          description={t('{name} dostanie Twoje odpowiedzi.', { name: survey.trainerName })}
        />
      ) : closed ? (
        <EmptyState icon={Lock} title={t('Ta ankieta jest już zamknięta')} />
      ) : (
        <form
          data-tour="survey-questions"
          ref={formRef}
          noValidate
          className="space-y-4"
          onSubmit={e => {
            e.preventDefault();
            void submit();
          }}
        >
          {survey.questions.map((question, index) => {
            const invalid = attempted && missingRequired.includes(question);
            const errorId = `survey-error-${question.id}`;
            return (
            <fieldset
              key={question.id}
              className={cn('rounded-2xl bg-card p-4 [&>legend+*]:clear-both', invalid && 'ring-1 ring-destructive')}
            >
              <legend className="float-left mb-2.5 w-full px-0 text-[15px] font-semibold leading-snug">
                {index + 1}. {question.text}
                {question.required && <span className="ml-1 text-destructive">*</span>}
              </legend>

              {question.type === 'open' ? (
                <Textarea
                  value={answers[question.id] ?? ''}
                  onChange={e => setAnswers(prev => ({ ...prev, [question.id]: e.target.value }))}
                  rows={3}
                  placeholder={t('Twoja odpowiedź')}
                  disabled={saving}
                  aria-label={question.text}
                  aria-required={question.required}
                  aria-invalid={invalid}
                  aria-describedby={invalid ? errorId : undefined}
                />
              ) : (
                <div
                  role="radiogroup"
                  aria-label={question.text}
                  aria-required={question.required}
                  aria-invalid={invalid}
                  aria-describedby={invalid ? errorId : undefined}
                  className="space-y-2"
                >
                  {(question.options ?? []).map(option => {
                    const selected = answers[question.id] === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={saving}
                        onClick={() => {
                          haptic('tap');
                          setAnswers(prev => ({ ...prev, [question.id]: option }));
                        }}
                        className={cn(
                          'press-card flex w-full items-center gap-3 px-3.5 py-3 text-left text-sm font-medium',
                          choiceClass(selected)
                        )}
                      >
                        <span
                          className={cn(
                            'grid h-4 w-4 shrink-0 place-items-center rounded-full border',
                            selected ? 'border-foreground' : 'border-input'
                          )}
                        >
                          {selected && <span className="h-2 w-2 rounded-full bg-foreground" />}
                        </span>
                        {option}
                      </button>
                    );
                  })}
                </div>
              )}

              {invalid && (
                <p id={errorId} className="text-sm font-medium text-destructive">
                  {question.type === 'open' ? t('Wpisz odpowiedź.') : t('Wybierz jedną z odpowiedzi.')}
                </p>
              )}
            </fieldset>
            );
          })}

          <div className="pt-2">
            <Button data-tour="survey-submit" type="submit" className="w-full" loading={saving}>
              {t('Wyślij odpowiedzi')}
            </Button>
            {attempted && (missingRequired.length > 0 || nothingAnswered) && (
              <p role="alert" className="mt-2 text-center text-sm font-medium text-destructive">
                {missingRequired.length > 0
                  ? t('Odpowiedz na pytania oznaczone gwiazdką.')
                  : t('Odpowiedz na co najmniej jedno pytanie.')}
              </p>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
