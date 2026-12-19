import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BicepsFlexed,
  CalendarCheck,
  Check,
  ChevronRight,
  Flame,
  Info,
  Layers,
  Medal,
  Play,
  Settings2,
  Target,
  Trophy,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useCreateDoc, useUser } from '@/lib/db-hooks';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { useToast } from '@/hooks/use-toast';
import { usePushups } from '@/hooks/usePushups';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { photos } from '@/lib/photos';
import {
  DAYS_PER_LEVEL,
  LEVEL_COUNT,
  PUSHUP_GOAL,
  daysSinceLastWorkout,
  estimateKcal,
  getDayPlan,
  getLevelPlan,
  overallProgress,
} from '@/lib/pushups/plan';
import { resolveRestSeconds, usePushupSettings } from '@/lib/pushups/settings';
import { PushupsSettingsSheet } from '@/components/pushups/PushupsSettingsSheet';
import { PushupsLevelSheet } from '@/components/pushups/PushupsLevelSheet';
import { PushupsCharts } from '@/components/pushups/PushupsCharts';
import { PushupsHistory } from '@/components/pushups/PushupsHistory';
import { dayLabel, formatSets, levelLabel, levelRange, pushupsCount } from '@/components/pushups/pushups-format';
import { formatNumber, t } from '@/i18n';

function StatTile({ icon: Icon, label, value, isLoading }: { icon: LucideIcon; label: string; value: string; isLoading: boolean }) {
  return (
    <div className="rounded-2xl bg-card p-4">
      <Icon className="h-[18px] w-[18px] text-primary" />
      <p className="mt-3 text-xs font-semibold text-muted-foreground">{label}</p>
      {isLoading ? (
        <Skeleton className="mt-1 h-7 w-16" />
      ) : (
        <p className="mt-0.5 truncate font-display text-2xl font-bold tabular-nums">{value}</p>
      )}
    </div>
  );
}

