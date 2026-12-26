import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Lock, Trash2, TriangleAlert } from 'lucide-react';
import { AuthField, PasswordToggle } from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api-client';
import { clearOfflineQueue } from '@/lib/offline-queue';
import { haptic } from '@/lib/haptics';
import { t } from '@/i18n';
import { SettingsLinkRow } from './profile-ui';

/** The word to type where there is no password to ask for (Google and guest accounts). */
const CONFIRM_WORD = t('USUŃ');

/** "Ustawienia" → Konto → Usuń konto. Permanent, so it takes the password or a typed word. */
export function DeleteAccountRow({
  email,
  hasPassword,
  isTrainer,
}: {
  email: string;
  hasPassword: boolean;
  isTrainer: boolean;
}) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const handleOpenChange = (next: boolean) => {
    if (busy) return;
    setValue('');
    setVisible(false);
    setError(undefined);
    setOpen(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (hasPassword ? !value : value.trim().toUpperCase() !== CONFIRM_WORD) {
      setError(hasPassword ? t('Wpisz hasło.') : t('Wpisz {word}, aby potwierdzić.', { word: CONFIRM_WORD }));
      return;
    }
    setBusy(true);
    try {
      const response = await apiFetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'DELETE', ...(hasPassword ? { password: value } : {}) }),
      });
      if (!response.ok) {
        const { code } = await response.json().catch(() => ({ code: undefined }));
        if (code === 'WRONG_PASSWORD') setError(t('Hasło jest nieprawidłowe.'));
        else if (code === 'RATE_LIMITED') setError(t('Zbyt wiele prób. Odczekaj kilka minut i spróbuj ponownie.'));
        else throw new Error();
        return;
      }
      haptic('success');
      clearOfflineQueue();
      logout();
      navigate('/login');
      toast({ title: t('Konto zostało usunięte') });
    } catch {
      toast({
        title: t('Nie udało się usunąć konta'),
        description: t('Sprawdź połączenie i spróbuj ponownie.'),
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SettingsLinkRow
        icon={Trash2}
        color="hsl(var(--destructive))"
        title={t('Usuń konto')}
        description={t('Konto i wszystkie Twoje dane znikną na stałe')}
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
            <SheetTitle className="font-headline text-2xl font-bold">{t('Usunąć konto?')}</SheetTitle>
            <SheetDescription>
              {t('Usuniemy Twój profil, treningi, biegi, pomiary, zdjęcia, dietę, dane o zdrowiu, rozmowy i znajomych. Nie da się tego cofnąć.')}
            </SheetDescription>
          </SheetHeader>

          {isTrainer && (
            <p className="mb-5 flex gap-2.5 rounded-xl bg-destructive/10 px-3 py-2.5 text-sm">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
              {t('Twoi podopieczni stracą trenera oraz plany i diety, które im przygotowałeś(-aś).')}
            </p>
          )}

          <form onSubmit={submit} noValidate className="space-y-4">
            {hasPassword && <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />}
            <AuthField
              id="delete-account"
              label={hasPassword ? t('Hasło') : t('Wpisz {word}, aby potwierdzić.', { word: CONFIRM_WORD })}
              placeholder={hasPassword ? t('Hasło') : CONFIRM_WORD}
              icon={hasPassword ? Lock : Trash2}
              type={hasPassword && !visible ? 'password' : 'text'}
              autoComplete={hasPassword ? 'current-password' : 'off'}
              value={value}
              onChange={event => {
                setValue(event.target.value);
                setError(undefined);
              }}
              disabled={busy}
              error={error}
              trailing={hasPassword ? <PasswordToggle visible={visible} onToggle={() => setVisible(shown => !shown)} /> : undefined}
            />
            <Button type="submit" variant="destructive" className="h-12 w-full text-base" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {t('Usuń konto na stałe')}
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
