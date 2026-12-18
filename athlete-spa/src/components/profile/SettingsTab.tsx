import { useEffect, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { useUser } from '@/lib/db-hooks';
import { photos, PHOTO_FOCUS } from '@/lib/photos';
import { resolveMediaUrl } from '@/lib/api-client';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { AccountTypeSection } from './AccountTypeSection';
import { IntegrationsSection } from './IntegrationsSection';
import { HealthIntegrationsSection } from './HealthIntegrationsSection';
import { AppSettingsSections } from './AppSettingsSections';
import { OfflineDataSection } from './OfflineDataSection';

const APP_VERSION = __APP_VERSION__;

const ROLE_LABELS: Record<string, string> = {
  athlete: t('Sportowiec'),
  trainer: t('Trener'),
  admin: t('Administrator'),
};

const initials = (name: string | null | undefined) =>
  (name ?? '')
    .split(' ')
    .filter(Boolean)
    .map(part => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'U';

/** Chips that jump to each section; built from the sections actually on the page. */
function SectionJump({ root }: { root: React.RefObject<HTMLDivElement | null> }) {
  const [sections, setSections] = useState<{ id: string; title: string }[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const read = () =>
      setSections(
        [...el.querySelectorAll<HTMLElement>('.settings-group[id]')].map(node => ({ id: node.id, title: node.dataset.settingsTitle ?? node.id }))
      );
    read();
    // Sections such as health or offline data appear once their data loads.
    const observer = new MutationObserver(read);
    observer.observe(el, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [root]);

  useEffect(() => {
    if (sections.length === 0) return;
    const seen = new IntersectionObserver(
      entries => {
        const top = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id);
      },
      { rootMargin: '-15% 0px -80% 0px' }
    );
    sections.forEach(({ id }) => {
      const node = document.getElementById(id);
      if (node) seen.observe(node);
    });
    return () => seen.disconnect();
  }, [sections]);

  // Keep the current section's chip in sight as the page scrolls past it.
  useEffect(() => {
    if (!active) return;
    // Scroll only the strip sideways: scrollIntoView would also move the page and cut short a jump in progress.
    const strip = stripRef.current;
    const chip = strip?.querySelector<HTMLElement>(`[data-target="${active}"]`);
    if (strip && chip) strip.scrollTo({ left: chip.offsetLeft - (strip.clientWidth - chip.offsetWidth) / 2, behavior: 'smooth' });
  }, [active]);

  if (sections.length < 2) return null;

  return (
    <nav aria-label={t('Sekcje ustawień')} className="sticky top-[var(--app-top)] z-20 -mx-4 border-b border-border bg-background/95 backdrop-blur-xl transition-[top] duration-300 group-data-[chrome=hidden]/chrome:top-[env(safe-area-inset-top)]">
      <div ref={stripRef} className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 py-2.5">
        {sections.map(({ id, title }, index) => (
          <button
            key={id}
            type="button"
            data-target={id}
            aria-current={active === id ? 'true' : undefined}
            onClick={() => {
              haptic('tap');
              document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className={cn(
              'flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[12.5px] font-semibold transition-colors',
              active === id ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground'
            )}
          >
            <span className={cn('num text-[0.9375rem]', active === id ? 'text-background/60' : 'text-primary')}>{String(index + 1).padStart(2, '0')}</span>
            {title}
          </button>
        ))}
      </div>
    </nav>
  );
}

/** "Ty" → Ustawienia: the account type, how the app behaves on this device, its integrations, and the way out. */
export function SettingsTab({ onLogout }: { onLogout: () => void }) {
  const { user } = useUser();
  const { userProfile, isLoading, refetch } = useUserProfile();
  const sectionsRef = useRef<HTMLDivElement>(null);

  const role = user?.isGuest ? t('Gość') : ROLE_LABELS[userProfile?.role ?? ''] ?? t('Sportowiec');
  const avatarSrc = userProfile?.avatarUrl ? resolveMediaUrl(userProfile.avatarUrl) : undefined;

  return (
    <div className="space-y-5">
      <header className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
        <img
          src={photos.locker}
          alt=""
          aria-hidden
          className="absolute inset-0 -z-10 h-full w-full object-cover"
          style={{ objectPosition: PHOTO_FOCUS[photos.locker] }}
        />
        <span aria-hidden className="photo-scrim absolute inset-0 -z-10" />
        <div className="flex min-h-[15rem] flex-col justify-end px-5 pb-5 pt-14">
          <p className="eyebrow">{t('Ustawienia')}</p>
          <div className="mt-3 flex items-end gap-3.5">
            <Avatar className="h-14 w-14 shrink-0 rounded-lg ring-2 ring-white/80">
              {avatarSrc && <AvatarImage src={avatarSrc} alt="" className="object-cover" />}
              <AvatarFallback className="rounded-lg bg-neutral-800 font-display text-xl font-bold text-white">
                {isLoading ? '' : initials(userProfile?.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <h1 className="font-poster truncate text-[2.5rem]">{userProfile?.name || t('Twoje konto')}</h1>
              <p className="font-deck mt-1 truncate text-[1rem] text-foreground/80">
                {role}
                {user?.email && !user.isGuest ? ` · ${user.email}` : ''}
              </p>
            </div>
          </div>
        </div>
      </header>

      <SectionJump root={sectionsRef} />

      <div ref={sectionsRef} className="settings-index space-y-7">
        <AccountTypeSection />

        <IntegrationsSection
          isStravaConnected={!!userProfile?.stravaConnected}
          isProfileLoading={isLoading}
          onStravaChanged={() => void refetch()}
        />

        <HealthIntegrationsSection />

        <AppSettingsSections />

        <OfflineDataSection />
      </div>

      <footer className="rule pt-3">
        <button
          type="button"
          onClick={onLogout}
          className="row-tap flex w-full items-center gap-3.5 py-3.5 text-left text-destructive"
        >
          <span className="grid w-6 shrink-0 place-items-center">
            <LogOut className="h-[19px] w-[19px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{t('Wyloguj się')}</span>
            {user?.isGuest && <span className="mt-0.5 block text-xs text-muted-foreground">{t('Konto gościa jest przypisane do tego urządzenia.')}</span>}
          </span>
        </button>
        <p className="font-label border-t border-border pt-3 text-center text-[10px] font-bold text-muted-foreground">
          {t('Wersja {version}', { version: APP_VERSION })}
        </p>
      </footer>
    </div>
  );
}
