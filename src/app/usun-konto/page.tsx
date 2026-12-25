import Link from 'next/link';
import { AuthCard } from '@/components/auth/AuthCard';
import { DeleteAccountForm } from './DeleteAccountForm';

export const metadata = {
  title: 'Usuń konto | Kluska',
  description: 'Jak usunąć konto #leniwakluska i wszystkie zapisane dane',
};

/** Public address required by Google Play: deleting the account without installing the app. */
export default function DeleteAccountPage() {
  return (
    <AuthCard
      title="Usuń konto"
      description="Usunięcia konta nie da się cofnąć."
      footer={
        <Link href="/polityka-prywatnosci" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
          Polityka prywatności
        </Link>
      }
    >
      <div className="space-y-3 text-sm text-muted-foreground">
        <p>
          <strong className="text-foreground">W aplikacji:</strong> Ustawienia → Konto → Usuń konto. Tak usuniesz też konto
          założone przez Google i konto gościa.
        </p>
        <p>
          <strong className="text-foreground">Tutaj:</strong> podaj e-mail i hasło. Jeśli logujesz się przez Google, najpierw{' '}
          <Link href="/forgot-password" className="font-semibold text-primary underline-offset-4 hover:underline">
            ustaw hasło
          </Link>
          .
        </p>
        <p>
          Usuwamy profil, treningi, biegi, pomiary, zdjęcia, dziennik posiłków, dane o zdrowiu, rozmowy i znajomych. Na koncie
          trenera znikają też plany i diety podopiecznych. Opublikowane artykuły zostają, ale bez nazwy autora.
        </p>
      </div>
      <DeleteAccountForm />
    </AuthCard>
  );
}
