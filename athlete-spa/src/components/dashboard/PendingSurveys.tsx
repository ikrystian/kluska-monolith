import { Link } from 'react-router-dom';
import { ArrowRight } from '@/components/icons';
import { useCollection, useUser } from '@/lib/db-hooks';
import { pluralForm, t } from '@/i18n';

interface AssignedSurvey {
  id: string;
  title: string;
  trainerName: string;
  questions?: unknown[];
}

/**
 * Układ jak wiersz agendy: liczba pytań w miejscu daty, obok tytuł i trener.
 * Powierzchnia neutralna, pełny kolor ma tylko mały przycisk ze strzałką.
 */
function SurveyCard({ survey }: { survey: AssignedSurvey }) {
  const questionCount = survey.questions?.length ?? 0;
  const questionWord = pluralForm(questionCount, 'pytanie', 'pytania', 'pytań');

  return (
    <Link
      to={`/athlete/surveys/${survey.id}`}
      className="press-card flex items-stretch overflow-hidden rounded-2xl bg-card text-card-foreground"
    >
      {questionCount > 0 && (
        <span className="flex w-[4.75rem] shrink-0 flex-col items-center justify-center bg-secondary px-1 py-4 text-center">
          <span className="num block text-[2.25rem]">{questionCount}</span>
          <span className="mt-1 block text-xs text-muted-foreground">{questionWord}</span>
        </span>
      )}
      <span className="flex min-w-0 flex-1 items-center gap-3 py-4 pl-4 pr-3.5">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs text-muted-foreground">{t('Ankieta od trenera')}</span>
          <span className="mt-1 line-clamp-2 block break-words text-[17px] font-semibold leading-tight">{survey.title}</span>
          <span className="mt-1 block truncate text-sm text-muted-foreground">{survey.trainerName}</span>
        </span>
        <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary text-primary-foreground">
          <ArrowRight className="arrow-loop h-5 w-5" aria-hidden />
          <span className="sr-only">{t('Wypełnij ankietę')}</span>
        </span>
      </span>
    </Link>
  );
}

/** Ankiety od trenera, na które sportowiec jeszcze nie odpowiedział. */
export function PendingSurveys() {
  const { user } = useUser();
  const { data: surveys } = useCollection<AssignedSurvey>(
    user ? 'surveys' : null,
    { assignedAthleteIds: user?.uid, status: 'active' }
  );
  const { data: responses, isLoading: responsesLoading } = useCollection<{ surveyId: string }>(
    user ? 'surveyResponses' : null,
    { athleteId: user?.uid }
  );

  // Bez odpowiedzi nie wiadomo, co jest już wypełnione; karta mignęłaby przy każdym wejściu.
  if (responsesLoading) return null;
  const pending = (surveys ?? []).filter(survey => !responses?.some(response => response.surveyId === survey.id));
  if (pending.length === 0) return null;

  return (
    <section className="space-y-3">
      {pending.map(survey => (
        <SurveyCard key={survey.id} survey={survey} />
      ))}
    </section>
  );
}
