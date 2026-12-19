import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, ChevronRight, Info, Layers, Medal, Settings2, Target, Trophy, Zap, type LucideIcon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useCreateDoc, useUser } from '@/lib/db-hooks';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { useToast } from '@/hooks/use-toast';
import { usePushups } from '@/hooks/usePushups';
import { haptic } from '@/lib/haptics';
import { DAYS_PER_LEVEL, LEVEL_COUNT, daysSinceLastWorkout, estimateKcal, getDayPlan } from '@/lib/pushups/plan';
import { resolveRestSeconds, usePushupSettings } from '@/lib/pushups/settings';
import { PushupsHero } from '@/components/pushups/PushupsHero';
import { PushupsPlan } from '@/components/pushups/PushupsPlan';
import { PushupsSettingsSheet } from '@/components/pushups/PushupsSettingsSheet';
import { PushupsLevelSheet } from '@/components/pushups/PushupsLevelSheet';
import { PushupsCharts } from '@/components/pushups/PushupsCharts';
import { PushupsHistory } from '@/components/pushups/PushupsHistory';
import { PushupsHeading } from '@/components/pushups/pushups-ui';
import { levelLabel } from '@/components/pushups/pushups-format';
import { formatNumber, t } from '@/i18n';

const SESSION = '/athlete/pushups/session';

/** Value under a small label, divided from its neighbours by a hairline (as on Cele i nagrody). */
function Counter({ icon: Icon, label, value, accent }: { icon: LucideIcon; label: string; value: string; accent?: boolean }) {
  return (
    <div className="min-w-0 px-3 py-3 first:pl-0 last:pr-0">
      <p className="eyebrow flex items-center gap-1.5 truncate">
        <Icon className="h-3 w-3 shrink-0 text-primary" />
        <span className="truncate">{label}</span>
      </p>
      <p className={accent ? 'num mt-1 truncate text-[1.75rem] text-volt' : 'num mt-1 truncate text-[1.75rem]'}>{value}</p>
    </div>
  );
}

