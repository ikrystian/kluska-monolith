import { motion, useReducedMotion } from 'framer-motion';
import { Activity, HeartPulse } from 'lucide-react';
import { SchemeDots } from '@/components/color-scheme-picker';
import type { OnboardingState } from '@/hooks/useOnboarding';
import { colorSchemeDef, useColorScheme } from '@/lib/color-scheme';
import { pluralForm } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { formatDecimal, t, tc } from '@/i18n';
import { PRESS_SCALE, springPress } from '@/components/motion';
import { RowChevron } from '@/components/ui/pill';
import { ATHLETE_LEVEL_LABEL } from '@/components/workouts/workout-format';
import { CountUp, EASE, RevealText, Rise } from '../motion';
import { ageFromIso } from './BirthDateStep';
import { LevelBars } from './TrainingLevelStep';

interface SummaryStepProps {
  data: OnboardingState;
  onEdit: (step: number) => void;
}

const genderLabels = { male: t('Mężczyzna'), female: t('Kobieta'), other: t('Inna') } as const;
const levelBars = { beginner: 1, intermediate: 2, advanced: 3 } as const;

/** Sparks flying out of the badge — the one loud moment of the whole flow. */
const SPARKS = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2 + (i % 2 ? 0.2 : -0.1);
  const radius = 58 + (i % 3) * 22;
  return {
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * radius,
    rotate: (i % 2 ? 1 : -1) * (120 + i * 20),
    lime: i % 3 !== 0,
    delay: 0.2 + (i % 4) * 0.025,
  };
});

