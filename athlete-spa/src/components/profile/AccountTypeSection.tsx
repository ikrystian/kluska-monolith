import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BadgeCheck, Dumbbell, LayoutGrid, Loader2, MessageSquare, SquarePen, UserCog, Users, type LucideIcon } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { AuthError, useAuth } from '@/contexts/AuthContext';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { useToast } from '@/hooks/use-toast';
import { useTrainerSignup } from '@/hooks/useTrainerSignup';
import { haptic } from '@/lib/haptics';
import { t } from '@/i18n';
import { DeleteAccountRow } from './DeleteAccountRow';
import { PasswordRow } from './PasswordRow';
import { SettingsGroup, SettingsLinkRow, SettingsRow } from './profile-ui';

const ACCOUNT_COLOR = 'hsl(var(--primary))';
const TRAINER_PANEL_PATH = '/athlete/trainer-panel';

interface Benefit {
  icon: LucideIcon;
  color: string;
  title: string;
  text: string;
}

/** What a trainer account adds in this app — only things the trainer can do here. */
const BENEFITS: Benefit[] = [
  {
    icon: Users,
    color: 'hsl(var(--social))',
    title: t('Sportowcy Cię znajdą'),
    text: t('Trafiasz do bazy „Znajdź trenera”. Sportowcy oglądają Twój profil i wysyłają zapytania o współpracę.'),
  },
  {
    icon: LayoutGrid,
    color: 'hsl(var(--primary))',
    title: t('Panel trenera'),
    text: t('Przyjmujesz zapytania i masz listę podopiecznych. Od razu widać, kto trenował w tym tygodniu, a kto od 7 dni odpuszcza.'),
  },
  {
    icon: MessageSquare,
    color: 'hsl(var(--social))',
    title: t('Czat z podopiecznymi'),
    text: t('Pytania o technikę i ustalenia co do treningów załatwiasz w aplikacji.'),
  },
  {
    icon: SquarePen,
    color: 'hsl(var(--run))',
    title: t('Artykuły w Strefie wiedzy'),
    text: t('Publikujesz własne porady. Czytają je wszyscy użytkownicy aplikacji.'),
  },
  {
    icon: Dumbbell,
    color: 'hsl(var(--volt))',
    title: t('Trenujesz jak dotąd'),
    text: t('Twój dziennik, biegi, dieta i postępy zostają bez zmian.'),
  },
];

/**
 * "Ustawienia" → Konto: the account type. An athlete can read what a trainer
 * account gives and switch to it; the switch is one way, so it is confirmed
 * with what it changes spelled out. An admin can block the switch
 * (/admin/settings); then the row only shows the account type.
 */