function Lifetime({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <div className="min-w-0">
      <p className="num text-[1.5rem]">
        {value}
        {unit && <span className="ml-1 font-body text-xs font-semibold text-muted-foreground">{unit}</span>}
      </p>
      <p className="mt-1 truncate text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

/** One row of the shortcuts under the counters: icon, label, chevron. */
function ShortcutRow({ to, onClick, icon: Icon, label, detail }: { to?: string; onClick?: () => void; icon: LucideIcon; label: string; detail: string }) {
  const body = (
    <>
      <Icon className="h-5 w-5 shrink-0 text-primary" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-snug">{label}</span>
        <span className="block truncate text-xs text-muted-foreground">{detail}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </>
  );
  const className = 'row-tap flex w-full items-center gap-3 py-3 text-left';
  return to ? (
    <Link to={to} onClick={() => haptic('tap')} className={className}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {body}
    </button>
  );
}

/** A word over the start button: rest days build the strength, not the training itself. */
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
  const rest = resolveRestSeconds(settings.rest, today.restSeconds);
  const weight = userProfile?.weight;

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
    <div className="page space-y-7">
      <section>
        <PushupsHero
          state={state}
          today={today}
          rest={rest}
          bestTest={stats.bestTest}
          kcal={estimateKcal(today.total, weight)}
          hint={restHint(daysSinceLastWorkout(sessions))}
          isLoading={isLoading}
          onPickLevel={() => setLevelsOpen(true)}
        />

        {isLoading ? (
          <Skeleton className="mt-3 h-24 w-full" />
        ) : (
          sessions.length > 0 && (
            <>
              <div className="grid grid-cols-3 divide-x divide-border border-b border-border">
                <Counter icon={Trophy} label={t('Rekord testu')} value={String(stats.bestTest)} accent={stats.goalReached} />
                <Counter icon={Medal} label={t('Najlepsza seria')} value={String(stats.bestSet)} />
                <Counter icon={CalendarCheck} label={t('Tygodnie z rzędu')} value={String(stats.weekStreak)} />
              </div>
              <div className="pt-3.5">
                <p className="eyebrow">{t('Twój dorobek')}</p>
                <div className="mt-2 grid grid-cols-3 gap-3">
                  <Lifetime value={formatNumber(stats.total)} label={t('Wszystkie pompki')} />
                  <Lifetime value={String(stats.trainingDays)} label={t('Treningi z planu')} />
                  <Lifetime value={`≈ ${formatNumber(Math.round(estimateKcal(stats.total, weight)))}`} unit="kcal" label={t('Spalone kalorie')} />
                </div>
              </div>
            </>
          )
        )}

        <div className="mt-3 divide-y divide-border border-y border-border">
          <ShortcutRow to={`${SESSION}?mode=test`} icon={Target} label={t('Test maksymalny')} detail={t('Sprawdź formę i ustaw poziom od nowa')} />
          <ShortcutRow to={`${SESSION}?mode=free`} icon={Zap} label={t('Wolny trening')} detail={t('Dowolne serie, bez wpływu na plan')} />
          <ShortcutRow
            icon={Settings2}
            label={t('Ustawienia')}
            detail={t('Liczenie, przerwy, dźwięk i przypomnienia')}
            onClick={() => setSettingsOpen(true)}
          />
        </div>
      </section>

      {state.started && !isLoading && <PushupsPlan state={state} onShowLevels={() => setLevelsOpen(true)} />}

      {!state.started && !isLoading && (
        <section>
          <PushupsHeading kicker={t('{count} poziomów po {days} dni', { count: LEVEL_COUNT, days: DAYS_PER_LEVEL })} title={t('Plan treningowy')} />
          <ShortcutRow icon={Layers} label={t('Zobacz wszystkie poziomy')} detail={t('Od pierwszej pompki do setki w jednej serii')} onClick={() => setLevelsOpen(true)} />
        </section>
      )}

      {sessions.length > 0 && <PushupsCharts sessions={sessions} />}

      {/* Before the first entry the hero already offers the test, so the log simply waits. */}
      {!isLoading && sessions.length > 0 && <PushupsHistory sessions={sessions} onChanged={refetch} />}

      <section>
        <PushupsHeading kicker={t('Poradnik')} title={t('Jak to działa')} />
        <Accordion type="single" collapsible className="border-y border-border">
          <AccordionItem value="plan">
            <AccordionTrigger className="text-[15px] font-semibold">{t('Plan treningowy')}</AccordionTrigger>
            <AccordionContent className="space-y-2 text-sm text-muted-foreground">
              <p>{t('Test ustawia poziom (od 1 do {count}). Każdy poziom to {days} treningów po 5 serii z przerwą między nimi.', { count: LEVEL_COUNT, days: DAYS_PER_LEVEL })}</p>
              <p>{t('Ostatnia seria to „max": zrób co najmniej tyle, ile podano, a najlepiej więcej.')}</p>
              <p>{t('Trenuj co drugi dzień. Gdy któraś seria nie wyjdzie albo ocenisz trening jako za trudny, dzień się powtórzy. Za łatwo? Przeskoczysz dzień do przodu.')}</p>
              <p>{t('Po ostatnim dniu poziomu przychodzi test — jego wynik ustawia kolejny poziom.')}</p>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="count">
            <AccordionTrigger className="text-[15px] font-semibold">{t('Liczenie powtórzeń')}</AccordionTrigger>
            <AccordionContent className="space-y-2 text-sm text-muted-foreground">
              <p>{t('Połóż telefon na podłodze pod klatką piersiową. Przy każdej pompce dotknij ekranu nosem albo klatką — aplikacja liczy i podaje wynik na głos.')}</p>
              <p>{t('Na Androidzie możesz włączyć czujnik zbliżeniowy: wystarczy zbliżyć klatkę do telefonu, bez dotykania ekranu.')}</p>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="form" className="border-b-0">
            <AccordionTrigger className="text-[15px] font-semibold">{t('Poprawna technika')}</AccordionTrigger>
            <AccordionContent className="space-y-2 text-sm text-muted-foreground">
              <p>{t('Dłonie nieco szerzej niż barki, ciało w jednej linii od głowy do pięt — bez opadających bioder.')}</p>
              <p>{t('Schodź, aż klatka znajdzie się kilka centymetrów nad podłogą, łokcie pod kątem ok. 45° do tułowia.')}</p>
              <p>{t('Na poziomie 1 możesz robić pompki z kolan lub o podwyższenie, aż wzmocnisz się na pełne.')}</p>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
        <Link to="/athlete/exercises" className="row-tap flex items-center justify-between border-b border-border py-3 text-sm font-semibold">
          {t('Warianty pompek w bazie ćwiczeń')}
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Link>
        <p className="mt-3 flex items-start gap-1.5 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {t('Kalorie są szacunkowe. Przy bólu w barkach, łokciach lub nadgarstkach przerwij trening.')}
        </p>
      </section>

      <PushupsSettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />
      <PushupsLevelSheet open={levelsOpen} onOpenChange={setLevelsOpen} currentLevel={state.level} started={state.started} onPick={pickLevel} />
    </div>
  );
}
