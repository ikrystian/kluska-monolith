import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ArrowRight, Loader2, Lock, Mail, UserRound } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { AuthError, useAuth } from '@/contexts/AuthContext';
import { getRememberMePreference } from '@/lib/api-client';
import { ResendVerification } from '@/components/auth/ResendVerification';
import { AuthField, AuthShell, PasswordToggle } from '@/components/auth/AuthShell';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { t, tx } from '@/i18n';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(getRememberMePreference);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isGuestLoading, setIsGuestLoading] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { login, loginAsGuest } = useAuth();
  const isBusy = isLoading || isGuestLoading;

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();

    const nextErrors: typeof errors = {};
    if (!EMAIL_RE.test(email.trim())) nextErrors.email = t('Podaj poprawny adres e-mail.');
    if (!password) nextErrors.password = t('Wpisz hasło.');
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setIsLoading(true);
    setUnverifiedEmail(null);
    try {
      const user = await login(email.trim(), password, rememberMe);

      if (user.role === 'admin') {
        toast({
          title: t('Brak dostępu'),
          description: t('Ten panel jest przeznaczony dla kont sportowców i trenerów.'),
          variant: 'destructive',
        });
        return;
      }

      navigate('/athlete/dashboard');
    } catch (error: any) {
      if (error instanceof AuthError && error.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(email.trim());
        return;
      }
      toast({
        title: t('Błąd logowania'),
        description: error.message || t('Nieprawidłowy adres e-mail lub hasło.'),
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleGuestLogin = async () => {
    setIsGuestLoading(true);
    try {
      await loginAsGuest();
      navigate('/athlete/dashboard');
    } catch (error: any) {
      toast({
        title: t('Błąd trybu gościa'),
        description: error.message || t('Nie udało się uruchomić trybu gościa. Spróbuj ponownie.'),
        variant: 'destructive',
      });
    } finally {
      setIsGuestLoading(false);
    }
  };

  return (
    <>
      <AuthShell
        mode="login"
        title={t('Ćwicz')}
        accent={t('mądrzej.')}
        subtitle=""
        footer={
          <div className="space-y-3">
            <div className="flex items-center gap-3 text-xs font-semibold text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              {t('lub')}
              <span className="h-px flex-1 bg-border" />
            </div>
            <GoogleSignInButton from="login" disabled={isBusy} />
            <button
              type="button"
              onClick={handleGuestLogin}
              disabled={isBusy}
              className="row-tap flex w-full items-center gap-3 rounded-2xl bg-card p-3.5 text-left disabled:pointer-events-none disabled:opacity-60"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary">
                {isGuestLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <UserRound className="h-5 w-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-tight">
                  {isGuestLoading ? t('Uruchamianie...') : t('Kontynuuj bez konta')}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {t('Dane zostaną na tym urządzeniu — konto założysz później.')}
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>

            <p className="pt-1 text-center text-xs text-muted-foreground">Lightweight, baby!</p>
          </div>
        }
      >
        <form onSubmit={handleLogin} noValidate className="space-y-4">
          <AuthField
            id="email"
            label={t('Email')}
            icon={Mail}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            placeholder={t('twoj@email.com')}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
            }}
            disabled={isBusy}
            error={errors.email}
          />
          <AuthField
            id="password"
            label={t('Hasło')}
            icon={Lock}
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
            }}
            disabled={isBusy}
            error={errors.password}
            trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((prev) => !prev)} />}
          />
          <div className="-mt-1 flex items-center justify-between gap-3">
            <label htmlFor="remember-me" className="flex min-h-11 items-center gap-2.5 text-sm font-medium">
              <Checkbox
                id="remember-me"
                checked={rememberMe}
                onCheckedChange={(checked) => setRememberMe(checked === true)}
                disabled={isBusy}
              />
              {t('Zapamiętaj mnie')}
            </label>
            <Link to="/forgot-password" className="text-sm font-medium text-muted-foreground">
              {t('Nie pamiętasz hasła?')}
            </Link>
          </div>

          {unverifiedEmail && (
            <div className="space-y-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-3.5 text-sm" role="alert">
              <p>
                {tx(
                  'Konto <b>{email}</b> nie zostało jeszcze aktywowane. Kliknij link aktywacyjny z wiadomości e-mail (sprawdź też spam).',
                  { email: unverifiedEmail, b: (children) => <strong>{children}</strong> },
                )}
              </p>
              <ResendVerification key={unverifiedEmail} email={unverifiedEmail} />
            </div>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={isBusy}>
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {t('Logowanie...')}
              </>
            ) : (
              <>
                {t('Zaloguj się')}
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </form>
      </AuthShell>
    </>
  );
}
