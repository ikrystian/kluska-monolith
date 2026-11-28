import { useEffect, useState } from 'react';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { Activity, HeartPulse, Loader2, Moon, Scale, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { getApiBaseUrl } from '@/lib/api-client';
import { t, tx } from '@/i18n';
import type { HealthSource } from '@/models/types';
import { tint } from './profile-ui';

export const HEALTH_SOURCE_LABEL: Record<HealthSource, string> = {
  'google-health': 'Google Health',
  'health-connect': 'Health Connect',
};

const HEALTH_COLOR = 'hsl(var(--primary))';

/** What the app reads, the same for both sources. */
const READ_ITEMS: { icon: LucideIcon; text: string }[] = [
  { icon: Activity, text: t('Kroki, dystans, kalorie i minuty aktywności') },
  { icon: Moon, text: t('Sen, tętno spoczynkowe i HRV') },
  { icon: Scale, text: t('Waga i tkanka tłuszczowa') },
  { icon: HeartPulse, text: t('Treningi, bez tras GPS') },
];

async function openPrivacyPolicy() {
  const url = `${getApiBaseUrl()}/polityka-prywatnosci#dane-zdrowotne`;
  if (Capacitor.isNativePlatform()) await Browser.open({ url });
  else window.open(url, '_blank', 'noopener');
}

/**
 * Shown before either health source is connected: what is read, what it is
 * used for, and an explicit consent. The checkbox starts unticked every time
 * the sheet opens, and nothing is connected until it is ticked.
 */
export function HealthConsentSheet({
  open,
  onOpenChange,
  source,
  onAccept,
  busy = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source: HealthSource;
  onAccept: () => Promise<void> | void;
  busy?: boolean;
}) {
  const [agreed, setAgreed] = useState(false);
  const label = HEALTH_SOURCE_LABEL[source];

  useEffect(() => {
    if (open) setAgreed(false);
  }, [open, source]);

  const usage = [
    t('Dane tylko odczytujemy. Niczego nie zapisujemy w {label}.', { label }),
    t('Nie używamy ich do reklam ani w funkcjach AI.'),
    t('Trener zobaczy je dopiero wtedy, gdy włączysz udostępnianie.'),
    t('Po odłączeniu usuwamy zsynchronizowane dane.'),
  ];

  return (
    <Sheet open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <SheetContent side="bottom">
        <SheetHeader className="mb-5">
          <SheetTitle>{t('Połącz dane o zdrowiu')}</SheetTitle>
          <SheetDescription>
            {t('Zanim połączysz {label}, sprawdź, co odczytamy i jak z tego korzystamy.', { label })}
          </SheetDescription>
        </SheetHeader>

        <h3 className="mb-2 text-xs font-semibold text-muted-foreground">{t('Co odczytamy')}</h3>
        <ul className="space-y-2.5">
          {READ_ITEMS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3">
              <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
                style={{ backgroundColor: tint(HEALTH_COLOR, 15), color: HEALTH_COLOR }}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="text-sm font-medium leading-snug">{text}</span>
            </li>
          ))}
        </ul>

        <h3 className="mb-2 mt-5 text-xs font-semibold text-muted-foreground">{t('Jak korzystamy z danych')}</h3>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
          {usage.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>

        {source === 'google-health' && (
          <p className="mt-4 rounded-xl bg-secondary px-3.5 py-3 text-sm leading-relaxed text-muted-foreground">
            {t('W czasie pilotażu Google pokaże ostrzeżenie o niezweryfikowanej aplikacji. Możesz wybrać inne konto Google niż to, którym się logujesz.')}
          </p>
        )}

        <p className="mt-4 text-sm text-muted-foreground">
          {tx('Szczegóły znajdziesz w <privacy>polityce prywatności</privacy>.', {
            privacy: (children) => (
              <button
                type="button"
                onClick={() => void openPrivacyPolicy()}
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                {children}
              </button>
            ),
          })}
        </p>

        <div className="mt-5 flex items-start gap-3">
          <Checkbox
            id="health-consent"
            checked={agreed}
            onCheckedChange={(checked) => setAgreed(checked === true)}
            disabled={busy}
            className="mt-0.5"
          />
          <label htmlFor="health-consent" className="cursor-pointer text-sm font-medium leading-snug">
            {t('Zgadzam się na przetwarzanie moich danych o zdrowiu w tym celu')}
          </label>
        </div>

        <Button type="button" className="mt-5 w-full" disabled={!agreed || busy} onClick={() => void onAccept()}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {t('Połącz')}
        </Button>
      </SheetContent>
    </Sheet>
  );
}
