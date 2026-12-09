import { MuscleGroupName } from '@/lib/types';
import { msg } from '@/i18n';

/**
 * Grupy wpisów `setup` ćwiczenia — tak zapisuje je import openGym
 * (zgodnie z `src/components/shared/exercises/setup.ts` w monolicie).
 */
export const SETUP_GROUPS = {
  bodyPart: msg('Część ciała'),
  equipment: msg('Sprzęt'),
  category: msg('Kategoria'),
  animation: 'Animacja',
} as const;

/** Wartości występujące w rekordach w bazie — używane jako opcje filtrów. */
export const SETUP_SUGGESTIONS = {
  // Tam, gdzie część ciała pokrywa się z partią mięśniową, nazwa jest ta sama co w `MuscleGroupName`.
  bodyPart: [
    msg('Uda'), MuscleGroupName.Core, MuscleGroupName.Back, MuscleGroupName.Shoulders, msg('Ramiona'),
    MuscleGroupName.Chest, MuscleGroupName.FullBody, MuscleGroupName.Calves, MuscleGroupName.Forearms,
    msg('Cardio'), msg('Szyja'),
  ],
  equipment: [
    msg('masa ciała'), msg('hantle'), msg('wyciąg'), msg('guma oporowa'), msg('sztanga'), msg('maszyna dźwigniowa'),
    msg('kettlebell'), msg('z obciążeniem'), msg('taśmy TRX'), msg('maszyna Smitha'), msg('piłka stabilizacyjna'),
    msg('piłka lekarska'), msg('sztanga łamana'), msg('wałek'), msg('saneczki obciążeniowe'), msg('piłka do masażu'),
    msg('talara'), msg('lina'), msg('z odciążeniem'), msg('landmine'), msg('bosu'), msg('worek piaskowy'), msg('sztanga trap'),
    msg('sztanga olimpijska'), msg('orbitrek'), msg('rower stacjonarny'), msg('kółko do ćwiczeń'), msg('opona'),
    msg('macebell'), msg('clubbell'), msg('ergometr górnych partii ciała'), msg('młot'), msg('ergometr narciarski'), msg('stepmill'),
  ],
  category: [
    msg('siłowe'), msg('kalistenika'), msg('rozciąganie'), msg('mobilność'), msg('plyometria'), msg('izometria'), msg('cardio'),
    msg('joga'), msg('podnoszenie olimpijskie'), msg('pilates'), msg('rehabilitacja'), msg('sporty walki'),
  ],
};
