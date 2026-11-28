import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { t } from '@/i18n';
import { AccountTypeSection } from './AccountTypeSection';
import { IntegrationsSection } from './IntegrationsSection';
import { HealthIntegrationsSection } from './HealthIntegrationsSection';
import { AppSettingsSections } from './AppSettingsSections';
import { OfflineDataSection } from './OfflineDataSection';

/** "Ty" → Ustawienia: the account type, how the app behaves on this device, its integrations, and the way out. */
export function SettingsTab({ onLogout }: { onLogout: () => void }) {
  const { userProfile, isLoading, refetch } = useUserProfile();

  return (
    <div className="space-y-5">
      <AccountTypeSection />

      <IntegrationsSection
        isStravaConnected={!!userProfile?.stravaConnected}
        isProfileLoading={isLoading}
        onStravaChanged={() => void refetch()}
      />

      <HealthIntegrationsSection />

      <AppSettingsSections />

      <OfflineDataSection />

      <Button
        type="button"
        variant="outline"
        onClick={onLogout}
        className="w-full border-destructive/30 text-destructive active:text-destructive"
      >
        <LogOut className="mr-2 h-4 w-4" />
        {t('Wyloguj się')}
      </Button>
    </div>
  );
}
