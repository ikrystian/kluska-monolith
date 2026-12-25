import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SettingsTab } from '@/components/profile/SettingsTab';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useUser } from '@/lib/db-hooks';
import { useAuth } from '@/contexts/AuthContext';
import { haptic } from '@/lib/haptics';
import { t } from '@/i18n';

export default function SettingsPage() {
  const { user } = useUser();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [guestLogoutOpen, setGuestLogoutOpen] = useState(false);

  const doLogout = () => {
    logout();
    navigate('/login');
  };

  const handleLogout = () => {
    haptic('impact');
    if (user?.isGuest) {
      setGuestLogoutOpen(true);
      return;
    }
    doLogout();
  };

  return (
    <div className="page space-y-6">
      <SettingsTab onLogout={handleLogout} />

      <ConfirmDialog
        open={guestLogoutOpen}
        onOpenChange={setGuestLogoutOpen}
        title={t('Wylogować konto gościa?')}
        description={t('Twoje dane są przypisane do tego urządzenia. Po wylogowaniu stracisz do nich dostęp. Załóż konto, aby je zachować.')}
        confirmLabel={t('Rozumiem, wyloguj mnie')}
        onConfirm={doLogout}
      />
    </div>
  );
}
