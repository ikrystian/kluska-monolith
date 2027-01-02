import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Globe, MapPin, MessageSquare, ShieldCheck, Users, X } from '@/components/icons';
import { RowChevron, Pill } from '@/components/ui/pill';
import { useCollection, useDoc, useUser } from '@/lib/db-hooks';
import type { UserProfile } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { haptic } from '@/lib/haptics';
import { useFeaturedTrainer } from '@/hooks/useFeaturedTrainer';
import { TrainerAvatar } from '@/components/trainers/TrainerAvatar';
import { resolveMediaUrl } from '@/lib/api-client';
import { AVAILABILITY, MODE_LABEL, publishedCard } from '@/components/trainers/trainer-meta';
import { SearchField } from '@/components/ui/search-field';
import { Chip, ChipRow } from '@/components/ui/filter-chips';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import { localeTag, plural, t } from '@/i18n';
import { failedReads, ScreenLoadError, NoResults } from '@/components/ui/states';
import { FeaturedTrainerCard } from '@/components/trainers/FeaturedTrainerCard';
import { Badge } from '@/components/ui/badge';

const LEAD_TRAINER_ID = '6a5cf516f9fe894c859bb9af';

function TrainerCard({ trainer }: { trainer: UserProfile }) {
  const card = publishedCard(trainer);
  const cover = resolveMediaUrl(card?.coverImageUrl);
  const availability = card?.availability ? AVAILABILITY[card.availability] : undefined;
  const tags = card?.specializations?.slice(0, 3) ?? [];
  const mode = card?.cooperationMode ? MODE_LABEL[card.cooperationMode] : null;
  const isLead = trainer.id === LEAD_TRAINER_ID;

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl bg-card">
      {/* Cover Banner */}
      <div className="relative aspect-16/9 w-full overflow-hidden bg-secondary">
        {cover ? (
          <img
            src={cover}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-primary/25 via-secondary to-muted" />
        )}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />

        {/* Top Badges */}
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          {isLead ? (
            <Badge>{t('Polecany')}</Badge>
          ) : card?.experienceYears ? (
            <Pill className="on-photo bg-black/60 text-white">
              <Award className="h-3 w-3 text-white/80" />
              {t('{years} dośw.', { years: plural(card.experienceYears, 'rok', 'lata', 'lat') })}
            </Pill>
          ) : (
            <span />
          )}

          {availability && (
            <Pill className="on-photo bg-black/60 text-white">
              <span className="relative flex h-2 w-2">
                <span className={cn('relative inline-flex h-2 w-2 rounded-full', availability.dot)} />
              </span>
              {availability.short}
            </Pill>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col p-4 pt-0">
        {/* Avatar + Quick chat header */}
        <div className="relative -mt-9 flex items-end justify-between">
          <div className="relative">
            <TrainerAvatar trainer={trainer} className="h-20 w-20 text-2xl ring-4 ring-card" />
          </div>
        </div>

        {/* Name & Headline */}
        <div className="mt-2.5">
          <div className="flex items-center gap-1.5">
            <Link
              to={`/athlete/trainers/${trainer.id}`}
              onClick={() => haptic('tap')}
              className="flex min-w-0 items-center gap-1 font-display text-2xl font-extrabold uppercase leading-none"
            >
              <span className="line-clamp-1">{trainer.name}</span>
              <ShieldCheck className="h-4 w-4 shrink-0 text-volt" />
              <RowChevron />
            </Link>
          </div>
          {card?.headline && (
            <p className="mt-0.5 line-clamp-1 text-xs font-medium text-muted-foreground">
              {card.headline}
            </p>
          )}
        </div>

        {/* Location & Mode */}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {trainer.location && (
            <span className="inline-flex items-center gap-1 font-medium">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="line-clamp-1">{trainer.location}</span>
            </span>
          )}
          {mode && (
            <span className="inline-flex items-center gap-1">
              <Globe className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span>{mode}</span>
            </span>
          )}
        </div>

        {/* Specialization Tags */}
        {tags.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {tags.map(t => (
              <Pill key={t}>{t}</Pill>
            ))}
          </div>
        )}

        {/* Bio snippet */}
        {card?.bio && (
          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {card.bio}
          </p>
        )}

        {/* Card Actions */}
        <div className="mt-4 flex items-center gap-2">
          <Button asChild variant="outline" size="sm" className="flex-1">
            <Link to={`/athlete/trainers/${trainer.id}`} onClick={() => haptic('tap')}>
              {t('Profil')}
            </Link>
          </Button>
          <Button asChild size="sm" className="flex-1">
            <Link to={`/athlete/chat?userId=${trainer.id}`} onClick={() => haptic('tap')}>
              <MessageSquare />
              {t('Napisz')}
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}

export default function AthleteTrainersPage() {
  const { user } = useUser();
  const showFeaturedTrainer = useFeaturedTrainer();
  const [query, setQuery] = useState('');
  const [city, setCity] = useState<string | null>(null);
  const [modeFilter, setModeFilter] = useState<'all' | 'online' | 'gym'>('all');
  const [onlyOpen, setOnlyOpen] = useState(false);

  const { data: me } = useDoc<UserProfile>(user ? 'users' : null, user?.uid || null);
  const { data: trainers, isLoading, error, refetch } = useCollection<UserProfile>('users', { role: 'trainer' });

  const myTrainer = trainers?.find(t => t.id === me?.trainerId);
  const leadTrainer = trainers?.find(t => t.id === LEAD_TRAINER_ID && t.id !== myTrainer?.id);

  const cities = useMemo(
    () =>
      [...new Set((trainers ?? []).map(t => t.location?.trim()).filter((l): l is string => !!l))].sort((a, b) =>
        a.localeCompare(b, localeTag())
      ),
    [trainers]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (trainers ?? [])
      .filter(t => t.id !== myTrainer?.id)
      .filter(t => !city || t.location?.trim() === city)
      .filter(t => {
        if (!onlyOpen) return true;
        const card = publishedCard(t);
        return card?.availability === 'open' || card?.availability === 'limited';
      })
      .filter(t => {
        if (modeFilter === 'all') return true;
        const card = publishedCard(t);
        const m = card?.cooperationMode ?? 'both';
        if (modeFilter === 'online') return m === 'online' || m === 'both';
        if (modeFilter === 'gym') return m === 'gym' || m === 'both';
        return true;
      })
      .filter(
        t =>
          !q ||
          t.name.toLowerCase().includes(q) ||
          t.location?.toLowerCase().includes(q) ||
          t.trainerCard?.headline?.toLowerCase().includes(q) ||
          t.trainerCard?.bio?.toLowerCase().includes(q) ||
          t.trainerCard?.specializations?.some(s => s.toLowerCase().includes(q))
      )
      .sort((a, b) => {
        // Lead trainer comes first among published trainers
        if (a.id === LEAD_TRAINER_ID) return -1;
        if (b.id === LEAD_TRAINER_ID) return 1;
        return Number(!!publishedCard(b)) - Number(!!publishedCard(a)) || a.name.localeCompare(b.name, localeTag());
      });
  }, [trainers, query, city, onlyOpen, modeFilter, myTrainer?.id]);

  const hasActiveFilters = !!query || !!city || onlyOpen || modeFilter !== 'all';

  const resetFilters = () => {
    setQuery('');
    setCity(null);
    setOnlyOpen(false);
    setModeFilter('all');
    haptic('tap');
  };

  const retry = failedReads({ data: trainers, error, refetch });
  if (retry) return <ScreenLoadError onRetry={retry} />;

  return (
    <div className="page space-y-6">
      {/* Page Header */}
      <p className="font-deck text-[1.0625rem] leading-snug text-muted-foreground">
        {t('Certyfikowani trenerzy personalni, którzy dopasują plan, dietę i technikę do Twoich celów.')}
      </p>

      {/* Twój trener Spotlight */}
      {myTrainer && (
        <section data-tour="trainers-mine" aria-label={t('Twój trener')}>
          <FeaturedTrainerCard trainer={myTrainer} label={t('Twój trener prowadzący')} />
        </section>
      )}

      {/* Featured Lead Coach Spotlight (switched on by an admin, for users without an assigned coach) */}
      {showFeaturedTrainer && !myTrainer && leadTrainer && !hasActiveFilters && (
        <section data-tour="trainers-featured" aria-label={t('Wyróżniony trener')}>
          <FeaturedTrainerCard trainer={leadTrainer} label={t('Polecany trener główny')} />
        </section>
      )}

      {/* Search & Filter Controls */}
      <section data-tour="trainers-filters" className="space-y-3" aria-label={t('Wyszukiwanie i filtry')}>
        <SearchField value={query} onChange={setQuery} placeholder={t('Szukaj trenera, miasta, specjalizacji…')} />

        {/* Quick Filter Chips */}
        <ChipRow label={t('Filtry')}>
          <Chip
            icon={Globe}
            active={modeFilter === 'online'}
            onClick={() => {
              setModeFilter(modeFilter === 'online' ? 'all' : 'online');
              haptic('tap');
            }}
          >
            {t('Online')}
          </Chip>
          <Chip
            icon={MapPin}
            active={modeFilter === 'gym'}
            onClick={() => {
              setModeFilter(modeFilter === 'gym' ? 'all' : 'gym');
              haptic('tap');
            }}
          >
            {t('Stacjonarnie')}
          </Chip>
          <Chip
            dot="hsl(var(--volt))"
            active={onlyOpen}
            onClick={() => {
              setOnlyOpen(!onlyOpen);
              haptic('tap');
            }}
          >
            {t('Wolne miejsca')}
          </Chip>
          {hasActiveFilters && (
            <Chip icon={X} onClick={resetFilters}>
              {t('Wyczyść filtry')}
            </Chip>
          )}
        </ChipRow>

        {/* City Filter Pills */}
        {cities.length > 0 && (
          <ChipRow label={t('Miasto')}>
            <Chip
              active={city === null}
              onClick={() => {
                setCity(null);
                haptic('tap');
              }}
            >
              {t('Wszystkie miasta')}
            </Chip>
            {cities.map(c => (
              <Chip
                key={c}
                active={city === c}
                onClick={() => {
                  setCity(city === c ? null : c);
                  haptic('tap');
                }}
              >
                {c}
              </Chip>
            ))}
          </ChipRow>
        )}
      </section>

      {/* Trainers Listing */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-2xl bg-card p-4 space-y-3">
              <Skeleton className="h-24 w-full rounded-2xl" />
              <div className="flex items-center gap-3">
                <Skeleton className="h-16 w-16 rounded-full" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-5 w-1/2" />
                  <Skeleton className="h-3.5 w-3/4" />
                </div>
              </div>
              <Skeleton className="h-9 w-full rounded-xl" />
            </div>
          ))}
        </div>
      ) : visible.length > 0 ? (
        <section data-tour="trainers-list" aria-label={t('Lista trenerów')}>
          <SectionHeader title={myTrainer ? t('Pozostali trenerzy') : t('Trenerzy')} count={visible.length} />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4">
            {visible.map(t => (
              <TrainerCard key={t.id} trainer={t} />
            ))}
          </div>
        </section>
      ) : hasActiveFilters ? (
        <NoResults onClear={resetFilters} />
      ) : (
        <EmptyState
          icon={Users}
          title={t('Brak dostępnych trenerów')}
          description={t('W systemie nie ma obecnie zarejestrowanych profili trenerskich.')}
        />
      )}
    </div>
  );
}