'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { SurveyForm } from '@/components/admin/surveys/SurveyForm';

/** Edycja ankiety; `/admin/data/surveys/new` tworzy nową. */
export default function AdminSurveyPage() {
  const { id } = useParams<{ id: string }>();
  return (
    // useSearchParams (wartości początkowe z filtrów listy) wymaga Suspense.
    <Suspense fallback={null}>
      <SurveyForm key={id} surveyId={id === 'new' ? null : id} />
    </Suspense>
  );
}
