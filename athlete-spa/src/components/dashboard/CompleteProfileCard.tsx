import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ONBOARDING_PENDING_KEY, ONBOARDING_SKIPPED_KEY } from '@/contexts/AuthContext';
import type { UserProfile } from '@/lib/types';
import { t } from '@/i18n';
import { Note } from '@/components/ui/note';
import { RowChevron } from '@/components/ui/pill';

function readSkipped() {
  try {
    return localStorage.getItem(ONBOARDING_SKIPPED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Shown to athletes who skipped the onboarding wizard. Tapping it re-arms the
 * "pending" marker (the onboarding route requires it) and reopens the wizard.
 */
export function CompleteProfileCard({ profile }: { profile: UserProfile | null | undefined }) {
  const navigate = useNavigate();
  const [skipped] = useState(readSkipped);

  if (!skipped || !profile || profile.role !== 'athlete' || profile.onboardingCompleted) return null;

  const resume = () => {
    localStorage.setItem(ONBOARDING_PENDING_KEY, '1');
    navigate('/athlete/onboarding');
  };

  return (
    <button type="button" onClick={resume} className="press-card block w-full text-left">
      <Note title={t('Uzupełnij swój profil')} action={<RowChevron className="self-center" />}>
        {t('Minuta, a kalorie i plany dopasujemy do Ciebie')}
      </Note>
    </button>
  );
}
