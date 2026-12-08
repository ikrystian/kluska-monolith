import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Loader2, MailCheck, MapPin } from 'lucide-react';
import { Facebook, Instagram, Twitter } from '@/components/ui/social-icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { SettingsGroup } from '@/components/profile/profile-ui';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { ONBOARDING_SKIPPED_KEY } from '@/contexts/AuthContext';
import { useCollection, useUser, useUpdateDoc } from '@/lib/db-hooks';
import { apiFetch } from '@/lib/api-client';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import type { Gender, TrainingLevelType } from '@/models/types/user';
import type { BodyMeasurement, UserProfile } from '@/lib/types';
import { formatDecimal, t } from '@/i18n';

const optionalUrl = z.string().trim().url(t('Podaj pełny adres, np. https://…')).or(z.literal(''));

const toNumber = (value: string) => Number(value.trim().replace(',', '.'));

const inRange = (min: number, max: number) => (value: string) => {
  const n = toNumber(value);
  return value.trim() !== '' && Number.isFinite(n) && n >= min && n <= max;
};

function ageFromIso(value: string): number | null {
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  const today = new Date();
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age--;
  return age;
}

/** The weight is only typed in when there is no figure yet; otherwise it comes from the measurements. */
const buildSchema = (weightFromMeasurements: boolean) => z.object({
  name: z.string().trim().min(2, t('Imię musi mieć co najmniej 2 znaki.')),
  gender: z.enum(['male', 'female', 'other'], { error: t('Wybierz płeć.') }),
  dateOfBirth: z
    .string()
    .min(1, t('Podaj datę urodzenia.'))
    .refine(value => {
      const age = ageFromIso(value);
      return age !== null && age >= 13 && age <= 100;
    }, t('Wiek musi być między 13 a 100 lat.')),
  height: z.string().refine(inRange(100, 250), t('Podaj wzrost od 100 do 250 cm.')),
  weight: weightFromMeasurements ? z.string() : z.string().refine(inRange(30, 300), t('Podaj wagę od 30 do 300 kg.')),
  trainingLevel: z.enum(['beginner', 'intermediate', 'advanced'], { error: t('Wybierz poziom zaawansowania.') }),
  location: z.string().trim().max(80, t('Maksymalnie 80 znaków.')),
  socialLinks: z.object({
    instagram: optionalUrl,
    facebook: optionalUrl,
    twitter: optionalUrl,
  }),
});

type ProfileFormValues = z.infer<ReturnType<typeof buildSchema>>;

const GENDERS: { value: Gender; label: string; disabled?: boolean }[] = [
  { value: 'female', label: t('Kobieta') },
  { value: 'male', label: t('Mężczyzna') },
  { value: 'other', label: t('Inna'), disabled: true },
];

const LEVELS: { value: TrainingLevelType; label: string; description: string }[] = [
  { value: 'beginner', label: t('Początkujący'), description: t('Zaczynam albo ćwiczę od niedawna') },
  {
    value: 'intermediate',
    label: t('Średniozaawansowany'),
    description: t('Trenuję regularnie od kilku miesięcy, znam technikę'),
  },
  { value: 'advanced', label: t('Zaawansowany'), description: t('Trenuję od lat, znam różne metody i periodyzację') },
];

const SOCIAL_FIELDS = [
  { name: 'socialLinks.instagram', label: 'Instagram', icon: Instagram, placeholder: t('https://instagram.com/twojprofil') },
  { name: 'socialLinks.facebook', label: 'Facebook', icon: Facebook, placeholder: t('https://facebook.com/twojprofil') },
  { name: 'socialLinks.twitter', label: 'Twitter / X', icon: Twitter, placeholder: t('https://x.com/twojprofil') },
] as const;

const formatNumber = (value: number | undefined) => (value === undefined || value === null ? '' : String(value));

const SEND_ERROR = () => t('Nie udało się wysłać linku. Spróbuj ponownie.');

/**
 * The address changes only after the link mailed to the new one is opened, so
 * this is its own action rather than part of the profile form. Accounts made
 * with Google keep Google's address.
 */
