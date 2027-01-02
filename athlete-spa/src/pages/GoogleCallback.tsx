import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { Loader2 } from '@/components/icons';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { t } from '@/i18n';

function googleErrorMessage(reason: string | null): string {
  switch (reason) {
    case 'access_denied':
      return t('Anulowano logowanie przez Google.');
    case 'account_already_exists':
      return t('To konto Google jest już powiązane z innym profilem. Wyloguj się z trybu gościa w Menu i zaloguj przez Google.');
    case 'email_not_verified':
      return t('Twój adres e-mail w Google nie jest zweryfikowany.');
    case 'admin_not_allowed':
      return t('Ten panel jest przeznaczony dla kont sportowców i trenerów.');
    case 'config_error':
      return t('Logowanie przez Google nie jest jeszcze skonfigurowane.');
    case 'expired':
    case 'invalid_state':
      return t('Sesja logowania przez Google wygasła. Spróbuj ponownie.');
    default:
      return t('Nie udało się zalogować przez Google.');
  }
}

export default function GoogleCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { completeGoogleAuth } = useAuth();
  const { toast } = useToast();
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const code = searchParams.get('code');
    const error = searchParams.get('error');
    const from = searchParams.get('from');
    const fallbackRoute = from === 'register' ? '/register' : '/login';

    if (Capacitor.isNativePlatform()) {
      void Browser.close().catch(() => undefined);
    }

    if (error || !code) {
      toast({
        title: t('Błąd logowania Google'),
        description: googleErrorMessage(error),
        variant: 'destructive',
      });
      navigate(fallbackRoute, { replace: true });
      return;
    }

    void completeGoogleAuth(code)
      .then(({ upgradedGuest }) => {
        if (upgradedGuest) {
          toast({
            title: t('Konto połączone z Google'),
            description: t('Twoje dane z tego urządzenia zostały bezpiecznie zapisane na koncie.'),
          });
        }
        navigate('/athlete/dashboard', { replace: true });
      })
      .catch((err: unknown) => {
        toast({
          title: t('Błąd logowania Google'),
          description: err instanceof Error ? err.message : t('Nie udało się zalogować przez Google.'),
          variant: 'destructive',
        });
        navigate(fallbackRoute, { replace: true });
      });
  }, [completeGoogleAuth, navigate, searchParams, toast]);

  return (
    <main className="flex min-h-[100svh] flex-col items-center justify-center gap-3 bg-background p-6 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <p className="text-sm font-medium text-muted-foreground">{t('Logowanie przez Google…')}</p>
    </main>
  );
}
