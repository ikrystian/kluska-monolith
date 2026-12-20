import { useState, type FormEvent } from 'react';
import { KeyRound, Loader2, Lock } from 'lucide-react';
import { AuthField, PasswordToggle } from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { t } from '@/i18n';
import { SettingsLinkRow } from './profile-ui';

/** Same limit as the server's MIN_PASSWORD_LENGTH. */
const MIN_PASSWORD = 6;

interface FieldErrors {
  current?: string;
  next?: string;
}

const postJson = (path: string, body: unknown) =>
  apiFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

/**
 * "Ustawienia" → Konto → Hasło. Changing it takes the current password; whoever
 * doesn't know it (always the case for accounts made with Google) gets a reset link.
 */
export function PasswordRow({ email, googleLinked }: { email: string; googleLinked: boolean }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);

  const handleOpenChange = (value: boolean) => {
    if (busy) return;
    setCurrent('');
    setNext('');
    setVisible(false);
    setErrors({});
    setOpen(value);
  };

  const fail = (title: string) =>
    toast({ title, description: t('Sprawdź połączenie i spróbuj ponownie.'), variant: 'destructive' });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const tooShort = t('Hasło musi mieć co najmniej {count} znaków.', { count: MIN_PASSWORD });
    const found: FieldErrors = {
      current: current ? undefined : t('Wpisz obecne hasło.'),
      next: next.length < MIN_PASSWORD ? tooShort : undefined,
    };
    setErrors(found);
    if (found.current || found.next) return;

    setBusy(true);
    try {
      const response = await postJson('/api/account/password', { currentPassword: current, newPassword: next });
      if (!response.ok) {
        const { code } = await response.json().catch(() => ({ code: undefined }));
        if (code === 'WRONG_PASSWORD') setErrors({ current: t('Obecne hasło jest nieprawidłowe.') });
        else if (code === 'SAME_PASSWORD') setErrors({ next: t('Nowe hasło musi być inne niż obecne.') });
        else if (code === 'PASSWORD_TOO_SHORT') setErrors({ next: tooShort });
        else fail(t('Nie udało się zmienić hasła'));
        return;
      }
      haptic('success');
      setOpen(false);
      toast({ title: t('Hasło zostało zmienione') });
    } catch {
      fail(t('Nie udało się zmienić hasła'));
    } finally {
      setBusy(false);
    }
  };

  const sendLink = async () => {
    setBusy(true);
    try {
      const response = await postJson('/api/auth/forgot-password', { email });
      if (!response.ok) throw new Error();
      setOpen(false);
      toast({
        title: t('Sprawdź skrzynkę'),
        description: t('Link do ustawienia nowego hasła wysłaliśmy na {email}.', { email }),
      });
    } catch {
      fail(t('Nie udało się wysłać linku'));
    } finally {
      setBusy(false);
    }
  };

  const toggle = <PasswordToggle visible={visible} onToggle={() => setVisible(value => !value)} />;

  return (
    <>
      <SettingsLinkRow
        icon={KeyRound}
        color="hsl(var(--primary))"
        title={t('Hasło')}
        description={googleLinked ? t('Ustaw hasło do logowania e-mailem') : t('Zmień hasło')}
        onClick={() => {
          haptic('tap');
          handleOpenChange(true);
        }}
      />

      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5"
        >
          <SheetHeader className="mb-5 text-left">
            <SheetTitle className="font-headline text-2xl font-bold">{t('Zmień hasło')}</SheetTitle>
            <SheetDescription>
              {googleLinked
                ? t('Logujesz się przez Google. Jeśli chcesz logować się też hasłem, wyślemy link do jego ustawienia na {email}.', { email })
                : t('Podaj obecne hasło i wpisz nowe.')}
            </SheetDescription>
          </SheetHeader>

          {googleLinked ? (
            <Button className="h-12 w-full text-base" disabled={busy} onClick={sendLink}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('Wyślij link')}
            </Button>
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              {/* Tells the password manager which account the new password belongs to. */}
              <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
              <AuthField
                id="current-password"
                label={t('Obecne hasło')}
                placeholder={t('Obecne hasło')}
                icon={Lock}
                type={visible ? 'text' : 'password'}
                autoComplete="current-password"
                value={current}
                onChange={event => {
                  setCurrent(event.target.value);
                  setErrors(found => ({ ...found, current: undefined }));
                }}
                disabled={busy}
                error={errors.current}
                trailing={toggle}
              />
              <AuthField
                id="new-password"
                label={t('Nowe hasło')}
                placeholder={t('Nowe hasło')}
                icon={KeyRound}
                type={visible ? 'text' : 'password'}
                autoComplete="new-password"
                value={next}
                onChange={event => {
                  setNext(event.target.value);
                  setErrors(found => ({ ...found, next: undefined }));
                }}
                disabled={busy}
                error={errors.next}
                hint={t('Min. {count} znaków', { count: MIN_PASSWORD })}
                trailing={toggle}
              />
              <Button type="submit" className="h-12 w-full text-base" disabled={busy}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t('Zmień hasło')}
              </Button>
              <button
                type="button"
                onClick={sendLink}
                disabled={busy}
                className="press mx-auto block py-1 text-sm font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-50"
              >
                {t('Nie pamiętasz hasła? Wyślij link na e-mail')}
              </button>
            </form>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