function EmailSection({ userProfile }: { userProfile: UserProfile }) {
  const { user } = useUser();
  const { toast } = useToast();
  const { refetch } = useUserProfile();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user?.isGuest) return null;

  if (userProfile.googleLinked) {
    return (
      <SettingsGroup
        title={t('Adres email')}
        footer={t('Konto jest połączone z Google, więc adres email nie może zostać zmieniony.')}
      >
        <div className="p-4">
          <Input value={userProfile.email} readOnly disabled aria-label={t('Adres email')} />
        </div>
      </SettingsGroup>
    );
  }

  const send = async () => {
    const email = value.trim();
    if (!z.string().email().safeParse(email).success) {
      setError(t('Nieprawidłowy adres email.'));
      return;
    }
    setError('');
    setBusy(true);
    try {
      const response = await apiFetch('/api/account/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(result.error || SEND_ERROR());
        return;
      }
      setValue('');
      await refetch();
      toast({
        title: t('Wysłaliśmy link potwierdzający'),
        description: t('Kliknij go w wiadomości wysłanej na {email}, aby zmienić adres.', { email }),
      });
    } catch {
      setError(SEND_ERROR());
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      const response = await apiFetch('/api/account/email', { method: 'DELETE' });
      if (!response.ok) throw new Error();
      await refetch();
      toast({ title: t('Anulowano zmianę adresu.') });
    } catch {
      toast({ title: t('Błąd!'), description: t('Nie udało się anulować zmiany.'), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsGroup
      title={t('Adres email')}
      footer={t('Adres zmieni się dopiero po kliknięciu linku w wiadomości wysłanej na nowy adres.')}
    >
      <div className="space-y-3 p-4">
        <Input value={userProfile.email} readOnly disabled aria-label={t('Adres email')} />

        {userProfile.pendingEmail && (
          <div className="flex items-start gap-3 rounded-xl bg-secondary/60 p-3">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0 flex-1 text-sm">
              <p>{t('Czekamy na potwierdzenie adresu {email}.', { email: userProfile.pendingEmail })}</p>
              <button
                type="button"
                onClick={cancel}
                disabled={busy}
                className="mt-1 text-xs font-semibold text-muted-foreground underline-offset-2 hover:underline disabled:opacity-50"
              >
                {t('Anuluj zmianę')}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <Input
            type="email"
            autoComplete="off"
            placeholder={t('Nowy adres email')}
            aria-label={t('Nowy adres email')}
            value={value}
            onChange={e => {
              setValue(e.target.value);
              setError('');
            }}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void send();
              }
            }}
          />
          {error && <p className="text-sm font-medium text-destructive">{error}</p>}
          <Button
            type="button"
            variant="secondary"
            className="h-10 w-full rounded-full font-semibold"
            disabled={busy || !value.trim()}
            onClick={send}
          >
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('Wyślij link potwierdzający')}
          </Button>
        </div>
      </div>
    </SettingsGroup>
  );
}

