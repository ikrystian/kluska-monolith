import { Link } from 'react-router-dom';
import { Play, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { haptic } from '@/lib/haptics';
import { photos, PHOTO_FOCUS } from '@/lib/photos';
import { DAYS_PER_LEVEL, PUSHUP_GOAL, estimateMinutes, type PushupDayPlan, type PushupPlanState } from '@/lib/pushups/plan';
import { levelLabel, pushupsCount } from './pushups-format';
import { SetStrip } from './pushups-ui';
import { formatNumber, pluralForm, t } from '@/i18n';

interface PushupsHeroProps {
  state: PushupPlanState;
  today: PushupDayPlan;
  rest: number;
  bestTest: number;
  kcal: number;
  /** A word about rest days, when it applies. */
  hint: string | null;
  isLoading: boolean;
  onPickLevel: () => void;
}

const SESSION = '/athlete/pushups/session';

/**
 * Opens the screen: the next thing on the plan, set in the poster type over a
 * photo of hands flat on the floor, with the one button that starts it.
 */
export function PushupsHero({ state, today, rest, bestTest, kcal, hint, isLoading, onPickLevel }: PushupsHeroProps) {
  if (isLoading) return <Skeleton className="-mx-4 -mt-2 h-[24rem] rounded-none" />;

  const goal = Math.min(100, (bestTest / PUSHUP_GOAL) * 100);
  const minutes = estimateMinutes(today.sets, rest);

  return (
    <section className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
      <img
        src={photos.startDark}
        alt=""
        aria-hidden
        className="absolute inset-0 -z-10 h-full w-full object-cover"
        style={{ objectPosition: PHOTO_FOCUS[photos.startDark] }}
      />
      <span aria-hidden className="photo-scrim absolute inset-0 -z-10" />

      <div className="flex min-h-[24rem] flex-col justify-end px-5 pb-5 pt-16">
        {!state.started ? (
          <>
            <p className="eyebrow">{t('Cel: {goal} pompek w jednej serii', { goal: PUSHUP_GOAL })}</p>
            <h1 className="font-poster mt-2 text-[3.75rem]">{t('Od zera do stu')}</h1>
            <p className="font-deck mt-2 max-w-[22rem] text-[1.0625rem] leading-snug text-foreground/85">
              {t('Zacznij od testu: zrób tyle pompek, ile dasz radę. Na tej podstawie dobierzemy poziom planu.')}
            </p>
            <div className="mt-5 flex items-center gap-2">
              <Button asChild size="lg">
                <Link to={`${SESSION}?mode=test`} onClick={() => haptic('impact')}>
                  <Target /> {t('Zrób test')}
                </Link>
              </Button>
              <Button variant="ghost" size="lg" onClick={onPickLevel}>
                {t('Wybierz poziom')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="eyebrow">
              {state.needsTest ? t('{level} ukończony', { level: levelLabel(state.level) }) : `${levelLabel(state.level)} · ${t('Dzień {day} z {days}', { day: state.day, days: DAYS_PER_LEVEL })}`}
            </p>

            <div className="mt-2 flex items-end justify-between gap-3">
              {state.needsTest ? (
                <h1 className="font-poster text-[4rem]">{t('Czas na test')}</h1>
              ) : (
                <p className="font-poster text-[5.5rem] tabular-nums">
                  {today.total}
                  <span className="ml-2 font-body text-xl font-semibold normal-case text-foreground/70">
                    {pluralForm(today.total, 'pompka', 'pompki', 'pompek')}
                  </span>
                </p>
              )}
              <p className="shrink-0 pb-2 text-right text-[12px] text-foreground/80">
                <span className="num block text-[1.25rem] text-foreground">
                  {bestTest}
                  <span className="text-foreground/60">/{PUSHUP_GOAL}</span>
                </span>
                {t('rekord testu')}
              </p>
            </div>

            <div
              className="mt-3 h-1 bg-white/20"
              role="progressbar"
              aria-label={t('Droga do {goal}', { goal: PUSHUP_GOAL })}
              aria-valuenow={Math.round(goal)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="h-full bg-lime transition-[width] duration-300" style={{ width: `${goal}%` }} />
            </div>

            {state.needsTest ? (
              <p className="font-deck mt-4 max-w-[22rem] text-[1.0625rem] leading-snug text-foreground/85">
                {t('Odpocznij dzień i zrób jak najwięcej pompek w jednej serii. Wynik ustawi kolejny poziom.')}
              </p>
            ) : (
              <SetStrip sets={today.sets} className="mt-4" />
            )}

            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="font-deck min-w-0 text-[1rem] leading-snug text-foreground/80">
                {state.needsTest
                  ? t('Wynik testu ustawi kolejny poziom.')
                  : (hint ??
                    t('ok. {minutes} min · przerwa {seconds} s · ≈ {kcal} kcal', {
                      minutes,
                      seconds: rest,
                      kcal: formatNumber(Math.round(kcal)),
                    }))}
              </p>
              <Button asChild className="shrink-0" size="lg">
                <Link to={`${SESSION}?mode=${state.needsTest ? 'test' : 'training'}`} onClick={() => haptic('impact')} aria-label={state.needsTest ? t('Zrób test') : `${t('Start')} · ${pushupsCount(today.total)}`}>
                  {state.needsTest ? <Target /> : <Play />}
                  {state.needsTest ? t('Zrób test') : t('Start')}
                </Link>
              </Button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