export function AccountTypeSection() {
  const { user, becomeTrainer } = useAuth();
  const { userProfile, refetch } = useUserProfile();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const signupEnabled = useTrainerSignup();

  if (!userProfile || (userProfile.role !== 'athlete' && userProfile.role !== 'trainer')) return null;

  const isGuest = Boolean(user?.isGuest);

  const switchToTrainer = async () => {
    setIsSwitching(true);
    try {
      await becomeTrainer();
      // The menu and the panel's route guard read the role from the profile.
      await refetch();
      haptic('success');
      setConfirmOpen(false);
      setSheetOpen(false);
      toast({
        title: t('Masz konto trenera'),
        description: t('Panel trenera znajdziesz w menu, w sekcji „Dla trenera”.'),
      });
      navigate(TRAINER_PANEL_PATH);
    } catch (error) {
      toast({
        title: t('Nie udało się zmienić typu konta'),
        description: error instanceof AuthError ? error.message : t('Sprawdź połączenie i spróbuj ponownie.'),
        variant: 'destructive',
      });
    } finally {
      setIsSwitching(false);
    }
  };

  return (
    <>
      <SettingsGroup title={t('Konto')} tour="settings-account">
        {userProfile.role === 'trainer' ? (
          <SettingsLinkRow
            icon={BadgeCheck}
            color={ACCOUNT_COLOR}
            title={t('Typ konta')}
            description={t('Otwórz panel trenera')}
            value={t('Trener')}
            to={TRAINER_PANEL_PATH}
          />
        ) : !signupEnabled ? (
          <SettingsRow
            icon={UserCog}
            color={ACCOUNT_COLOR}
            title={t('Typ konta')}
            description={t('Zmiana na konto trenera jest chwilowo niedostępna')}
            control={<span className="text-sm text-muted-foreground">{isGuest ? t('Gość') : t('Sportowiec')}</span>}
          />
        ) : (
          <SettingsLinkRow
            icon={UserCog}
            color={ACCOUNT_COLOR}
            title={t('Typ konta')}
            description={t('Zmień na konto trenera')}
            value={isGuest ? t('Gość') : t('Sportowiec')}
            onClick={() => {
              haptic('tap');
              setSheetOpen(true);
            }}
          />
        )}
        {!isGuest && <PasswordRow email={userProfile.email} googleLinked={Boolean(userProfile.googleLinked)} />}
        <DeleteAccountRow
          email={userProfile.email}
          hasPassword={!isGuest && !userProfile.googleLinked}
          isTrainer={userProfile.role === 'trainer'}
        />
      </SettingsGroup>

      <Sheet open={sheetOpen && signupEnabled} onOpenChange={setSheetOpen}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5"
        >
          <SheetHeader className="mb-5 text-left">
            <SheetTitle className="font-headline text-2xl font-bold">{t('Konto trenera')}</SheetTitle>
            <SheetDescription>
              {t('Prowadzisz treningi innych osób? Na koncie trenera sportowcy sami się do Ciebie zgłaszają, a Ty widzisz, jak im idzie.')}
            </SheetDescription>
          </SheetHeader>

          <ul className="space-y-4">
            {BENEFITS.map(({ icon: Icon, color, title, text }) => (
              <li key={title} className="flex gap-3">
                <span
                  className="grid h-9 w-9 shrink-0 place-items-center"
                  style={{ color }}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold leading-snug">{title}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ul>

          {isGuest ? (
            <>
              <p className="mt-6 text-sm text-muted-foreground">
                {t('Konto trenera wymaga rejestracji. Załóż konto, a potem zmień jego typ tutaj, w ustawieniach.')}
              </p>
              <Button asChild className="mt-3 h-12 w-full text-base">
                <Link to="/register">{t('Załóż konto')}</Link>
              </Button>
            </>
          ) : (
            <Button className="mt-6 h-12 w-full text-base" onClick={() => setConfirmOpen(true)}>
              {t('Zmień na konto trenera')}
            </Button>
          )}

          {/* Inside the sheet, so the dialog stacks on it instead of dismissing it. */}
          <AlertDialog open={confirmOpen} onOpenChange={(open) => !isSwitching && setConfirmOpen(open)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('Zmienić konto na konto trenera?')}</AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <ul className="list-disc space-y-1.5 pl-4 text-left">
                    <li>{t('Twoje imię, zdjęcie i miasto zobaczy każdy w bazie trenerów.')}</li>
                    <li>
                      {t('Znikniesz z listy sportowców w Społeczności i nie dostaniesz nowych zaproszeń do znajomych. Obecni znajomi zostają.')}
                    </li>
                    {userProfile.trainerId && <li>{t('Współpraca z Twoim obecnym trenerem się zakończy.')}</li>}
                    <li>{t('Tej zmiany nie cofniesz w aplikacji.')}</li>
                  </ul>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isSwitching}>{t('Anuluj')}</AlertDialogCancel>
                <AlertDialogAction
                  disabled={isSwitching}
                  onClick={(event) => {
                    // Stay open until the server answers; `switchToTrainer` closes it.
                    event.preventDefault();
                    void switchToTrainer();
                  }}
                >
                  {isSwitching && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t('Zmień typ konta')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </SheetContent>
      </Sheet>
    </>
  );
}
