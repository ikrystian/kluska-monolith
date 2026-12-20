import { useEffect, useRef, useState, type ComponentType, type SVGProps } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import useSWR from 'swr';
import { Clock, Languages, MapPin, MessageSquare, Star, UserCheck, Users, Wifi } from 'lucide-react';
import { useCollection, useDoc, useUser, jsonFetcher } from '@/lib/db-hooks';
import { resolveMediaUrl } from '@/lib/api-client';
import type { TrainerPublicStats, TrainerRequest, UserProfile } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/section';
import { Facebook, Instagram, Twitter } from '@/components/ui/social-icons';
import { cn } from '@/lib/utils';
import { PHOTO_FOCUS, photos } from '@/lib/photos';
import { TrainerAvatar } from '@/components/trainers/TrainerAvatar';
import { TrainerGallery } from '@/components/trainers/TrainerGallery';
import { TrainerInquirySheet } from '@/components/trainers/TrainerInquirySheet';
import { reviewsKey, TrainerReviews, type ReviewsResponse } from '@/components/trainers/TrainerReviews';
import { ContactActions } from '@/components/trainers/TrainerContact';
import {
  AboutSection,
  Achievements,
  CertificationsSection,
  FaqSection,
  HowItWorks,
  Reveal,
  Section,
  ServicesSection,
  TestimonialsSection,
} from '@/components/trainers/TrainerProfileSections';
import { AVAILABILITY, MODE_LABEL, RESPONSE_LABEL, publishedCard } from '@/components/trainers/trainer-meta';
import { formatDecimal, pluralForm, t } from '@/i18n';

const SHELL = 'page pb-24';

/** Trener bez własnej okładki dostaje salę, żeby nagłówek nie był pustą plamą. */
const FALLBACK_COVER = photos.gymBench;

/** Więcej niż trzy liczby nie mieszczą się w rzędzie na telefonie. */
const MAX_FACTS = 3;

interface Fact {
  value: string;
  label: string;
  /** Ocena: obok liczby gwiazdka. */
  rating?: boolean;
}