function QuickAction({ to, icon: Icon, label, onClick }: { to?: string; icon: LucideIcon; label: string; onClick?: () => void }) {
  const className = 'flex flex-col items-center gap-1.5 rounded-2xl bg-card px-2 py-3 text-center text-xs font-semibold press-card';
  const content = (
    <>
      <Icon className="h-5 w-5 text-primary" />
      <span className="leading-tight">{label}</span>
    </>
  );
  return to ? (
    <Link to={to} onClick={() => haptic('tap')} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

/** A tip shown over the start button: rest days build the strength, not the training itself. */
function restHint(days: number | null): string | null {
  if (days === 0) return t('Dziś już było. Mięśnie rosną w przerwie — najlepiej wróć jutro.');
  if (days !== null && days >= 5) return t('Minęło {days} dni od ostatniego treningu. Jeśli idzie ciężko, powtórz dzień.', { days });
  return null;
}

export default function PushupsPage() {
  const { user } = useUser();
  const { userProfile } = useUserProfile();
  const { toast } = useToast();
  const { createDoc } = useCreateDoc();
  const { sessions, state, stats, isLoading, refetch } = usePushups();
  const [settings] = usePushupSettings();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [levelsOpen, setLevelsOpen] = useState(false);

  const today = getDayPlan(state.level, state.day);
  const levelDays = getLevelPlan(state.level);
  const rest = resolveRestSeconds(settings.rest, today.restSeconds);
  const hint = restHint(daysSinceLastWorkout(sessions));
  const goalShare = Math.min(1, stats.bestTest / PUSHUP_GOAL);

  const pickLevel = async (level: number) => {
    if (!user) return;
    try {
      await createDoc('pushupSessions', {
        ownerId: user.uid,
        kind: 'start',
        date: new Date().toISOString(),
        level,
        day: 1,
        sets: [],
        total: 0,
        maxSet: 0,
        nextLevel: level,
        nextDay: 1,
        needsTest: false,
      });
      haptic('success');
      toast({ title: t('Plan ustawiony'), description: t('{level} — zaczynasz od dnia 1.', { level: levelLabel(level) }) });
      refetch();
    } catch {
      haptic('warning');
      toast({ title: t('Błąd'), description: t('Nie udało się zmienić poziomu.'), variant: 'destructive' });
    }
  };

  return (
    <div className="page space-y-5">
      {/* Hero: what is next on the plan, and one button to do it. */}
      {isLoading ? (
        <Skeleton className="h-56 w-full rounded-2xl" />
      ) : (
        <section className="tile-gradient-accent relative overflow-hidden rounded-2xl bg-primary p-5 text-primary-foreground ring-1 ring-inset ring-white/10">
          {!state.started ? (
            <>
              <p className="text-[13px] font-semibold opacity-80">{t('Cel: {goal} pompek w jednej serii', { goal: PUSHUP_GOAL })}</p>
              <h2 className="mt-1 font-display text-[2.5rem] font-bold uppercase leading-[0.95]">{t('Ile zrobisz?')}</h2>
              <p className="mt-2 max-w-[22rem] text-sm opacity-90">
                {t('Zacznij od testu: zrób tyle pompek, ile dasz radę. Na tej podstawie dobierzemy poziom planu.')}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button asChild variant="secondary" size="lg" className="bg-white text-primary active:bg-white/85">
                  <Link to="/athlete/pushups/session?mode=test" onClick={() => haptic('impact')}>
                    <Target />
                    {t('Zrób test')}
                  </Link>
                </Button>
                <Button variant="ghost" size="lg" className="text-primary-foreground active:bg-white/10" onClick={() => setLevelsOpen(true)}>
                  {t('Wybierz poziom')}
                </Button>
              </div>
            </>
          ) : state.needsTest ? (
            <>
              <p className="text-[13px] font-semibold opacity-80">{t('{level} ukończony', { level: levelLabel(state.level) })}</p>
              <h2 className="mt-1 font-display text-[2.5rem] font-bold uppercase leading-[0.95]">{t('Czas na test')}</h2>
              <p className="mt-2 max-w-[22rem] text-sm opacity-90">
                {t('Odpocznij dzień i zrób jak najwięcej pompek w jednej serii. Wynik ustawi kolejny poziom.')}
              </p>
              <Button asChild variant="secondary" size="lg" className="mt-4 bg-white text-primary active:bg-white/85">
                <Link to="/athlete/pushups/session?mode=test" onClick={() => haptic('impact')}>
                  <Target />
                  {t('Zrób test')}
                </Link>
              </Button>
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] font-semibold opacity-80">
                    {levelLabel(state.level)} · {dayLabel(state.day, DAYS_PER_LEVEL)}
                  </p>
                  <h2 className="mt-1 font-display text-[2.5rem] font-bold uppercase leading-[0.95]">{t('Dzisiejszy trening')}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setLevelsOpen(true)}
                  className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold active:bg-white/25"
                >
                  {t('Poziomy')}
                </button>
              </div>
              <div className="mt-4 flex gap-2" aria-label={t('Serie')}>
                {today.sets.map((reps, index) => {
                  const last = index === today.sets.length - 1;
                  return (
                    <div key={index} className={cn('flex-1 rounded-xl py-2 text-center', last ? 'bg-white text-primary' : 'bg-white/15')}>
                      <p className="font-display text-2xl font-bold leading-none tabular-nums">
                        {reps}
                        {last && '+'}
                      </p>
                      <p className="mt-1 text-[10px] font-semibold uppercase opacity-80">{last ? t('max') : t('seria {n}', { n: index + 1 })}</p>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 text-xs font-semibold opacity-85">
                {pushupsCount(today.total)} · {t('przerwa {seconds} s', { seconds: rest })} · ≈ {formatNumber(Math.round(estimateKcal(today.total, userProfile?.weight)))} kcal
              </p>
              {hint && <p className="mt-2 rounded-xl bg-black/15 px-3 py-2 text-xs">{hint}</p>}
              <Button asChild variant="secondary" size="lg" className="mt-4 w-full bg-white text-primary active:bg-white/85">
                <Link to="/athlete/pushups/session?mode=training" onClick={() => haptic('impact')}>
                  <Play />
                  {t('Start')}
                </Link>
              </Button>
            </>
          )}

          {state.started && (
            <div className="mt-4">
              <div className="flex items-center justify-between text-[11px] font-semibold opacity-80">
                <span>{t('Droga do {goal}', { goal: PUSHUP_GOAL })}</span>
                <span className="tabular-nums">
                  {t('poziom {level}/{count}', { level: state.level, count: LEVEL_COUNT })}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/20">
                <div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${Math.round(overallProgress(state) * 100)}%` }} />
              </div>
            </div>
          )}
        </section>
      )}

      <section className="grid grid-cols-4 gap-2">
        <QuickAction to="/athlete/pushups/session?mode=test" icon={Target} label={t('Test')} />
        <QuickAction to="/athlete/pushups/session?mode=free" icon={Zap} label={t('Wolny trening')} />
        <QuickAction icon={Layers} label={t('Poziomy')} onClick={() => setLevelsOpen(true)} />
        <QuickAction icon={Settings2} label={t('Ustawienia')} onClick={() => setSettingsOpen(true)} />
      </section>

      {state.started && !isLoading && (
        <section>
          <SectionHeader
            title={levelLabel(state.level)}
            action={<span className="text-xs font-semibold text-muted-foreground">{t('Wynik testu: {range}', { range: levelRange(state.level) })}</span>}
          />
          <ol className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">
            {levelDays.map(day => {
              const done = state.needsTest || day.day < state.day;
              const current = !state.needsTest && day.day === state.day;
              return (
                <li key={day.day} className={cn('flex items-center gap-3 px-4 py-3', current && 'bg-primary/[0.07]')}>
                  <span
                    className={cn(
                      'grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold',
                      done ? 'bg-primary text-primary-foreground' : current ? 'ring-2 ring-primary text-primary' : 'bg-secondary text-muted-foreground'
                    )}
                  >
                    {done ? <Check className="h-4 w-4" /> : day.day}
                  </span>
                  <span className={cn('flex-1 text-sm font-semibold tabular-nums', !done && !current && 'text-muted-foreground')}>
                    {formatSets(day.sets, true)}
                  </span>
                  <span className="text-xs tabular-nums text-muted-foreground">{day.total}</span>
                </li>
              );
            })}
            <li className={cn('flex items-center gap-3 px-4 py-3', state.needsTest && 'bg-primary/[0.07]')}>
              <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-full', state.needsTest ? 'ring-2 ring-primary text-primary' : 'bg-secondary text-muted-foreground')}>
                <Target className="h-4 w-4" />
              </span>
              <span className="flex-1 text-sm font-semibold">{t('Test — nowy poziom')}</span>
            </li>
          </ol>
        </section>
      )}

      {(isLoading || sessions.length > 0) && (
        <section>
          <SectionHeader title={t('Statystyki')} />
          <div className="mb-3 rounded-2xl bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Trophy className="h-[18px] w-[18px] text-primary" />
                <p className="text-sm font-semibold">{t('Cel {goal} pompek', { goal: PUSHUP_GOAL })}</p>
              </div>
              <p className="font-display text-xl font-bold tabular-nums">
                {stats.bestTest}
                <span className="text-sm text-muted-foreground">/{PUSHUP_GOAL}</span>
              </p>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-lime transition-[width] duration-500" style={{ width: `${Math.round(goalShare * 100)}%` }} />
            </div>
            {stats.goalReached && <p className="mt-2 text-xs font-semibold text-volt">{t('Cel osiągnięty! Trzymaj formę na najwyższym poziomie.')}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <StatTile icon={BicepsFlexed} label={t('Wszystkie pompki')} value={formatNumber(stats.total)} isLoading={isLoading} />
            <StatTile icon={Medal} label={t('Najlepsza seria')} value={String(stats.bestSet)} isLoading={isLoading} />
            <StatTile icon={CalendarCheck} label={t('Tygodnie z rzędu')} value={String(stats.weekStreak)} isLoading={isLoading} />
            <StatTile
              icon={Flame}
              label={t('Spalone kalorie')}
              value={`≈ ${formatNumber(Math.round(estimateKcal(stats.total, userProfile?.weight)))} kcal`}
              isLoading={isLoading}
            />
            <StatTile icon={Zap} label={t('Dziś')} value={String(stats.today)} isLoading={isLoading} />
            <StatTile icon={Play} label={t('Treningi z planu')} value={String(stats.trainingDays)} isLoading={isLoading} />
          </div>
        </section>
      )}

      {sessions.length > 0 && (
        <section>
          <SectionHeader title={t('Postęp')} />
          <PushupsCharts sessions={sessions} />
        </section>
      )}

      <section>
        <SectionHeader title={t('Historia')} />
        {isLoading ? (
          <Skeleton className="h-40 w-full rounded-2xl" />
        ) : sessions.length > 0 ? (
          <PushupsHistory sessions={sessions} onChanged={refetch} />
        ) : (
          <EmptyState
            photo={photos.chalkGreen}
            icon={BicepsFlexed}
            title={t('Od zera do stu')}
            description={t('Plan krok po kroku: test, krótkie treningi co drugi dzień i coraz więcej pompek.')}
            action={
              <Button asChild size="sm">
                <Link to="/athlete/pushups/session?mode=test">{t('Zrób test')}</Link>
              </Button>
            }
          />
        )}
      </section>

      <section>
        <SectionHeader title={t('Jak to działa')} />
        <Accordion type="single" collapsible className="overflow-hidden rounded-2xl bg-card px-4">
          <AccordionItem value="plan">
            <AccordionTrigger className="text-sm font-semibold">{t('Plan treningowy')}</AccordionTrigger>
            <AccordionContent className="space-y-2 text-sm text-muted-foreground">
              <p>{t('Test ustawia poziom (od 1 do {count}). Każdy poziom to {days} treningów po 5 serii z przerwą między nimi.', { count: LEVEL_COUNT, days: DAYS_PER_LEVEL })}</p>
              <p>{t('Ostatnia seria to „max": zrób co najmniej tyle, ile podano, a najlepiej więcej.')}</p>
              <p>{t('Trenuj co drugi dzień. Gdy któraś seria nie wyjdzie albo ocenisz trening jako za trudny, dzień się powtórzy. Za łatwo? Przeskoczysz dzień do przodu.')}</p>
              <p>{t('Po ostatnim dniu poziomu przychodzi test — jego wynik ustawia kolejny poziom.')}</p>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="count">
            <AccordionTrigger className="text-sm font-semibold">{t('Liczenie powtórzeń')}</AccordionTrigger>
            <AccordionContent className="space-y-2 text-sm text-muted-foreground">
              <p>{t('Połóż telefon na podłodze pod klatką piersiową. Przy każdej pompce dotknij ekranu nosem albo klatką — aplikacja liczy i podaje wynik na głos.')}</p>
              <p>{t('Na Androidzie możesz włączyć czujnik zbliżeniowy: wystarczy zbliżyć klatkę do telefonu, bez dotykania ekranu.')}</p>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="form" className="border-b-0">
            <AccordionTrigger className="text-sm font-semibold">{t('Poprawna technika')}</AccordionTrigger>
            <AccordionContent className="space-y-2 text-sm text-muted-foreground">
              <p>{t('Dłonie nieco szerzej niż barki, ciało w jednej linii od głowy do pięt — bez opadających bioder.')}</p>
              <p>{t('Schodź, aż klatka znajdzie się kilka centymetrów nad podłogą, łokcie pod kątem ok. 45° do tułowia.')}</p>
              <p>{t('Na poziomie 1 możesz robić pompki z kolan lub o podwyższenie, aż wzmocnisz się na pełne.')}</p>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
        <p className="mt-2 flex items-start gap-1.5 px-1 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {t('Kalorie są szacunkowe. Przy bólu w barkach, łokciach lub nadgarstkach przerwij trening.')}
        </p>
      </section>

      <Link
        to="/athlete/exercises"
        className="flex items-center justify-between rounded-2xl bg-card px-4 py-3.5 text-sm font-semibold press-card"
      >
        {t('Warianty pompek w bazie ćwiczeń')}
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
      </Link>

      <PushupsSettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />
      <PushupsLevelSheet
        open={levelsOpen}
        onOpenChange={setLevelsOpen}
        currentLevel={state.level}
        started={state.started}
        onPick={pickLevel}
      />
    </div>
  );
}
