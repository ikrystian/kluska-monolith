import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { t } from '@/i18n';

function GoogleLogo() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3.02c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.26v3.12A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.26A7.2 7.2 0 0 1 4.89 12c0-.78.14-1.54.38-2.26V6.62H1.26A12 12 0 0 0 0 12c0 1.94.46 3.77 1.26 5.38l4.01-3.12Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.26 6.62l4.01 3.12C6.22 6.88 8.87 4.77 12 4.77Z"
      />
    </svg>
  );
}

interface GoogleSignInButtonProps {
  from: 'login' | 'register';
  disabled?: boolean;
  label?: string;
}

export function GoogleSignInButton({ from, disabled, label }: GoogleSignInButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  const { startGoogleAuth } = useAuth();
  const { toast } = useToast();

  // If the user closes Chrome Custom Tabs manually, stop the spinner.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = Browser.addListener('browserFinished', () => {
      setIsLoading(false);
    });
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, []);

  const handleClick = async () => {
    setIsLoading(true);
    try {
      await startGoogleAuth(from);
    } catch {
      setIsLoading(false);
      toast({
        title: t('Błąd logowania Google'),
        description: t('Nie udało się uruchomić logowania przez Google.'),
        variant: 'destructive',
      });
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      onClick={handleClick}
      disabled={disabled || isLoading}
      className="h-[3.25rem] w-full gap-3 rounded-2xl bg-card text-[15px] font-semibold"
    >
      {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <GoogleLogo />}
      <span>{label ?? t('Kontynuuj z Google')}</span>
    </Button>
  );
}
