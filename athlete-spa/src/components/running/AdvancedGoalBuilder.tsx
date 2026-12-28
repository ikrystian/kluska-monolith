import { useState, type ComponentProps, type ReactNode } from 'react';
import { AudioLines, ChartNoAxesColumnIncreasing, MoveRight, Timer, TrendingUp, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Chip, ChipRow } from '@/components/ui/filter-chips';
import { Stepper } from '@/components/ui/stepper';
import { cn } from '@/lib/utils';
import {
  DEFAULT_PACE_S,
  DISTANCE_PRESETS_KM,
  DURATION_PRESETS_MIN,
  GOAL_KIND_META,
  PACE_MAX_S,
  PACE_MIN_S,
  PACE_STEP_S,
  STEP_PRESETS_S,
  describeGoal,
  formatDurationS,
  formatGoalKm,
  formatPaceS,
  progressiveFinalPace,
  targetPaceOf,
  type AdvancedGoal,
  type AdvancedGoalKind,
  type AdvancedGoalTarget,
} from '@/lib/advanced-goal';
import { t } from '@/i18n';

const KIND_ICONS: Record<AdvancedGoalKind, LucideIcon> = {
  distance_time: Timer,
  steady_pace: MoveRight,
  negative_split: TrendingUp,
  progressive: ChartNoAxesColumnIncreasing,
};

const KINDS: AdvancedGoalKind[] = ['distance_time', 'steady_pace', 'negative_split', 'progressive'];

const DISTANCE_MIN_KM = 1;
const DISTANCE_MAX_KM = 100;
const DISTANCE_STEP_KM = 0.5;
/** Goal time moves in half-minute taps; finer control comes from the pace stepper. */
const TIME_STEP_S = 30;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const roundTo = (value: number, step: number) => Math.round(value / step) * step;

const SectionLabel = ({ children }: { children: ReactNode }) => (
  <p className="eyebrow">{children}</p>
);

function OptionChips<T extends number | string>({
  options,
  value,
  onChange,
  format,
  label,
}: {
  options: T[];
  value: T | null;
  onChange: (value: T) => void;
  format: (value: T) => string;
  label: string;
}) {
  return (
    <ChipRow wrap label={label}>
      {options.map((option) => (
        <Chip key={String(option)} active={value === option} onClick={() => onChange(option)}>
          {format(option)}
        </Chip>
      ))}
    </ChipRow>
  );
}

/** One value of the goal: its name on the left, − value + on the right. */
function StepperRow({ label, ...stepper }: ComponentProps<typeof Stepper>) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-secondary py-2 pl-4 pr-2">
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      <Stepper label={label} className="w-44 shrink-0" {...stepper} />
    </div>
  );
}

/** Distance chips plus a ±0.5 km stepper for anything in between. */
function DistancePicker({ value, onChange }: { value: number; onChange: (km: number) => void }) {
  return (
    <div className="space-y-2">
      <SectionLabel>{t('Dystans')}</SectionLabel>
      <OptionChips label={t('Dystans')} options={DISTANCE_PRESETS_KM} value={value} onChange={onChange} format={(km) => `${formatGoalKm(km)} km`} />
      <StepperRow
        label={t('Dystans (km)')}
        value={value}
        onChange={onChange}
        min={DISTANCE_MIN_KM}
        max={DISTANCE_MAX_KM}
        step={DISTANCE_STEP_KM}
        format={formatGoalKm}
      />
    </div>
  );
}

function PaceStepper({ label, value, onChange }: { label: string; value: number; onChange: (paceS: number) => void }) {
  return (
    <StepperRow label={label} value={value} onChange={onChange} min={PACE_MIN_S} max={PACE_MAX_S} step={PACE_STEP_S} format={formatPaceS} />
  );
}

/**
 * Goal time and pace for a fixed distance, linked: change either and the
 * other follows, so "10 km in 50 min" and "10 km at 5:00/km" are both one tap
 * sequence away.
 */
