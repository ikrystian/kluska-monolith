import { MapPinOff } from '@/components/icons';
import { cn } from '@/lib/utils';
import { t, tx } from '@/i18n';

/** Stands in for a run map when no Mapbox token is configured. */
export function MapUnavailable({ className }: { className?: string }) {
  return (
    <div className={cn('grid place-items-center bg-secondary/40 p-6 text-center', className)}>
      <div className="max-w-xs">
        <MapPinOff className="mx-auto h-6 w-6 text-muted-foreground" />
        <p className="mt-2 text-sm font-semibold">{t('Mapa nie jest skonfigurowana')}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {tx('Dodaj publiczny token Mapbox jako <code>VITE_MAPBOX_TOKEN</code> w pliku <code>athlete-spa/.env</code>.', {
            code: (children) => <code className="rounded bg-secondary px-1 py-0.5">{children}</code>,
          })}
        </p>
      </div>
    </div>
  );
}
