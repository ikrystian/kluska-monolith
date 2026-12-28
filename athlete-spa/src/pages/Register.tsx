import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowRight, Loader2, Lock, Mail, MailCheck, ShieldCheck, User } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth, ONBOARDING_PENDING_KEY } from '@/contexts/AuthContext';
import { apiFetch, getApiBaseUrl } from '@/lib/api-client';
import { getDeviceId } from '@/lib/device-id';
import { collectClientInfo } from '@/lib/client-info';
import { AuthField, AuthShell, PasswordToggle } from '@/components/auth/AuthShell';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { ResendVerification } from '@/components/auth/ResendVerification';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { t, tx } from '@/i18n';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 6;

type FieldErrors = { name?: string; email?: string; password?: string; terms?: string };

/** 0–4 score: length ≥ min, length ≥ 10, mixed case, digit or symbol. */
function passwordScore(password: string) {
  if (!password) return 0;
  let score = password.length >= MIN_PASSWORD ? 1 : 0;
  if (password.length >= 10) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/[\d\W_]/.test(password)) score++;
  return score;
}

const STRENGTH = [
  { label: t('Za krótkie'), color: 'bg-destructive' },
  { label: t('Słabe'), color: 'bg-destructive' },
  { label: t('Może być'), color: 'bg-chart-5' },
  { label: t('Dobre'), color: 'bg-volt' },
  { label: t('Mocne'), color: 'bg-volt' },
];