function DoneBadge() {
  const reduce = useReducedMotion();
  return (
    <div className="relative h-[4.5rem] w-[4.5rem]">
      {!reduce &&
        SPARKS.map((s, i) => (
          <motion.span
            key={i}
            aria-hidden
            className={cn('absolute left-1/2 top-1/2 -ml-1 -mt-1 h-2 w-2 rounded-[2px]', s.lime ? 'bg-lime' : 'bg-primary')}
            initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
            animate={{ x: s.x, y: s.y, scale: [0, 1.2, 0.5], opacity: [0, 1, 0], rotate: s.rotate }}
            transition={{ duration: 0.95, delay: s.delay, ease: EASE }}
          />
        ))}
      {!reduce && (
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full border-2 border-lime"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 2.1, opacity: [0, 0.7, 0] }}
          transition={{ duration: 0.3, delay: 0.2, ease: EASE }}
        />
      )}
      <motion.div
        className="relative grid h-full w-full place-items-center rounded-full bg-lime text-lime-foreground shadow-[0_14px_40px_-10px_hsl(var(--lime)/0.75)]"
        initial={{ scale: 0, rotate: -60 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', duration: 0.3, bounce: 0.4, delay: 0.05 }}
      >
        <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <motion.path
            d="M5 12.5l4.5 4.5L19 7.5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.3, delay: 0.2, ease: EASE }}
          />
        </svg>
      </motion.div>
    </div>
  );
}

function Stat({
  label,
  value,
  decimals,
  unit,
  delay,
  onEdit,
}: {
  label: string;
  value: number | null;
  decimals?: number;
  unit: string;
  delay: number;
  onEdit: () => void;
}) {
  return (
    <motion.button
      type="button"
      onClick={onEdit}
      whileTap={{ scale: PRESS_SCALE }}
      transition={springPress}
      aria-label={t('{label}: {value} {unit}. Zmień', { label, value: value ?? '–', unit })}
      className="onb-card min-w-0 rounded-2xl px-3 py-3.5 text-left"
    >
      <span className="flex items-center justify-between gap-1">
        <span className="eyebrow min-w-0 truncate">{label}</span>
        <RowChevron className="h-3.5 w-3.5" />
      </span>
      <span className="num mt-1.5 block text-[2.125rem]">
        {value !== null ? <CountUp value={value} decimals={decimals} delay={delay} /> : '–'}
      </span>
      <span className="mt-0.5 block text-xs font-semibold text-muted-foreground">{unit}</span>
    </motion.button>
  );
}

function Row({ label, value, onEdit, children }: { label: string; value: string; onEdit: () => void; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={t('{label}: {value}. Zmień', { label, value })}
      className="row-tap flex w-full items-center gap-3 px-4 py-3.5 text-left"
    >
      <span className="eyebrow w-14 shrink-0">{label}</span>
      <span className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-tight">{value}</span>
      {children}
      <RowChevron />
    </button>
  );
}

export function SummaryStep({ data, onEdit }: SummaryStepProps) {
  const age = ageFromIso(data.dateOfBirth);
  const firstName = data.name.trim().split(/\s+/)[0];
  const bmi = data.height && data.weight ? data.weight / (data.height / 100) ** 2 : null;
  const [scheme] = useColorScheme();

  return (
    <div>
      <div className="mb-6">
        <DoneBadge />
        <Rise className="mt-5 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-volt">
          <span className="h-px w-5 bg-volt" aria-hidden />
          {t('Profil gotowy')}
        </Rise>
        <h1 className="mt-2.5 font-display text-[3.25rem] font-bold uppercase leading-[0.9]">
          <RevealText text={firstName ? t('Gotowe, {name}!', { name: firstName }) : tc('profil', 'Gotowe!')} delay={0.15} />
        </h1>
        <Rise className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          {t('Rzuć okiem, czy wszystko się zgadza. Dotknij pola, żeby coś poprawić.')}
        </Rise>
      </div>

      <Rise className="grid grid-cols-3 gap-2.5">
        <Stat label={t('Wiek')} value={age} unit={pluralForm(age ?? 0, 'rok', 'lata', 'lat')} delay={0.35} onEdit={() => onEdit(3)} />
        <Stat label={t('Wzrost')} value={data.height} unit="cm" delay={0.43} onEdit={() => onEdit(4)} />
        <Stat label={t('Waga')} value={data.weight} decimals={data.weight && data.weight % 1 ? 1 : 0} unit="kg" delay={0.51} onEdit={() => onEdit(5)} />
      </Rise>

      <Rise className="onb-card @container mt-2.5 divide-y divide-border overflow-hidden rounded-2xl">
        <Row label={t('Imię')} value={data.name || '–'} onEdit={() => onEdit(1)} />
        <Row label={tc('krótka etykieta', 'Płeć')} value={data.gender ? genderLabels[data.gender] : '–'} onEdit={() => onEdit(2)} />
        <Row label={t('Poziom')} value={data.trainingLevel ? ATHLETE_LEVEL_LABEL[data.trainingLevel] : '–'} onEdit={() => onEdit(6)}>
          {data.trainingLevel && <LevelBars count={levelBars[data.trainingLevel]} active className="h-5 shrink-0 @max-xs:hidden" />}
        </Row>
        <Row label={t('Barwy')} value={colorSchemeDef(scheme).label} onEdit={() => onEdit(7)}>
          <SchemeDots className="text-xl" />
        </Row>
      </Rise>

      {bmi !== null && age !== null && (
        <Rise className="mt-2.5 rounded-2xl bg-lime/15 p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-volt">{t('Już coś o Tobie wiemy')}</p>
          <div className="mt-2.5 flex gap-5">
            <span className="flex items-center gap-2 text-sm">
              <Activity className="h-4 w-4 text-volt" aria-hidden />
              <span className="text-muted-foreground">BMI</span>
              <span className="font-semibold">{formatDecimal(bmi, 1)}</span>
            </span>
            <span className="flex items-center gap-2 text-sm">
              <HeartPulse className="h-4 w-4 text-volt" aria-hidden />
              <span className="text-muted-foreground">{t('Tętno maks.')}</span>
              <span className="font-semibold">{t('ok. {bpm}', { bpm: 220 - age })}</span>
            </span>
          </div>
        </Rise>
      )}
    </div>
  );
}