/** Liczby pod zdjęciem: ocena, podopieczni, staż. Rozdzielone linią, bez kafli. */
function FactsRow({ facts }: { facts: Fact[] }) {
  if (facts.length === 0) return null;
  return (
    <dl
      className="stagger-rise grid divide-x divide-border border-b border-border"
      style={{ gridTemplateColumns: `repeat(${facts.length}, minmax(0, 1fr))` }}
    >
      {facts.map(f => (
        <div key={f.label} className="flex min-w-0 flex-col py-3.5 pl-3 first:pl-0">
          <dt className="eyebrow order-last mt-1.5 leading-tight">{f.label}</dt>
          <dd className="flex items-center gap-1">
            <span className="num text-[2rem]">{f.value}</span>
            {f.rating && <Star className="h-4 w-4 fill-volt text-volt" aria-hidden />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type SocialIcon = ComponentType<SVGProps<SVGSVGElement>>;

const SOCIALS: { key: 'instagram' | 'facebook' | 'twitter'; label: string; icon: SocialIcon }[] = [
  { key: 'instagram', label: 'Instagram', icon: Instagram },
  { key: 'facebook', label: 'Facebook', icon: Facebook },
  { key: 'twitter', label: 'X / Twitter', icon: Twitter }, // i18n-ignore (brand name)
];

function DetailSkeleton() {
  return (
    <div className={SHELL}>
      <Skeleton className="-mx-4 -mt-2 h-[24rem] w-auto rounded-none" />
      <div className="grid grid-cols-3 gap-3 border-b border-border py-3.5">
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
      <Skeleton className="mt-4 h-12 rounded-md" />
      <Skeleton className="mt-8 h-40 rounded-md" />
    </div>
  );
}

export default function AthleteTrainerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useUser();

  const { data: me } = useDoc<UserProfile>(user ? 'users' : null, user?.uid || null);
  const { data: trainer, isLoading } = useDoc<UserProfile>('users', id ?? null);
  const { data: stats } = useSWR<TrainerPublicStats>(id ? `/api/trainers/${id}/stats` : null, jsonFetcher);
  // Ten sam klucz co w sekcji opinii, więc SWR pobiera je raz.
  const { data: reviews } = useSWR<ReviewsResponse>(id ? reviewsKey(id) : null, jsonFetcher);
  const { data: requests } = useCollection<TrainerRequest>(user && id ? 'trainerRequests' : null, {
    athleteId: user?.uid,
    trainerId: id,
  });

  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [topic, setTopic] = useState<string>();
  const [showStickyCta, setShowStickyCta] = useState(false);
  const ctaRef = useRef<HTMLDivElement>(null);

  // The floating bar only appears once the inline buttons have scrolled away.
  const ready = !!trainer;
  useEffect(() => {
    const el = ctaRef.current;
    if (!ready || !el) return;
    const observer = new IntersectionObserver(([entry]) => setShowStickyCta(!entry.isIntersecting), { threshold: 0 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ready]);

  if (isLoading) return <DetailSkeleton />;

  if (!trainer || trainer.role !== 'trainer') {
    return (
      <div className="page pt-10">
        <EmptyState
          icon={Users}
          title={t('Nie znaleziono trenera')}
          description={t('Ten profil nie istnieje lub nie jest profilem trenera.')}
          action={<Button onClick={() => navigate('/athlete/trainers')}>{t('Wszyscy trenerzy')}</Button>}
        />
      </div>
    );
  }

  const card = publishedCard(trainer);
  const isMine = me?.trainerId === trainer.id;
  const pending = !isMine && !!requests?.some(r => r.status === 'pending');
  const cover = resolveMediaUrl(card?.coverImageUrl) || FALLBACK_COVER;
  const availability = card?.availability ? AVAILABILITY[card.availability] : undefined;
  const mode = MODE_LABEL[card?.cooperationMode ?? 'both'];

  const openInquiry = (offer?: string) => {
    setTopic(offer);
    setInquiryOpen(true);
  };

  const contact = { trainerId: trainer.id, isMine, pending, card, onInquire: () => openInquiry() };

  const facts: Fact[] = [];
  if (reviews && reviews.count > 0 && reviews.average !== null) {
    facts.push({
      value: formatDecimal(reviews.average, 1),
      label: pluralForm(reviews.count, 'opinia', 'opinie', 'opinii'),
      rating: true,
    });
  }
  if (stats && stats.athletesCount > 0) {
    facts.push({ value: String(stats.athletesCount), label: pluralForm(stats.athletesCount, 'podopieczny', 'podopieczni', 'podopiecznych') });
  }
  if (card?.experienceYears) {
    facts.push({ value: String(card.experienceYears), label: pluralForm(card.experienceYears, 'rok stażu', 'lata stażu', 'lat stażu') });
  }
  if (stats && stats.plansCount > 0) {
    facts.push({ value: String(stats.plansCount), label: pluralForm(stats.plansCount, 'plan', 'plany', 'planów') });
  }

  const meta = [
    { icon: Wifi, text: mode },
    { icon: Languages, text: card?.languages?.length ? card.languages.join(', ') : undefined },
    { icon: Clock, text: card?.responseTime ? t('Odpowiada {time}', { time: RESPONSE_LABEL[card.responseTime] }) : undefined },
  ].filter((m): m is { icon: typeof Wifi; text: string } => !!m.text);

  const socials = SOCIALS.filter(s => trainer.socialLinks?.[s.key]);

  return (
    <div className={SHELL}>
      {/* Okładka: zdjęcie trenera, imię wielkimi literami, jedno zdanie o nim. */}
      <header className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
        <img
          src={cover}
          alt=""
          aria-hidden
          className="absolute inset-0 -z-10 h-full w-full object-cover"
          style={{ objectPosition: PHOTO_FOCUS[cover] ?? '50% 35%' }}
        />
        <span aria-hidden className="photo-scrim absolute inset-0 -z-10" />

        {availability && (
          <span className="font-label absolute right-4 top-4 inline-flex items-center gap-2 rounded-md bg-black/45 px-2.5 py-1.5 text-[10px] font-semibold backdrop-blur-md">
            <span className="relative flex h-2 w-2">
              {availability.ping && (
                <span className={cn('absolute inline-flex h-full w-full animate-ping rounded-full opacity-75', availability.dot)} />
              )}
              <span className={cn('relative inline-flex h-2 w-2 rounded-full', availability.dot)} />
            </span>
            {availability.short}
          </span>
        )}

        <div className="flex min-h-[24rem] flex-col justify-end px-5 pb-5 pt-16">
          <div className="flex items-end gap-3">
            <TrainerAvatar trainer={trainer} className="h-16 w-16 rounded-xl text-2xl ring-2 ring-white/80" />
            <div className="min-w-0 flex-1 pb-0.5">
              {isMine && (
                <span className="font-label mb-1.5 inline-flex items-center gap-1 rounded-sm bg-lime px-1.5 py-0.5 text-[10px] font-semibold text-lime-foreground">
                  <UserCheck className="h-3 w-3" /> {t('Twój trener')}
                </span>
              )}
              <p className="eyebrow flex min-w-0 items-center gap-1.5">
                <span className="shrink-0">{t('Trener osobisty')}</span>
                {trainer.location && (
                  <>
                    <span aria-hidden>·</span>
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">{trainer.location}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <h1 className="font-poster mt-3 break-words text-[3.25rem]">{trainer.name}</h1>
          {card?.headline && (
            <p className="font-deck mt-2 max-w-[24rem] text-[1.125rem] leading-snug text-foreground/85">{card.headline}</p>
          )}
        </div>
      </header>

      <FactsRow facts={facts.slice(0, MAX_FACTS)} />

      {(meta.length > 0 || socials.length > 0) && (
        <div className="flex items-center justify-between gap-3 border-b border-border py-3">
          <ul className="flex min-w-0 flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
            {meta.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-1.5">
                <Icon className="h-3.5 w-3.5 shrink-0" /> {text}
              </li>
            ))}
          </ul>
          {socials.length > 0 && (
            <div className="flex shrink-0 gap-1.5">
              {socials.map(({ key, label, icon: Icon }) => (
                <a
                  key={key}
                  href={trainer.socialLinks![key]}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="press grid h-9 w-9 place-items-center rounded-md border border-foreground/25"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      <div ref={ctaRef} className="mt-4">
        <ContactActions {...contact} />
      </div>

      <div className="mt-8 space-y-9">
        {!!card?.achievements?.length && <Achievements items={card.achievements} />}

        {card && (card.bio || !!card.specializations?.length) && (
          <AboutSection bio={card.bio} specializations={card.specializations} />
        )}

        {!!card?.services?.length && (
          <ServicesSection services={card.services} canInquire={!isMine && !pending} onInquire={openInquiry} />
        )}

        {!!card?.certifications?.length && <CertificationsSection items={card.certifications} />}

        {!!card?.gallery?.length && (
          <Section title={t('Z treningów')}>
            <TrainerGallery images={card.gallery} trainerName={trainer.name} />
          </Section>
        )}

        {!!card?.testimonials?.length && <TestimonialsSection items={card.testimonials} />}

        <TrainerReviews trainerId={trainer.id} canReview={isMine} />

        {!!card?.faq?.length && <FaqSection items={card.faq} />}

        {!card && (
          <EmptyState
            icon={MessageSquare}
            title={t('Profil w trakcie uzupełniania')}
            description={t('Ten trener nie dodał jeszcze szczegółów. Napisz do niego, aby dowiedzieć się, jak wygląda współpraca.')}
          />
        )}

        {!isMine && <HowItWorks />}

        {/* Zamknięcie profilu: jeszcze raz jedno pytanie i jeden przycisk. */}
        {!isMine && (
          <Reveal>
            <div className="on-photo relative isolate overflow-hidden rounded-md bg-neutral-900">
              <img
                src={photos.locker}
                alt=""
                aria-hidden
                loading="lazy"
                className="absolute inset-0 -z-10 h-full w-full object-cover"
                style={{ objectPosition: PHOTO_FOCUS[photos.locker] }}
              />
              <span aria-hidden className="photo-scrim absolute inset-0 -z-10" />
              <div className="flex min-h-[18rem] flex-col justify-end p-5">
                <p className="font-poster text-[3rem]">{t('Gotowy na zmianę?')}</p>
                <p className="font-deck mt-2 max-w-[20rem] text-[1.0625rem] leading-snug text-foreground/85">
                  {t('Napisz do trenera — odpowie i dobierze plan do Twoich celów.')}
                </p>
                <Button disabled={pending} onClick={() => openInquiry()} className="mt-4 self-start px-6">
                  {pending ? t('Zapytanie wysłane') : card?.ctaText || t('Wyślij zapytanie')}
                </Button>
              </div>
            </div>
          </Reveal>
        )}
      </div>

      {/* Floating call to action (mobile). Rides down with the tab bar when it
          hides on scroll, stopping at the safe area. The mini-player of a running
          workout stays put in that spot, so then the bar keeps above it. */}
      <div
        className={cn(
          'app-column fixed inset-x-0 bottom-[var(--app-bottom)] z-30 px-3 pb-2 transition-[translate,opacity] duration-300 ease-out',
          'group-has-[#mini-player]/chrome:bottom-[calc(var(--app-bottom)+4rem)]',
          showStickyCta
            ? 'translate-y-0 opacity-100 group-data-[chrome=hidden]/chrome:not-group-has-[#mini-player]/chrome:translate-y-[var(--tabbar-h)]'
            : 'pointer-events-none translate-y-4 opacity-0'
        )}
        inert={!showStickyCta}
      >
        <div className="rounded-md border border-border bg-popover p-1.5 shadow-lg">
          <ContactActions {...contact} compact />
        </div>
      </div>

      <TrainerInquirySheet trainer={trainer} open={inquiryOpen} onOpenChange={setInquiryOpen} topic={topic} />
    </div>
  );
}
