import type { ReactNode } from 'react';
import { getApiBaseUrl } from '@/lib/api-client';
import { t, tx } from '@/i18n';

function FooterLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-block py-1 font-semibold text-foreground underline-offset-4 hover:underline"
    >
      {children}
    </a>
  );
}

/** Legal links and copyright under the auth screens. The documents themselves are served by the Next.js app. */
export function LegalFooter() {
  return (
    <footer className="mt-auto pt-8 text-center text-xs leading-relaxed text-muted-foreground">
      <nav aria-label={t('Informacje prawne')} className="flex flex-wrap justify-center gap-x-5">
        <FooterLink href={`${getApiBaseUrl()}/regulamin`}>{t('Regulamin')}</FooterLink>
        <FooterLink href={`${getApiBaseUrl()}/polityka-prywatnosci`}>{t('Polityka prywatności')}</FooterLink>
      </nav>
      <p className="mt-1">
        {tx('© {year} <link>BPCoders.pl</link>. Wszelkie prawa zastrzeżone.', {
          year: new Date().getFullYear(),
          link: (children) => <FooterLink href="https://bpcoders.pl">{children}</FooterLink>,
        })}
      </p>
    </footer>
  );
}
