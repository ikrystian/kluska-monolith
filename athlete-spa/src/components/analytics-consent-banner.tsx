import { useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { isAnalyticsAvailable, setAnalyticsConsent, useAnalyticsConsent } from '@/lib/analytics';
import { getApiBaseUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { t, tx } from '@/i18n';

/** Screens with their own controls at the bottom; the question waits for the next one. */
const QUIET_PATHS = [
  '/athlete/onboarding',
  '/athlete/log',
  '/athlete/chat',
  '/athlete/running/record',
  '/athlete/pushups/session',
  '/athlete/intervals/session',
];

/**
 * Asks once whether Google Analytics may run. It does not block the app, and
 * no answer means no. Both buttons look the same on purpose: refusing has to
 * be as easy as agreeing.
 */
export function AnalyticsConsentBanner() {
  const { pathname } = useLocation();
  const consent = useAnalyticsConsent();

  if (!isAnalyticsAvailable || consent !== null) return null;
  if (QUIET_PATHS.some((path) => pathname.startsWith(path))) return null;

  return (
    <div
      role="dialog"
      aria-labelledby="analytics-consent-title"
      aria-describedby="analytics-consent-text"
      // Marks it as an open layer (OPEN_OVERLAY_SELECTOR), so tours and „Co nowego” wait for the answer.
      data-state="open"
      className={cn(
        'app-column fixed inset-x-0 z-[45] px-3 animate-in slide-in-from-bottom-4 fade-in duration-300',
        pathname.startsWith('/athlete')
          ? 'bottom-[calc(var(--app-bottom)+0.75rem)]'
          : 'bottom-[calc(env(safe-area-inset-bottom)+0.75rem)]'
      )}
    >
      <div className="rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-xl">
        <p id="analytics-consent-title" className="text-sm font-semibold">
          {t('Statystyki odwiedzin')}
        </p>
        <p id="analytics-consent-text" className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {tx(
            'Za Twoją zgodą użyjemy plików cookie Google Analytics, żeby wiedzieć, które ekrany są używane. Zdanie zmienisz w ustawieniach. <privacy>Polityka prywatności</privacy>',
            {
              privacy: (children) => (
                <a
                  href={`${getApiBaseUrl()}/polityka-prywatnosci`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-primary underline-offset-4 hover:underline"
                >
                  {children}
                </a>
              ),
            }
          )}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" onClick={() => setAnalyticsConsent('denied')}>
            {t('Odrzuć')}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setAnalyticsConsent('granted')}>
            {t('Akceptuj')}
          </Button>
        </div>
      </div>
    </div>
  );
}
