import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ONBOARDING_PENDING_KEY, ONBOARDING_SKIPPED_KEY } from '@/contexts/AuthContext';
import type { UserProfile } from '@/lib/types';
import { t } from '@/i18n';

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
    <button
      type="button"
      onClick={resume}
      className="row-tap flex w-full items-center gap-4 border-l-[3px] border-primary py-1.5 pl-4 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold leading-tight">{t('Uzupełnij swój profil')}</span>
        <span className="font-deck mt-0.5 block truncate text-[15px] text-muted-foreground">{t('Minuta, a kalorie i plany dopasujemy do Ciebie')}</span>
      </span>
      <ArrowRight className="h-5 w-5 shrink-0 text-primary" />
    </button>
  );
}
