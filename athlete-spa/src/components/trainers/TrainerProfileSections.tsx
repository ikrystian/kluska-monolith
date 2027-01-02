import { useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { easeOut } from '@/components/motion';
import { ArrowRight, BadgeCheck, Trophy } from '@/components/icons';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { SectionHeader } from '@/components/ui/section';
import { cn } from '@/lib/utils';
import type { TrainerCard } from '@/lib/types';
import { t } from '@/i18n';

/** Fades a block in as it scrolls into view; a no-op for people who prefer reduced motion. */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -40px 0px' }}
      transition={easeOut}
    >
      {children}
    </motion.div>
  );
}

/** Sekcja profilu jak w gazecie: linia, wąski tytuł, treść bez kafla. */
export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Reveal>
      <section>
        <SectionHeader title={title} action={action} />
        {children}
      </section>
    </Reveal>
  );
}

const SCROLLER =
  '-mx-4 flex snap-x scroll-px-4 snap-mandatory gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

/** Lista wierszy rozdzielonych linią; wchodzi falą. */
const RULED_LIST = 'stagger-rise divide-y divide-border border-b border-border';

/** Krótkie, konkretne osiągnięcia: to, co trener chce, żeby zapamiętać. */
export function Achievements({ items }: { items: string[] }) {
  return (
    <Section title={t('Osiągnięcia')}>
      <ul className={RULED_LIST}>
        {items.map(item => (
          <li key={item} className="flex items-start gap-3 py-3">
            <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span className="text-[15px] font-semibold leading-snug">{item}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const CLAMP_AT = 320;

export function AboutSection({ bio, specializations }: { bio?: string; specializations?: string[] }) {
  const [expanded, setExpanded] = useState(false);
  const long = !!bio && bio.length > CLAMP_AT;

  return (
    <Section title={t('O trenerze')}>
      {bio && (
        <div>
          <p className={cn('whitespace-pre-line text-[15px] leading-relaxed text-foreground/90', long && !expanded && 'line-clamp-5')}>
            {bio}
          </p>
          {long && (
            <button
              type="button"
              onClick={() => setExpanded(e => !e)}
              className="press font-label -my-1 mt-1 py-2 text-[11px] font-semibold text-primary"
              aria-expanded={expanded}
            >
              {expanded ? t('Pokaż mniej') : t('Czytaj więcej')}
            </button>
          )}
        </div>
      )}
      {!!specializations?.length && (
        <div className={cn(bio && 'mt-5')}>
          <p className="eyebrow mb-2">{t('Specjalizacje')}</p>
          <ul className="stagger-rise flex flex-wrap gap-2">
            {specializations.map(s => (
              <li key={s} className="rounded-md border border-foreground/20 px-3 py-1.5 text-sm font-semibold">
                {s}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}

/** Cennik: nazwa pakietu, cena po prawej, opis i pytanie o ofertę. */
export function ServicesSection({
  services,
  canInquire,
  onInquire,
}: {
  services: NonNullable<TrainerCard['services']>;
  canInquire: boolean;
  onInquire: (title: string) => void;
}) {
  return (
    <Section title={t('Oferta i pakiety')}>
      <ul className={RULED_LIST}>
        {services.map(s => (
          <li key={s.title} className={cn('py-4', s.highlighted && 'border-l-2 border-l-primary pl-3')}>
            {s.highlighted && (
              <span className="font-label mb-1.5 inline-block rounded-sm bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground">
                {t('Polecany')}
              </span>
            )}
            <div className="flex items-start justify-between gap-4">
              <h3 className="min-w-0 font-display text-[1.25rem] font-extrabold uppercase leading-[1.05]">{s.title}</h3>
              {s.price && <p className="num max-w-[45%] shrink-0 text-right text-[1.625rem] text-primary">{s.price}</p>}
            </div>
            {s.description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.description}</p>}
            {canInquire && (
              <button
                type="button"
                onClick={() => onInquire(s.title)}
                className="press font-label -mb-2 mt-1 inline-flex items-center gap-1 py-2 text-[11px] font-semibold text-foreground active:text-primary"
              >
                {t('Zapytaj o ofertę')} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function CertificationsSection({ items }: { items: NonNullable<TrainerCard['certifications']> }) {
  return (
    <Section title={t('Certyfikaty i uprawnienia')}>
      <ul className={RULED_LIST}>
        {items.map(c => (
          <li key={`${c.name}-${c.year ?? ''}`} className="flex items-center gap-3 py-3">
            <BadgeCheck className="h-4 w-4 shrink-0 text-volt" aria-hidden />
            <span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{c.name}</span>
            {c.year && <span className="num shrink-0 text-[1.125rem] text-muted-foreground">{c.year}</span>}
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Słowa podopiecznych jak cytaty w artykule: kursywa, linia z boku, podpis. */
export type Testimonial = NonNullable<TrainerCard['testimonials']>[number];

/** Quotes from the trainer's card, side by side. */
export function Testimonials({ items }: { items: Testimonial[] }) {
  return (
    <ul className={cn(SCROLLER, 'stagger-rise')}>
      {items.map(item => (
        <li
          key={`${item.author}-${item.text.slice(0, 24)}`}
          className="flex w-[17rem] shrink-0 snap-start flex-col border-l-2 border-primary pl-4"
        >
          <blockquote className="font-deck flex-1 text-[1.125rem] leading-snug">„{item.text}”</blockquote>
          <p className="font-label mt-3 text-[11px] font-semibold text-muted-foreground">{item.author}</p>
        </li>
      ))}
    </ul>
  );
}

export function FaqSection({ items }: { items: NonNullable<TrainerCard['faq']> }) {
  return (
    <Section title={t('Najczęściej zadawane pytania')}>
      <Accordion type="single" collapsible className="divide-y divide-border border-b border-border">
        {items.map((f, i) => (
          <AccordionItem key={f.question} value={`faq-${i}`} className="border-0">
            <AccordionTrigger className="text-left text-[15px] font-semibold">{f.question}</AccordionTrigger>
            <AccordionContent className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {f.answer}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </Section>
  );
}

const STEPS = [
  [t('Wyślij zapytanie'), t('Opisz cel, doświadczenie i dostępność — to zajmie minutę.')],
  [t('Ustalcie szczegóły'), t('Trener odpisze w czacie i zaproponuje formę współpracy.')],
  [t('Trenuj z planem'), t('Dostajesz program, wykonujesz treningi, a trener koryguje plan.')],
];

export function HowItWorks() {
  return (
    <Section title={t('Jak to działa')}>
      <ol className={RULED_LIST}>
        {STEPS.map(([title, text], i) => (
          <li key={title} className="flex items-start gap-4 py-3.5">
            <span className="num w-8 shrink-0 text-[2rem] text-primary">{String(i + 1).padStart(2, '0')}</span>
            <div className="pt-0.5">
              <p className="text-[15px] font-semibold">{title}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}