function ProfileEditForm({ userProfile, measuredWeight }: { userProfile: UserProfile; measuredWeight?: number }) {
  const { user } = useUser();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { refetch } = useUserProfile();
  const { updateDoc } = useUpdateDoc();

  // The latest measurement wins over the figure from onboarding.
  const knownWeight = measuredWeight ?? (userProfile.weight && userProfile.weight > 0 ? userProfile.weight : undefined);
  const [schema] = useState(() => buildSchema(knownWeight !== undefined));

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: userProfile.name || '',
      gender: userProfile.gender,
      // The API sends a full ISO timestamp; the date input wants the calendar day only.
      dateOfBirth: userProfile.dateOfBirth?.slice(0, 10) ?? '',
      height: formatNumber(userProfile.height),
      weight: formatNumber(knownWeight),
      trainingLevel: userProfile.trainingLevel,
      location: userProfile.location || '',
      socialLinks: {
        instagram: userProfile.socialLinks?.instagram || '',
        facebook: userProfile.socialLinks?.facebook || '',
        twitter: userProfile.socialLinks?.twitter || '',
      },
    },
  });

  const onSubmit = async (data: ProfileFormValues) => {
    if (!user) return;
    try {
      await updateDoc('users', user.uid, {
        name: data.name,
        gender: data.gender,
        dateOfBirth: data.dateOfBirth,
        height: toNumber(data.height),
        weight: knownWeight ?? toNumber(data.weight),
        trainingLevel: data.trainingLevel,
        location: data.location,
        socialLinks: data.socialLinks,
        // Every onboarding answer is filled in now, so a skipped wizard no longer needs a reminder.
        onboardingCompleted: true,
      });
      localStorage.removeItem(ONBOARDING_SKIPPED_KEY);
      await refetch();
      toast({ title: t('Zapisano'), description: t('Twój profil został zaktualizowany.') });
      navigate('/athlete/you');
    } catch {
      toast({ title: t('Błąd!'), description: t('Nie udało się zaktualizować profilu.'), variant: 'destructive' });
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <SettingsGroup title={t('Dane osobowe')} footer={t('Te dane widzą Twoi znajomi i trener.')}>
          <div className="space-y-4 p-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Imię i nazwisko')}</FormLabel>
                  <FormControl>
                    <Input autoComplete="name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="gender"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Płeć')}</FormLabel>
                  <div role="radiogroup" aria-label={t('Płeć')} className="grid grid-cols-3 gap-2">
                    {GENDERS.map(option => {
                      const selected = field.value === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          disabled={option.disabled && !selected}
                          onClick={() => {
                            haptic('tap');
                            field.onChange(option.value);
                          }}
                          className={cn(
                            'h-11 rounded-xl text-sm font-semibold ring-1 transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                            selected ? 'bg-primary/15 text-primary ring-primary' : 'bg-secondary/60 ring-transparent'
                          )}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="dateOfBirth"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Data urodzenia')}</FormLabel>
                  <FormControl>
                    <Input
                      type="date"
                      autoComplete="bday"
                      max={new Date().toISOString().slice(0, 10)}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </SettingsGroup>

        <SettingsGroup title={t('Ciało i trening')}>
          <div className="space-y-4 p-4">
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="height"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('Wzrost')} (cm)</FormLabel>
                    <FormControl>
                      <Input inputMode="decimal" autoComplete="off" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {knownWeight !== undefined ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium leading-none">{t('Waga')} (kg)</p>
                  <Input value={formatDecimal(knownWeight, 1)} readOnly disabled aria-label={t('Waga')} />
                </div>
              ) : (
                <FormField
                  control={form.control}
                  name="weight"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Waga')} (kg)</FormLabel>
                      <FormControl>
                        <Input inputMode="decimal" autoComplete="off" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </div>
            {knownWeight !== undefined && (
              <p className="-mt-2 text-xs text-muted-foreground">
                {t('Waga aktualizuje się na podstawie pomiarów.')}{' '}
                <Link to="/athlete/measurements" className="font-semibold text-primary underline-offset-2 hover:underline">
                  {t('Dodaj pomiar')}
                </Link>
              </p>
            )}
            <FormField
              control={form.control}
              name="trainingLevel"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Poziom zaawansowania')}</FormLabel>
                  <div role="radiogroup" aria-label={t('Poziom zaawansowania')} className="space-y-2">
                    {LEVELS.map(level => {
                      const selected = field.value === level.value;
                      return (
                        <button
                          key={level.value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => {
                            haptic('tap');
                            field.onChange(level.value);
                          }}
                          className={cn(
                            'flex w-full items-center gap-3 rounded-xl p-3 text-left ring-1 transition-colors',
                            selected ? 'bg-primary/15 ring-primary' : 'bg-secondary/60 ring-transparent'
                          )}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold">{level.label}</span>
                            <span className="mt-0.5 block text-xs text-muted-foreground">{level.description}</span>
                          </span>
                          {selected && <Check className="h-4 w-4 shrink-0 text-primary" strokeWidth={3} />}
                        </button>
                      );
                    })}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </SettingsGroup>

        <SettingsGroup title={t('Miasto')}>
          <div className="space-y-4 p-4">
            <FormField
              control={form.control}
              name="location"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" /> {t('Miasto')}
                  </FormLabel>
                  <FormControl>
                    <Input placeholder={t('np. Kraków')} autoComplete="address-level2" {...field} />
                  </FormControl>
                  <p className="text-xs text-muted-foreground">{t('Pomaga znaleźć Cię sportowcom z okolicy.')}</p>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </SettingsGroup>

        <SettingsGroup title={t('Media społecznościowe')}>
          <div className="space-y-3 p-4">
            {SOCIAL_FIELDS.map(({ name, label, icon: Icon, placeholder }) => (
              <FormField
                key={name}
                control={form.control}
                name={name}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Icon className="h-3.5 w-3.5" /> {label}
                    </FormLabel>
                    <FormControl>
                      <Input type="url" inputMode="url" placeholder={placeholder} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}
          </div>
        </SettingsGroup>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            className="h-11 flex-1 rounded-full font-semibold"
            onClick={() => navigate('/athlete/you')}
          >
            {t('Anuluj')}
          </Button>
          <Button
            type="submit"
            className="h-11 flex-[2] rounded-full font-semibold"
            disabled={form.formState.isSubmitting || !form.formState.isDirty}
          >
            {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('Zapisz zmiany')}
          </Button>
        </div>
      </form>
    </Form>
  );
}

/** `/athlete/you/edit` — everything the athlete entered in onboarding plus the public profile details. */
export default function ProfileEditPage() {
  const { user } = useUser();
  const { userProfile, isLoading } = useUserProfile();
  const { data: latestMeasurements, isLoading: measurementsLoading } = useCollection<BodyMeasurement>(
    user ? 'bodyMeasurements' : null,
    { ownerId: user?.uid },
    { sort: { date: -1 }, limit: 1 }
  );
  const latestWeight = latestMeasurements?.[0]?.weight;
  // The form reads its initial values once, so it waits for the measurement.
  const ready = Boolean(userProfile) && !(measurementsLoading && !latestMeasurements);

  return (
    <div className="page space-y-5">
      {userProfile && ready ? (
        <>
          <EmailSection userProfile={userProfile} />
          <ProfileEditForm userProfile={userProfile} measuredWeight={latestWeight && latestWeight > 0 ? latestWeight : undefined} />
        </>
      ) : isLoading || measurementsLoading ? (
        <div className="space-y-5">
          <Skeleton className="h-64 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : null}
    </div>
  );
}
