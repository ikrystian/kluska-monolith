'use client';

import { CalendarCheck, Check, User } from 'lucide-react';
import { formatDate } from '@/components/admin/resource/cells';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminRecord, type AdminRecord } from '@/lib/admin/client';
import { cn } from '@/lib/utils';
import type { ISurveyQuestion } from '@/models/Survey';
import type { ISurveyAnswer } from '@/models/SurveyResponse';

function Answer({ question, answer }: { question: ISurveyQuestion; answer?: string }) {
  if (!answer) return <p className="text-sm italic text-muted-foreground">Brak odpowiedzi</p>;

  const options = question.type === 'closed' ? (question.options ?? []) : [];
  // Opcję mogła zmienić późniejsza edycja ankiety — wtedy pokazujemy samą odpowiedź.
  if (!options.includes(answer)) return <p className="whitespace-pre-wrap break-words text-base">{answer}</p>;

  return (
    <ul className="space-y-1.5">
      {options.map((option, index) => {
        const chosen = option === answer;
        return (
          <li key={index} className={cn('flex items-start gap-2 text-sm', chosen ? 'font-semibold' : 'text-muted-foreground')}>
            <span
              className={cn(
                'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border',
                chosen && 'border-primary bg-primary text-primary-foreground'
              )}
            >
              {chosen && <Check className="h-3 w-3" aria-hidden />}
            </span>
            <span className="min-w-0 break-words">
              {option}
              {chosen && <span className="sr-only"> (wybrana odpowiedź)</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Wypełniona ankieta do czytania: pytania po kolei, pod każdym odpowiedź sportowca. */
export function SurveyResponsePreview({ record }: { record: AdminRecord }) {
  const { data, error, isLoading } = useAdminRecord('surveys', record.surveyId ?? null);
  const survey = data?.data;

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-20 w-full" />
        ))}
      </div>
    );
  }

  const answers: ISurveyAnswer[] = record.answers ?? [];
  const questions: ISurveyQuestion[] = survey?.questions ?? [];
  const known = new Set(questions.map((question) => question.id));
  const orphaned = answers.filter((answer) => !known.has(answer.questionId));

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h3 className="break-words text-xl font-bold">{survey?.title ?? 'Ankieta'}</h3>
        {survey?.description && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{survey.description}</p>}
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <User className="h-4 w-4" /> {record.athleteName || 'Sportowiec'}
          </span>
          {record.submittedAt && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarCheck className="h-4 w-4" /> Wypełniono {formatDate(record.submittedAt)}
            </span>
          )}
        </div>
        {!survey && (
          <p className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
            {error && error.status !== 404
              ? 'Nie udało się wczytać treści pytań. Poniżej same odpowiedzi.'
              : 'Ta ankieta została usunięta, więc treści pytań nie są już dostępne. Poniżej same odpowiedzi.'}
          </p>
        )}
      </div>

      {questions.length > 0 && (
        <ol className="space-y-3">
          {questions.map((question, index) => (
            <li key={question.id} className="space-y-2.5 rounded-lg border p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 break-words text-sm font-medium text-muted-foreground">
                  {index + 1}. {question.text}
                </p>
                {!question.required && (
                  <Badge variant="outline" className="shrink-0">
                    Nieobowiązkowe
                  </Badge>
                )}
              </div>
              <Answer question={question} answer={answers.find((answer) => answer.questionId === question.id)?.answer} />
            </li>
          ))}
        </ol>
      )}

      {orphaned.length > 0 && (
        <div className="space-y-3">
          {survey && <h4 className="text-sm font-semibold">Odpowiedzi na pytania usunięte z ankiety</h4>}
          {orphaned.map((answer, index) => (
            <div key={answer.questionId} className="space-y-1.5 rounded-lg border p-4">
              <p className="text-sm font-medium text-muted-foreground">Odpowiedź {index + 1}</p>
              <p className="whitespace-pre-wrap break-words text-base">{answer.answer}</p>
            </div>
          ))}
        </div>
      )}

      {questions.length === 0 && orphaned.length === 0 && (
        <p className="text-sm text-muted-foreground">Brak odpowiedzi.</p>
      )}
    </div>
  );
}
