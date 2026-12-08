import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { OPEN_OVERLAY_SELECTOR } from '@/hooks/useAndroidBackButton';
import { useDoc, useUser } from '@/lib/db-hooks';
import { saveProfileFields } from '@/lib/profile-fields';
import { isTourActive } from '@/lib/tours/engine';
import { useProductUpdates, type ProductUpdate } from '@/lib/product-updates';
import type { UserProfile } from '@/models/types';
import { getLanguage, plural, t } from '@/i18n';
import { UpdateCard } from './UpdateCard';

/** At most this many cards open the sheet; the rest are one tap away on the list. */
const MAX_IN_SHEET = 3;
/** Lets the screen settle (and a first-visit tour claim it) before anything slides up. */
const FIRST_CHECK_MS = 3000;
const RECHECK_MS = 2000;

/** The athlete is in the middle of something, or another layer is already on top. */
function isBusy(pathname: string, search: string): boolean {
  if (document.visibilityState !== 'visible') return true;
  if (isTourActive() || document.querySelector(OPEN_OVERLAY_SELECTOR)) return true;
  // A workout in progress and the list itself are no place for a pop-up.
  if (pathname === '/athlete/log' && new URLSearchParams(search).has('logId')) return true;
  return pathname.startsWith('/athlete/whats-new');
}

/**
 * „Co nowego”: slides up once when the athlete opens the app with announcements
 * they have not seen, and never over a workout, a tour or another sheet. Closing
 * it — by any means — marks everything as seen on the account, so it does not
 * return on another device. Renders nothing otherwise.
 *
 * It also keeps the account's language current, because notifications and
 * e-mails written by the server follow it.
 */
export function WhatsNewHost() {
  const { pathname, search } = useLocation();
  const { user } = useUser();
  const uid = user?.uid;
  const { data: profile } = useDoc<UserProfile>('users', uid ?? null);
  const { newUpdates, markSeen } = useProductUpdates();

  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<ProductUpdate[]>([]);
  const [hiddenCount, setHiddenCount] = useState(0);
  const newestRef = useRef('');
  // One automatic opening per app start: whatever is published meanwhile waits for the next one.
  const handledRef = useRef(false);

  const language = getLanguage();
  useEffect(() => {
    if (uid && profile && profile.language !== language) void saveProfileFields(uid, { language });
  }, [uid, profile, language]);

  const pending = newUpdates.length > 0 && !handledRef.current;
  useEffect(() => {
    if (!pending) return;

    let timer = window.setTimeout(function check() {
      if (isBusy(pathname, search)) {
        timer = window.setTimeout(check, RECHECK_MS);
        return;
      }
      handledRef.current = true;
      newestRef.current = newUpdates[0].publishedAt;
      setShown(newUpdates.slice(0, MAX_IN_SHEET));
      setHiddenCount(Math.max(0, newUpdates.length - MAX_IN_SHEET));
      setOpen(true);
    }, FIRST_CHECK_MS);

    return () => window.clearTimeout(timer);
    // The first check is deliberately not restarted by every re-render of the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, pathname, search]);

  const close = () => {
    setOpen(false);
    if (newestRef.current) void markSeen(newestRef.current);
  };

  return (
    <Sheet open={open} onOpenChange={next => (next ? setOpen(true) : close())}>
      <SheetContent side="bottom" className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden px-0 pb-0">
        <SheetHeader className="px-5">
          <p className="eyebrow">{t('Co nowego')}</p>
          <SheetTitle className="sr-only">{t('Co nowego w aplikacji')}</SheetTitle>
          <SheetDescription className="sr-only">{t('Nowe funkcje w aplikacji')}</SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto overscroll-contain px-5 pt-3">
          {shown.map(update => (
            <UpdateCard key={update.id} update={update} onNavigate={close} className="py-5 first:pt-1" />
          ))}
        </div>

        <div className="space-y-2 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
          {hiddenCount > 0 && (
            <Link
              to="/athlete/whats-new"
              onClick={close}
              className="block text-center text-sm font-semibold text-primary"
            >
              {t('Zobacz wszystkie nowości (jeszcze {more})', { more: plural(hiddenCount, 'wpis', 'wpisy', 'wpisów') })}
            </Link>
          )}
          <Button className="w-full rounded-full" onClick={close}>
            {t('Rozumiem')}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
