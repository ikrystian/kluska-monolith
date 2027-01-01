import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Check, Dumbbell, MapPin, Plus, Settings, Share2, UserPen, UserPlus, X, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProfileSummary } from '@/components/dashboard/ProfileSummary';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { useUser } from '@/lib/db-hooks';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { SettingsGroup, SettingsLinkRow } from './profile-ui';

const COMPLETENESS_HIDDEN_KEY = 'athlete-spa:profile-completeness-hidden';

function readHidden(): boolean {
  try {
    return localStorage.getItem(COMPLETENESS_HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

interface ProfileStep {
  key: string;
  label: string;
  icon: LucideIcon;
  done: boolean;
  onClick: () => void;
}

/**
 * Checklist of what makes a profile worth visiting — photo, city, a social
 * link, home gyms. It goes away once everything is filled in, or when the
 * athlete hides it.
 */
function ProfileCompleteness({ steps }: { steps: ProfileStep[] }) {
  const [hidden, setHidden] = useState(readHidden);
  const doneCount = steps.filter(s => s.done).length;
  if (hidden || doneCount === steps.length) return null;

  const hide = () => {
    haptic('tap');
    setHidden(true);
    try {
      localStorage.setItem(COMPLETENESS_HIDDEN_KEY, '1');
    } catch {
      // Storage unavailable — it comes back after a reload.
    }
  };

  return (
    <section className="rounded-2xl bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{t('Uzupełnij profil')}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t('Znajomi łatwiej Cię rozpoznają i znajdą na siłowni.')}
          </p>
        </div>
        <button
          type="button"
          onClick={hide}
          aria-label={t('Ukryj')}
          className="press -mr-1.5 -mt-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-secondary"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex items-center gap-2.5">
        <div className="flex h-1.5 flex-1 gap-1">
          {steps.map(s => (
            <span key={s.key} className={cn('flex-1 rounded-full', s.done ? 'bg-volt' : 'bg-foreground/10')} />
          ))}
        </div>
        <span className="text-xs font-semibold tabular-nums text-muted-foreground">
          {doneCount}/{steps.length}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {steps.map(({ key, label, icon: Icon, done, onClick }) =>
          done ? (
            <span
              key={key}
              className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-muted-foreground"
            >
              <Check className="h-3.5 w-3.5 text-volt" />
              {label}
            </span>
          ) : (
            <button
              key={key}
              type="button"
              onClick={onClick}
              className="press inline-flex h-8 items-center gap-1.5 rounded-full bg-secondary px-3 text-xs font-semibold"
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              <Plus className="h-3 w-3 text-muted-foreground" />
            </button>
          )
        )}
      </div>
    </section>
  );
}

/**
 * "Ty" → Profil: an invitation to finish the profile while it's sparse, the
 * summary of the chosen period (the former Podsumowanie screen), then the
 * rows that edit what other people see.
 */
export function ProfileTab({
  onEditProfile,
  onEditAvatar,
  onEditGyms,
}: {
  onEditProfile: () => void;
  onEditAvatar: () => void;
  onEditGyms: () => void;
}) {
  const { user } = useUser();
  const { userProfile, isLoading } = useUserProfile();
  const favoriteGymsCount = userProfile?.favoriteGymIds?.length ?? 0;
  const links = userProfile?.socialLinks;

  const steps: ProfileStep[] = [
    { key: 'avatar', label: t('Zdjęcie'), icon: Camera, done: !!userProfile?.avatarUrl, onClick: onEditAvatar },
    { key: 'location', label: t('Miasto'), icon: MapPin, done: !!userProfile?.location, onClick: onEditProfile },
    {
      key: 'social',
      label: t('Social media'),
      icon: Share2,
      done: !!(links?.instagram || links?.facebook || links?.twitter),
      onClick: onEditProfile,
    },
    { key: 'gyms', label: t('Siłownie'), icon: Dumbbell, done: favoriteGymsCount > 0, onClick: onEditGyms },
  ];

  return (
    <div className="space-y-5">
      {user?.isGuest ? (
        <div data-tour="you-guest" className="flex flex-col gap-3 border-l-[3px] border-primary py-1 pl-4">
          <div className="flex items-start gap-3">
            <div className="space-y-1">
              <p className="eyebrow flex items-center gap-1.5"><UserPlus className="h-3.5 w-3.5" /> {t('Konto gościa')}</p>
              <p className="font-deck text-[1.0625rem] leading-snug text-muted-foreground">
                {t('Załóż konto, aby zapisać zmiany na stałe — dotychczasowy progres zostanie przeniesiony.')}
              </p>
            </div>
          </div>
          <Button asChild size="sm" className="shrink-0 self-start px-5 font-semibold">
            <Link to="/register">{t('Załóż konto')}</Link>
          </Button>
        </div>
      ) : (
        userProfile && (
          <div data-tour="you-completeness">
            <ProfileCompleteness steps={steps} />
          </div>
        )
      )}

      <div data-tour="you-summary">
        <ProfileSummary />
      </div>

      <div data-tour="you-profile">
        <SettingsGroup title={t('Twój profil')}>
          <SettingsLinkRow
            icon={UserPen}
            color="hsl(var(--primary))"
            title={t('Dane profilu')}
            description={userProfile?.email || t('Imię, email, miasto, social media')}
            onClick={() => userProfile && onEditProfile()}
          />
          <SettingsLinkRow
            icon={Dumbbell}
            color="hsl(var(--volt))"
            title={t('Ulubione siłownie')}
            description={t('Miejsca, w których trenujesz')}
            value={isLoading && !userProfile ? undefined : favoriteGymsCount || t('Brak')}
            onClick={() => userProfile && onEditGyms()}
          />
          <SettingsLinkRow
            icon={Settings}
            color="hsl(var(--muted-foreground))"
            title={t('Ustawienia aplikacji')}
            description={t('Motyw, powiadomienia, integracje')}
            to="/athlete/settings"
          />
        </SettingsGroup>
      </div>
    </div>
  );
}
