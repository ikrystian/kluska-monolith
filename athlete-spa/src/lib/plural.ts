import { plural } from '@/i18n';

// The counting itself lives in `@/i18n` (it has to follow the app language);
// this module keeps the ready-made labels the screens share.
export { plural, pluralForm } from '@/i18n';

export const exercisesLabel = (count: number) => plural(count, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń');
export const setsLabel = (count: number) => plural(count, 'seria', 'serie', 'serii');
export const workoutsLabel = (count: number) => plural(count, 'trening', 'treningi', 'treningów');
export const daysLabel = (count: number) => plural(count, 'dzień', 'dni', 'dni');
