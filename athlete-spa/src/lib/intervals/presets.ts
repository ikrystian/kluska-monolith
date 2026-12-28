import type { IntervalConfig, IntervalStep } from '@/models/types';
import { t } from '@/i18n';

/**
 * Ready-made interval timers. They live in the app, not the database: an
 * athlete who changes one gets a document with `presetKey` that is shown in
 * its place (and can be deleted to bring the original back).
 */
export interface IntervalPreset extends IntervalConfig {
  key: string;
  /** Short tag on the card ("HIIT", "Bieg", "Siła"). */
  tag: string;
}

const work = (seconds: number, label?: string): IntervalStep => ({ kind: 'work', seconds, ...(label ? { label } : {}) });
const rest = (seconds: number, label?: string): IntervalStep => ({ kind: 'rest', seconds, ...(label ? { label } : {}) });

const base = { warmupSec: 0, cooldownSec: 0, sets: 1, setRestSec: 0, skipLastRest: true } satisfies Partial<IntervalConfig>;

export const INTERVAL_PRESETS: IntervalPreset[] = [
  {
    ...base,
    key: 'tabata',
    tag: 'HIIT',
    name: t('Tabata'),
    description: t('Klasyk: 8 rund po 20 s maksymalnego wysiłku i 10 s przerwy. Cztery minuty, które bolą.'),
    warmupSec: 60,
    steps: [work(20), rest(10)],
    rounds: 8,
    cooldownSec: 60,
  },
  {
    ...base,
    key: 'tabata-4',
    tag: 'HIIT',
    name: t('Tabata × 4'),
    description: t('Cztery bloki Tabaty z minutą przerwy między nimi — po jednym ćwiczeniu na blok.'),
    warmupSec: 120,
    steps: [work(20), rest(10)],
    rounds: 8,
    sets: 4,
    setRestSec: 60,
    cooldownSec: 120,
  },
  {
    ...base,
    key: 'hiit-30-30',
    tag: 'HIIT',
    name: t('HIIT 30/30'),
    description: t('Równe proporcje pracy i odpoczynku. Dobry start w interwałach.'),
    warmupSec: 120,
    steps: [work(30), rest(30)],
    rounds: 10,
    cooldownSec: 120,
  },
  {
    ...base,
    key: 'hiit-40-20',
    tag: 'HIIT',
    name: t('HIIT 40/20'),
    description: t('Dłuższa praca, krótka przerwa: 3 serie po 6 rund.'),
    warmupSec: 120,
    steps: [work(40), rest(20)],
    rounds: 6,
    sets: 3,
    setRestSec: 60,
    cooldownSec: 120,
  },
  {
    ...base,
    key: 'emom-10',
    tag: 'EMOM',
    name: t('EMOM 10 min'),
    description: t('Co minutę zadanie (np. 10 przysiadów), w pozostałym czasie odpoczynek. Sygnał na początku każdej minuty.'),
    steps: [work(60, t('Nowa minuta'))],
    rounds: 10,
  },
  {
    ...base,
    key: 'emom-20-alt',
    tag: 'EMOM',
    name: t('EMOM 20 min — na zmianę'),
    description: t('Nieparzyste minuty jedno ćwiczenie, parzyste drugie. 10 rund po 2 minuty.'),
    steps: [work(60, t('Ćwiczenie A')), work(60, t('Ćwiczenie B'))],
    rounds: 10,
  },
  {
    ...base,
    key: 'circuit-45-15',
    tag: t('Obwód'),
    name: t('Obwód z masą ciała'),
    description: t('Pięć ćwiczeń po 45 s z 15 s na zmianę stanowiska, trzy okrążenia.'),
    warmupSec: 120,
    steps: [
      work(45, t('Pajacyki')),
      rest(15),
      work(45, t('Przysiady')),
      rest(15),
      work(45, t('Pompki')),
      rest(15),
      work(45, t('Wspinaczka górska')),
      rest(15),
      work(45, t('Burpees')),
      rest(15),
    ],
    rounds: 3,
    setRestSec: 0,
    cooldownSec: 120,
  },
  {
    ...base,
    key: 'pyramid',
    tag: 'HIIT',
    name: t('Piramida'),
    description: t('Praca i przerwa rosną od 15 do 60 s, a potem znów maleją.'),
    warmupSec: 120,
    steps: [work(15), rest(15), work(30), rest(30), work(45), rest(45), work(60), rest(60), work(45), rest(45), work(30), rest(30), work(15), rest(15)],
    rounds: 1,
    cooldownSec: 120,
  },
  {
    ...base,
    key: 'norwegian-4x4',
    tag: t('Kardio'),
    name: t('Norweskie 4×4'),
    description: t('4 minuty na 85–95% tętna maksymalnego, 3 minuty spokojnie. Bieg, rower, wioślarz.'),
    warmupSec: 600,
    steps: [work(240), rest(180)],
    rounds: 4,
    cooldownSec: 300,
  },
  {
    ...base,
    key: 'sprints-30-90',
    tag: t('Bieg'),
    name: t('Sprinty 30/90'),
    description: t('30 s sprintu, 90 s truchtu lub marszu. Na bieżni, rowerze albo w terenie.'),
    warmupSec: 300,
    steps: [work(30, t('Sprint')), rest(90, t('Trucht'))],
    rounds: 8,
    cooldownSec: 300,
  },
  {
    ...base,
    key: 'boxing-rounds',
    tag: t('Walka'),
    name: t('Rundy bokserskie'),
    description: t('6 rund po 3 minuty z minutą przerwy — worek, tarcze albo walka z cieniem.'),
    warmupSec: 180,
    steps: [work(180, t('Runda')), rest(60)],
    rounds: 6,
    cooldownSec: 120,
  },
  {
    ...base,
    key: 'plank-ladder',
    tag: t('Core'),
    name: t('Drabinka deski'),
    description: t('Deska przez 20, 30, 40, 50 i 60 s z 20 s przerwy.'),
    steps: [work(20, t('Deska')), rest(20), work(30, t('Deska')), rest(20), work(40, t('Deska')), rest(20), work(50, t('Deska')), rest(20), work(60, t('Deska')), rest(20)],
    rounds: 1,
  },
];

export const PRESETS_BY_KEY = new Map(INTERVAL_PRESETS.map(preset => [preset.key, preset]));

/** A blank timer for "Nowy": 30/30 × 8 — something sensible to start editing from. */
export function blankInterval(): IntervalConfig {
  return {
    name: t('Mój interwał'),
    description: '',
    warmupSec: 60,
    steps: [work(30), rest(30)],
    rounds: 8,
    sets: 1,
    setRestSec: 60,
    cooldownSec: 60,
    skipLastRest: true,
  };
}
