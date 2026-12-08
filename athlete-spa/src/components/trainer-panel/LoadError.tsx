import { CloudOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/section';
import { t } from '@/i18n';

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <EmptyState
      icon={CloudOff}
      title={t('Nie udało się wczytać danych')}
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          {t('Spróbuj ponownie')}
        </Button>
      }
    />
  );
}
