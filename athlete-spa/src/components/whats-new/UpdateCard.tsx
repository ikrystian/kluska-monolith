import type { MouseEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { ChevronRight } from 'lucide-react';
import { resolveMediaUrl } from '@/lib/api-client';
import { localizedUpdate, needsAppUpdate, type ProductUpdate } from '@/lib/product-updates';
import { resolveStoredImageUrl } from '@/lib/upload';
import { cn } from '@/lib/utils';
import { formatDate, t } from '@/i18n';

/** Plain text of an announcement: paragraphs split by a blank line, "- " lines as a list. */
function UpdateBody({ body }: { body: string }) {
  const blocks = body
    .split(/\n\s*\n/)
    .map(block => block.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-foreground/90">
      {blocks.map((block, index) => {
        const lines = block.split('\n').map(line => line.trim());
        if (lines.every(line => /^[-•]\s+/.test(line))) {
          return (
            <ul key={index} className="list-disc space-y-1 pl-5">
              {lines.map((line, i) => (
                <li key={i}>{line.replace(/^[-•]\s+/, '')}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={index} className="whitespace-pre-line">
            {block}
          </p>
        );
      })}
    </div>
  );
}

const CTA_CLASS =
  'inline-flex h-10 items-center gap-0.5 self-start rounded-full bg-primary pl-4 pr-3 text-sm font-semibold text-primary-foreground transition-transform active:scale-95';

/** The button of an announcement: a screen of the app, an external page, or — for an older build — a note. */
function UpdateAction({ update, label, onNavigate }: { update: ProductUpdate; label: string; onNavigate?: () => void }) {
  const href = update.link;
  if (!href) return null;

  if (needsAppUpdate(update)) {
    return (
      <p className="rounded-xl bg-secondary px-3.5 py-2.5 text-[13px] font-medium text-muted-foreground">
        {t('Ta funkcja będzie dostępna po aktualizacji aplikacji.')}
      </p>
    );
  }

  const content: ReactNode = (
    <>
      {label || t('Zobacz')}
      <ChevronRight className="h-4 w-4" />
    </>
  );

  if (href.startsWith('/')) {
    return (
      <Link to={href} onClick={onNavigate} className={CTA_CLASS}>
        {content}
      </Link>
    );
  }

  const openExternal = (event: MouseEvent<HTMLAnchorElement>) => {
    onNavigate?.();
    if (!Capacitor.isNativePlatform()) return;
    // Inside the native app a plain link would replace the app's own page.
    event.preventDefault();
    void Browser.open({ url: href });
  };

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={openExternal} className={CTA_CLASS}>
      {content}
    </a>
  );
}

/** One announcement: picture, title, text and the button. Used in the „Co nowego” sheet and on the list screen. */
export function UpdateCard({
  update,
  highlight,
  onNavigate,
  className,
}: {
  update: ProductUpdate;
  /** Draws the „Nowe” badge. */
  highlight?: boolean;
  onNavigate?: () => void;
  className?: string;
}) {
  const texts = localizedUpdate(update);
  const image = update.imageUrl ? resolveMediaUrl(resolveStoredImageUrl(update.imageUrl)) : undefined;

  return (
    <article className={cn('flex flex-col gap-3', className)}>
      {image && <img src={image} alt="" loading="lazy" className="aspect-[2/1] w-full rounded-2xl bg-secondary object-cover" />}
      <div>
        <div className="flex items-center gap-2">
          <time dateTime={update.publishedAt} className="text-xs font-semibold tabular-nums text-muted-foreground">
            {formatDate(update.publishedAt, 'd MMM yyyy')}
          </time>
          {highlight && (
            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wide text-primary-foreground">
              {t('Nowe')}
            </span>
          )}
        </div>
        <h3 className="mt-1 font-display text-[1.75rem] font-bold uppercase leading-[0.95]">{texts.title}</h3>
        {texts.summary && <p className="mt-2 text-[15px] font-medium leading-snug text-foreground/90">{texts.summary}</p>}
      </div>
      {texts.body && <UpdateBody body={texts.body} />}
      <UpdateAction update={update} label={texts.ctaLabel} onNavigate={onNavigate} />
    </article>
  );
}