function TimeAndPace({
  distanceKm,
  timeS,
  onTimeChange,
}: {
  distanceKm: number;
  timeS: number;
  onTimeChange: (timeS: number) => void;
}) {
  const minTime = Math.ceil(PACE_MIN_S * distanceKm);
  const maxTime = Math.floor(PACE_MAX_S * distanceKm);
  const pace = timeS / distanceKm;
  return (
    <div className="space-y-2">
      <StepperRow
        label={t('Czas')}
        value={timeS}
        onChange={onTimeChange}
        min={minTime}
        max={maxTime}
        step={TIME_STEP_S}
        format={formatDurationS}
      />
      <PaceStepper
        label={t('Tempo (/km)')}
        value={pace}
        onChange={(nextPace) => onTimeChange(Math.round(nextPace * distanceKm))}
      />
    </div>
  );
}

interface AdvancedGoalBuilderProps {
  onStart: (goal: AdvancedGoal) => void;
}

/**
 * Composes an advanced goal from preset options: pick one of four templates,
 * then its distance / time / pace with chips and steppers — no free typing,
 * so every combination is one the coach backend accepts.
 */
export function AdvancedGoalBuilder({ onStart }: AdvancedGoalBuilderProps) {
  const [kind, setKind] = useState<AdvancedGoalKind>('distance_time');
  const [distanceKm, setDistanceKm] = useState(5);
  const [timeS, setTimeS] = useState(5 * DEFAULT_PACE_S);
  const [durationMin, setDurationMin] = useState(40);
  const [steadyPaceS, setSteadyPaceS] = useState<number | null>(null);
  const [negativeTimed, setNegativeTimed] = useState(false);
  const [startPaceS, setStartPaceS] = useState(360);
  const [stepS, setStepS] = useState(10);
  const [voiceCoach, setVoiceCoach] = useState(true);

  /** A new distance keeps the pace the athlete already chose. */
  const changeDistance = (km: number) => {
    const pace = timeS / distanceKm;
    setDistanceKm(km);
    setTimeS(clamp(roundTo(pace * km, 5), Math.ceil(PACE_MIN_S * km), Math.floor(PACE_MAX_S * km)));
  };

  const target: AdvancedGoalTarget = (() => {
    switch (kind) {
      case 'distance_time':
        return { kind, distanceKm, targetTimeS: timeS };
      case 'steady_pace':
        return { kind, durationMin, targetPaceSPerKm: steadyPaceS };
      case 'negative_split':
        return { kind, distanceKm, targetTimeS: negativeTimed ? timeS : null };
      case 'progressive':
        return { kind, distanceKm, startPaceSPerKm: startPaceS, stepSPerKm: stepS };
    }
  })();

  const summaryDetail = (() => {
    switch (target.kind) {
      case 'distance_time':
        return t('Średnie tempo {pace}/km przez cały dystans.', { pace: formatPaceS(targetPaceOf(target) ?? 0) });
      case 'steady_pace':
        return target.targetPaceSPerKm
          ? t('Każdy kilometr jak najbliżej {pace}/km.', { pace: formatPaceS(target.targetPaceSPerKm) })
          : t('Trener pilnuje, żeby kolejne kilometry nie odjeżdżały od Twojej średniej.');
      case 'negative_split': {
        if (!target.targetTimeS) return t('Druga połowa dystansu szybciej niż pierwsza.');
        const pace = target.targetTimeS / target.distanceKm;
        return t('Pierwsza połowa ok. {first}/km, druga ok. {second}/km.', {
          first: formatPaceS(pace * 1.015),
          second: formatPaceS(pace * 0.985),
        });
      }
      case 'progressive':
        return t('Start {start}/km, ostatni km {end}/km.', {
          start: formatPaceS(target.startPaceSPerKm),
          end: formatPaceS(progressiveFinalPace(target)),
        });
    }
  })();

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2.5">
        {KINDS.map((option) => {
          const Icon = KIND_ICONS[option];
          const selected = option === kind;
          return (
            <button
              key={option}
              type="button"
              onClick={() => setKind(option)}
              aria-pressed={selected}
              className={cn(
                'flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition-colors press-card',
                selected ? 'border-primary bg-primary/5' : 'border-border/60 hover:border-primary/30'
              )}
            >
              <Icon className={cn('h-5 w-5', selected ? 'text-primary' : 'text-muted-foreground')} />
              <span>
                <span className="block text-sm font-semibold leading-tight">{GOAL_KIND_META[option].title}</span>
                <span className="block text-xs text-muted-foreground">{GOAL_KIND_META[option].example}</span>
              </span>
            </button>
          );
        })}
      </div>

      {kind === 'distance_time' && (
        <>
          <DistancePicker value={distanceKm} onChange={changeDistance} />
          <div className="space-y-2">
            <SectionLabel>{t('Czas docelowy')}</SectionLabel>
            <TimeAndPace distanceKm={distanceKm} timeS={timeS} onTimeChange={setTimeS} />
          </div>
        </>
      )}

      {kind === 'steady_pace' && (
        <>
          <div className="space-y-2">
            <SectionLabel>{t('Czas biegu')}</SectionLabel>
            <OptionChips
              label={t('Czas trwania')}
              options={DURATION_PRESETS_MIN}
              value={durationMin}
              onChange={setDurationMin}
              format={(min) => `${min} min`}
            />
          </div>
          <div className="space-y-2">
            <SectionLabel>{t('Tempo')}</SectionLabel>
            <OptionChips
              label={t('Tempo')}
              options={['free', 'set']}
              value={steadyPaceS == null ? 'free' : 'set'}
              onChange={(mode) => setSteadyPaceS(mode === 'free' ? null : DEFAULT_PACE_S)}
              format={(mode) => (mode === 'free' ? t('Moje tempo') : t('Ustaw tempo'))}
            />
            {steadyPaceS != null && <PaceStepper label={t('Tempo (/km)')} value={steadyPaceS} onChange={setSteadyPaceS} />}
          </div>
        </>
      )}

      {kind === 'negative_split' && (
        <>
          <DistancePicker value={distanceKm} onChange={changeDistance} />
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <SectionLabel>{t('Cel czasowy')}</SectionLabel>
              <Switch checked={negativeTimed} onCheckedChange={setNegativeTimed} aria-label={t('Cel czasowy')} />
            </div>
            {negativeTimed && <TimeAndPace distanceKm={distanceKm} timeS={timeS} onTimeChange={setTimeS} />}
          </div>
        </>
      )}

      {kind === 'progressive' && (
        <>
          <DistancePicker value={distanceKm} onChange={changeDistance} />
          <div className="space-y-2">
            <SectionLabel>{t('Tempo startowe')}</SectionLabel>
            <PaceStepper label={t('Pierwszy km (/km)')} value={startPaceS} onChange={setStartPaceS} />
          </div>
          <div className="space-y-2">
            <SectionLabel>{t('Przyspieszenie co kilometr')}</SectionLabel>
            <OptionChips label={t('Przyspieszenie co kilometr')} options={STEP_PRESETS_S} value={stepS} onChange={setStepS} format={(s) => `−${s} s`} />
          </div>
        </>
      )}

      <div className="rounded-2xl bg-card p-4">
        <p className="font-display text-xl font-bold leading-tight">{describeGoal(target)}</p>
        <p className="mt-1 text-sm text-muted-foreground">{summaryDetail}</p>
      </div>

      <label className="flex items-center gap-3 rounded-2xl bg-secondary p-3.5">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-md text-run border border-border">
          <AudioLines className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t('Trener głosowy AI')}</p>
          <p className="text-sm text-muted-foreground">{t('Co 1 km: postęp, tempo na kolejny km i wskazówki')}</p>
        </div>
        <Switch checked={voiceCoach} onCheckedChange={setVoiceCoach} aria-label={t('Trener głosowy AI')} />
      </label>

      <Button className="w-full" size="lg" onClick={() => onStart({ ...target, voiceCoach })}>
        {t('Rozpocznij bieg')}
      </Button>
    </div>
  );
}
