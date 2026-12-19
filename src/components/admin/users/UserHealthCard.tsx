'use client';

import useSWR from 'swr';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/components/admin/resource/cells';
import { adminFetch, useLookupValues } from '@/lib/admin/client';

interface HealthInfo {
  connections: {
    provider: string;
    status: string;
    scopes: string[];
    devices: { model?: string; enabledAt?: string; lastUploadAt?: string }[];
    connectedAt?: string;
    lastSuccessAt?: string;
    lastErrorCode?: string;
  }[];
  consent: { version?: string; acceptedAt: string } | null;
  sharing: { trainerId?: string; grantedAt?: string } | null;
  timeZone: string | null;
  events: { type: string; provider?: string; consentVersion?: string; reason?: string; at: string }[];
}

const PROVIDERS: Record<string, string> = { 'google-health': 'Google Health', 'health-connect': 'Health Connect' };
const STATUSES: Record<string, string> = {
  pending: 'Czeka na potwierdzenie',
  active: 'Połączone',
  reauth_required: 'Wymaga ponownego połączenia',
  permissions_missing: 'Brak uprawnień',
};
const SCOPES: Record<string, string> = { activity: 'aktywność', sleep: 'sen', metrics: 'pomiary' };
const EVENTS: Record<string, string> = {
  consent: 'Zgoda na przetwarzanie',
  connect: 'Połączenie źródła',
  disconnect: 'Odłączenie źródła',
  scopes_changed: 'Zmiana zakresu dostępu',
  share_on: 'Włączenie udostępniania trenerowi',
  share_off: 'Wyłączenie udostępniania trenerowi',
  reauth_required: 'Wygaśnięcie dostępu',
  data_deleted: 'Usunięcie danych',
};

/** Linked health sources and consents. The measurements themselves are not available to administrators. */
export function UserHealthCard({ userId }: { userId: string }) {
  const { data, error } = useSWR<HealthInfo>(`/api/admin/users/${userId}/health`, adminFetch);
  const trainerId = data?.sharing?.trainerId;
  const { items } = useLookupValues('users', trainerId ? [trainerId] : []);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">Dane o zdrowiu: połączenia i zgody</CardTitle>
        <CardDescription>
          Same pomiary (kroki, sen, tętno, waga z zegarka) nie są tu dostępne. Zgodnie z polityką prywatności widzi je
          tylko użytkownik oraz trener, któremu je udostępni.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {error ? (
          <p className="text-destructive">{error.message}</p>
        ) : !data ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          <>
            {data.connections.length === 0 && <p className="text-muted-foreground">Brak połączonych źródeł.</p>}
            {data.connections.map((connection) => (
              <div key={connection.provider} className="rounded-md border p-3">
                <p className="font-medium">
                  {PROVIDERS[connection.provider] ?? connection.provider}: {STATUSES[connection.status] ?? connection.status}
                </p>
                <p className="text-muted-foreground">
                  {[
                    connection.connectedAt && `połączono ${formatDate(connection.connectedAt)}`,
                    connection.lastSuccessAt && `ostatnia synchronizacja ${formatDate(connection.lastSuccessAt)}`,
                    connection.scopes.length > 0 && `zakres: ${connection.scopes.map((scope) => SCOPES[scope] ?? scope).join(', ')}`,
                    connection.lastErrorCode && `ostatni błąd: ${connection.lastErrorCode}`,
                  ].filter(Boolean).join(' · ')}
                </p>
                {connection.devices.map((device, index) => (
                  <p key={index} className="text-muted-foreground">
                    Urządzenie: {device.model ?? 'nieznane'}
                    {device.lastUploadAt && `, ostatnie dane ${formatDate(device.lastUploadAt)}`}
                  </p>
                ))}
              </div>
            ))}
            <p>
              <span className="text-muted-foreground">Zgoda na dane o zdrowiu: </span>
              {data.consent ? `${formatDate(data.consent.acceptedAt)} (wersja ${data.consent.version ?? '—'})` : 'brak'}
            </p>
            <p>
              <span className="text-muted-foreground">Udostępnianie trenerowi: </span>
              {data.sharing
                ? `${items[0]?.label ?? trainerId ?? 'włączone'}${data.sharing.grantedAt ? `, od ${formatDate(data.sharing.grantedAt)}` : ''}`
                : 'wyłączone'}
            </p>
            {data.timeZone && (
              <p><span className="text-muted-foreground">Strefa czasowa: </span>{data.timeZone}</p>
            )}
            {data.events.length > 0 && (
              <div>
                <p className="mb-1 font-medium">Historia zgód i połączeń</p>
                <ul className="max-h-60 divide-y overflow-y-auto rounded-md border">
                  {data.events.map((event, index) => (
                    <li key={index} className="flex flex-wrap justify-between gap-x-4 px-3 py-1.5">
                      <span>
                        {EVENTS[event.type] ?? event.type}
                        {event.provider && ` (${PROVIDERS[event.provider] ?? event.provider})`}
                        {event.reason && <span className="text-muted-foreground">, powód: {event.reason}</span>}
                      </span>
                      <span className="tabular-nums text-muted-foreground">{formatDate(event.at)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