function PasswordStrength({ password }: { password: string }) {
  const score = passwordScore(password);
  const { label, color } = STRENGTH[score];

  return (
    <div className="flex items-center gap-3">
      <div className="flex flex-1 gap-1" aria-hidden>
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={cn('h-1.5 flex-1 rounded-full transition-colors duration-300', score >= step ? color : 'bg-muted')}
          />
        ))}
      </div>
      <span className="w-28 text-right font-medium" aria-live="polite">
        {password ? label : t('Min. {count} znaków', { count: MIN_PASSWORD })}
      </span>
    </div>
  );
}

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const { user } = useAuth();
  const isGuestUpgrade = Boolean(user?.isGuest);

  // Smart default: gość podał już imię podczas onboardingu — nie każemy wpisywać go drugi raz
  useEffect(() => {
    if (isGuestUpgrade && user?.name && !name) {
      setName(user.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGuestUpgrade, user?.name]);

  const clearError = (field: keyof FieldErrors) => {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();

    const nextErrors: FieldErrors = {};
    if (!name.trim()) nextErrors.name = t('Podaj swoje imię.');
    if (!EMAIL_RE.test(email.trim())) nextErrors.email = t('Podaj poprawny adres e-mail.');
    if (password.length < MIN_PASSWORD) nextErrors.password = t('Hasło musi mieć co najmniej {count} znaków.', { count: MIN_PASSWORD });
    if (!acceptTerms) nextErrors.terms = t('Musisz zaakceptować regulamin, aby założyć konto.');
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setIsLoading(true);
    try {
      // Register user via API (this SPA only manages athlete accounts).
      // A guest sends the device id so the backend upgrades the existing
      // per-device account in place instead of creating a fresh one.
      const guestDeviceId = isGuestUpgrade ? await getDeviceId() : undefined;
      // Device and app the consent is given on — stored with it for GDPR (see lib/client-info).
      const client = await collectClientInfo();
      const response = await apiFetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password, role: 'athlete', guestDeviceId, acceptTerms, client }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t('Rejestracja nie powiodła się.'));
      }

      // A brand-new account's first login goes through the intro wizard. A
      // guest upgrading keeps whatever onboarding state it already has.
      if (!isGuestUpgrade) {
        localStorage.setItem(ONBOARDING_PENDING_KEY, '1');
      }

      // No auto-login: the account stays locked until the e-mail is confirmed.
      // A guest keeps its current device session in the meantime.
      setRegisteredEmail(data.user.email);
    } catch (error: any) {
      const errorMessage = error.message || t('Wystąpił nieznany błąd. Spróbuj ponownie.');

      toast({
        title: t('Błąd rejestracji'),
        description: errorMessage,
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (registeredEmail) {
    return (
      <AuthShell
        mode="register"
        hideTabs
        title={t('Sprawdź')}
        accent={t('skrzynkę')}
        subtitle={t('Wysłaliśmy link aktywacyjny na {email}. Kliknij go, aby aktywować konto.', { email: registeredEmail })}
        footer={
          <p className="text-center text-sm text-muted-foreground">
            <Link
              to={isGuestUpgrade ? '/athlete/dashboard' : '/login'}
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              {isGuestUpgrade ? t('Wróć do aplikacji') : t('Przejdź do logowania')}
            </Link>
          </p>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl bg-[hsl(var(--volt)/0.12)] p-3.5 text-sm">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-volt" />
            <span>
              {isGuestUpgrade
                ? t('Do czasu potwierdzenia korzystasz dalej z aplikacji jako gość — Twoje dane są bezpieczne. Po aktywacji zaloguj się nowym kontem.')
                : t('Logowanie będzie możliwe dopiero po aktywacji konta. Nie widzisz wiadomości? Sprawdź folder spam.')}
            </span>
          </div>
          <ResendVerification email={registeredEmail} />
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      mode="register"
      hideTabs={isGuestUpgrade}
      title={isGuestUpgrade ? t('Zachowaj') : t('Zacznij')}
      accent={isGuestUpgrade ? t('swoje postępy') : t('swoją grę')}
      subtitle={
        isGuestUpgrade
          ? t('Treningi, pomiary i nawyki z trybu gościa zostają z Tobą. Konto tylko je zabezpiecza i daje dostęp z każdego urządzenia.')
          : t('Załóż konto w kilka sekund i rozpocznij podróż fitness z Leniwą Kluską.')
      }
      footer={
        isGuestUpgrade ? (
          <p className="text-center text-sm text-muted-foreground">
            <Link to="/athlete/dashboard" className="font-semibold text-primary underline-offset-4 hover:underline">
              {t('Wróć do aplikacji')}
            </Link>
          </p>
        ) : undefined
      }
    >
      {isGuestUpgrade && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl bg-[hsl(var(--volt)/0.12)] p-3.5 text-sm">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-volt" />
          <span>{t('Nic nie stracisz — przeniesiemy wszystkie dane z tego urządzenia na Twoje konto.')}</span>
        </div>
      )}

      <div>
        <GoogleSignInButton
          from="register"
          disabled={isLoading}
          label={isGuestUpgrade ? t('Połącz konto z Google') : t('Kontynuuj z Google')}
        />
        <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
          {tx('Kontynuując przez Google, akceptujesz <terms>regulamin</terms> i <privacy>politykę prywatności</privacy>.', {
            terms: (children) => (
              <a
                href={`${getApiBaseUrl()}/regulamin`}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                {children}
              </a>
            ),
            privacy: (children) => (
              <a
                href={`${getApiBaseUrl()}/polityka-prywatnosci`}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                {children}
              </a>
            ),
          })}
        </p>
        <div className="my-4 flex items-center gap-3 text-xs font-semibold text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          {t('lub przez e-mail')}
          <span className="h-px flex-1 bg-border" />
        </div>
      </div>

      <form onSubmit={handleRegister} noValidate className="space-y-4">
        <AuthField
          id="name"
          label={t('Imię i nazwisko')}
          icon={User}
          autoComplete="name"
          placeholder={t('Jan Kowalski')}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            clearError('name');
          }}
          disabled={isLoading}
          error={errors.name}
        />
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
            clearError('email');
          }}
          disabled={isLoading}
          error={errors.email}
        />
        <AuthField
          id="password"
          label={t('Hasło')}
          icon={Lock}
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            clearError('password');
          }}
          disabled={isLoading}
          error={errors.password}
          hint={<PasswordStrength password={password} />}
          trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((prev) => !prev)} />}
        />

        <div className="grid gap-2">
          <div className="flex items-start gap-3">
            <Checkbox
              id="acceptTerms"
              checked={acceptTerms}
              onCheckedChange={(checked) => {
                setAcceptTerms(checked === true);
                clearError('terms');
              }}
              disabled={isLoading}
              aria-invalid={Boolean(errors.terms)}
              className="mt-0.5"
            />
            <label htmlFor="acceptTerms" className="cursor-pointer text-sm leading-snug text-muted-foreground">
              {tx('Akceptuję <terms>regulamin</terms> i zapoznałem(-am) się z <privacy>polityką prywatności</privacy>.', {
                terms: (children) => (
                  <a
                    href={`${getApiBaseUrl()}/regulamin`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {children}
                  </a>
                ),
                privacy: (children) => (
                  <a
                    href={`${getApiBaseUrl()}/polityka-prywatnosci`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {children}
                  </a>
                ),
              })}
            </label>
          </div>
          {errors.terms && <p className="text-xs font-medium text-destructive">{errors.terms}</p>}
        </div>

        <Button type="submit" className="h-[3.25rem] w-full text-base font-bold" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('Zapisywanie...')}
            </>
          ) : (
            <>
              {isGuestUpgrade ? t('Zabezpiecz konto') : t('Załóż konto')}
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </form>
    </AuthShell>
  );
}
