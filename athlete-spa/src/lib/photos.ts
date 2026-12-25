/**
 * Zdjęcia aplikacji (src/assets/photos, autorzy w CREDITS.md). Jedno miejsce,
 * z którego ekrany biorą zdjęcia, żeby ta sama scena nie wracała na dwóch
 * sąsiednich ekranach, a zmiana zdjęcia nie wymagała szukania po kodzie.
 *
 * Zasada: zdjęcie otwiera ekran albo sekcję i mówi, o czym jest (sala, bieg,
 * talerz, ekipa). Nie jest tłem pod listą ani dekoracją kafla.
 * Wyjątek: kafle szybkiego startu (startGym, startRun), gdzie zdjęcie zanika pod tekstem.
 */
import gym from '@/assets/gym.webp';
import liftWoman from '@/assets/photos/lift-woman.webp';
import liftRed from '@/assets/photos/lift-red.webp';
import liftSetup from '@/assets/photos/lift-setup.webp';
import plateLoad from '@/assets/photos/plate-load.webp';
import chalk from '@/assets/photos/chalk.webp';
import chalkDark from '@/assets/photos/chalk-dark.webp';
import chalkGreen from '@/assets/photos/chalk-green.webp';
import kettlebell from '@/assets/photos/kettlebell.webp';
import boxing from '@/assets/photos/boxing.webp';
import gymBench from '@/assets/photos/gym-bench.webp';
import locker from '@/assets/photos/locker.webp';
import runSunset from '@/assets/photos/run-sunset.webp';
import runDuo from '@/assets/photos/run-duo.webp';
import runStreet from '@/assets/photos/run-street.webp';
import runPark from '@/assets/photos/run-park.webp';
import sprintBlocks from '@/assets/photos/sprint-blocks.webp';
import race from '@/assets/photos/race.webp';
import stairs from '@/assets/photos/stairs.webp';
import startDark from '@/assets/photos/start-dark.webp';
import startGym from '@/assets/photos/start-gym.webp';
import startRun from '@/assets/photos/start-run.webp';
import stretchSun from '@/assets/photos/stretch-sun.webp';
import restTrack from '@/assets/photos/rest-track.webp';
import ride from '@/assets/photos/ride.webp';
import ridePov from '@/assets/photos/ride-pov.webp';
import bowlBlack from '@/assets/photos/bowl-black.webp';
import bowlDark from '@/assets/photos/bowl-dark.webp';
import chickenPlate from '@/assets/photos/chicken-plate.webp';
import mealPrep from '@/assets/photos/meal-prep.webp';
import mealBreakfast from '@/assets/photos/meal-breakfast.webp';
import mealDinner from '@/assets/photos/meal-dinner.webp';
import mealSnack from '@/assets/photos/meal-snack.webp';
import grocery from '@/assets/photos/grocery.webp';
import crewMorning from '@/assets/photos/crew-morning.webp';
import crewSunset from '@/assets/photos/crew-sunset.webp';
import crewCheer from '@/assets/photos/crew-cheer.webp';

export const photos = {
  gym,
  liftWoman,
  liftRed,
  liftSetup,
  plateLoad,
  chalk,
  chalkDark,
  chalkGreen,
  kettlebell,
  boxing,
  gymBench,
  locker,
  runSunset,
  runDuo,
  runStreet,
  runPark,
  sprintBlocks,
  race,
  stairs,
  startDark,
  startGym,
  startRun,
  stretchSun,
  restTrack,
  ride,
  ridePov,
  bowlBlack,
  bowlDark,
  chickenPlate,
  mealPrep,
  mealBreakfast,
  mealDinner,
  mealSnack,
  grocery,
  crewMorning,
  crewSunset,
  crewCheer,
} as const;

export type PhotoName = keyof typeof photos;

/** Sala na dzień tygodnia: ekran "Dziś" nie wita codziennie tym samym kadrem. */
const DAY_ROTATION = [photos.liftWoman, photos.liftRed, photos.kettlebell, photos.liftSetup, photos.plateLoad, photos.boxing, photos.gym];

/** Kadry dla planów bez okładki. */
const GYM_ROTATION = [photos.liftWoman, photos.liftRed, photos.kettlebell, photos.liftSetup, photos.plateLoad, photos.boxing, photos.chalk];

/** Wszystkie kadry sali, zaczynając od tego na dany dzień (pokaz slajdów na ekranie "Dziś"). */
export function gymPhotosFrom(date: Date): string[] {
  const start = date.getDay() % DAY_ROTATION.length;
  return [...DAY_ROTATION.slice(start), ...DAY_ROTATION.slice(0, start)];
}

/** Zdjęcie planu bez własnej okładki: ten sam plan ma zawsze ten sam kadr. */
export function gymPhotoForName(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return GYM_ROTATION[hash % GYM_ROTATION.length];
}

/**
 * Gdzie zdjęcie ma swój środek ciężkości. Kadry są pionowe, a banery szerokie,
 * więc bez tego `object-cover` ucina głowę albo sztangę.
 */
export const PHOTO_FOCUS: Partial<Record<string, string>> = {
  // Kadr poziomy: przesunięty w prawo, na stojak ze sztangą.
  [gym]: '85% 50%',
  [liftWoman]: '50% 45%',
  [liftRed]: '50% 30%',
  [liftSetup]: '50% 60%',
  [plateLoad]: '50% 55%',
  [kettlebell]: '50% 25%',
  [boxing]: '50% 40%',
  [chalk]: '50% 50%',
  [runStreet]: '50% 70%',
  [runSunset]: '50% 65%',
  [crewCheer]: '50% 35%',
  [crewSunset]: '50% 70%',
  [stretchSun]: '50% 40%',
  [restTrack]: '50% 55%',
  [sprintBlocks]: '50% 40%',
  [race]: '50% 30%',
  [ride]: '50% 55%',
  [locker]: '50% 30%',
  [gymBench]: '50% 55%',
  [startDark]: '50% 60%',
  [mealBreakfast]: '50% 35%',
  [mealSnack]: '50% 40%',
  [chickenPlate]: '50% 50%',
  [grocery]: '55% 35%',
  [ridePov]: '50% 40%',
};
