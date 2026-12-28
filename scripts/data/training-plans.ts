/**
 * Publiczne plany treningowe i szablony treningów, z których są złożone.
 * Do bazy zapisuje je scripts/seed-training-plans.ts.
 *
 * Ćwiczenia są wskazane po nazwie i muszą być w bazie jako opublikowane.
 *
 * Zasady wspólne dla wszystkich planów:
 * - Plan publiczny to jeden tydzień, który sportowiec powtarza przez wybraną
 *   liczbę tygodni, więc progresja nie jest rozpisana na kolejne tygodnie.
 * - `reps` to cel. Gdy sportowiec zrobi go we wszystkich seriach, dokłada ciężar.
 *   Mówią o tym wskazówki głównych ćwiczeń, bo opisu planu nie widać po jego
 *   rozpoczęciu.
 * - Ciężaru nie podajemy (0 kg), bo każdy dobiera go sam według zapasu powtórzeń.
 * - Opis planu ma najwyżej ok. 350 znaków: stoi w nieprzewijanym nagłówku ekranu
 *   rozpoczęcia planu i dłuższy zasłoniłby małe telefony.
 * - W ćwiczeniach jednostronnych powtórzenia liczy się na stronę i mówi o tym
 *   początek wskazówki: podczas treningu widać z niej tylko pierwszą linię.
 * - Czas w ćwiczeniach izometrycznych jest też we wskazówce, bo aplikacja nie
 *   przenosi go z szablonu do rozpoczętego treningu.
 */
import { SetType, TrainingLevel } from '../../src/models/types/enums';

export const REST_DAY = 'Rest Day';

export interface SetSeed {
  type: SetType;
  reps: number;
  restTimeSeconds: number;
  /** Czas w sekundach, tylko dla ćwiczeń na czas. */
  duration?: number;
  note?: string;
}

export interface SeriesSeed {
  /** Nazwa ćwiczenia z bazy. */
  exercise: string;
  tempo: string;
  tip: string;
  sets: SetSeed[];
}

export interface TemplateSeed {
  /** Musi być unikalna: aplikacja rozpoznaje po niej ostatni wykonany trening. */
  name: string;
  durationMinutes: number;
  imageUrl: string;
  description: string;
  exerciseSeries: SeriesSeed[];
}

export interface PlanSeed {
  name: string;
  level: TrainingLevel;
  imageUrl: string;
  description: string;
  /** Siedem dni od poniedziałku do niedzieli. */
  days: (TemplateSeed | typeof REST_DAY)[];
}

export const EMPTY_BAR = 'Sama sztanga';
export const HALF = 'Około połowy ciężaru roboczego';
export const SIXTY = 'Około 60% ciężaru roboczego';
export const EIGHTY = 'Około 80% ciężaru roboczego';

export const warmUp = (reps: number, note: string, restTimeSeconds = 60): SetSeed => ({
  type: SetType.WarmUpSet,
  reps,
  restTimeSeconds,
  note,
});

export const work = (count: number, reps: number, restTimeSeconds: number): SetSeed[] =>
  Array.from({ length: count }, () => ({ type: SetType.WorkingSet, reps, restTimeSeconds }));

const toFailure = (reps: number, restTimeSeconds: number): SetSeed => ({
  type: SetType.FailureSet,
  reps,
  restTimeSeconds,
});

export const hold = (count: number, duration: number, restTimeSeconds: number): SetSeed[] =>
  Array.from({ length: count }, () => ({ type: SetType.WorkingSet, reps: 0, duration, restTimeSeconds }));

// ============================================================
// PLAN 1: FBW NA START (3 dni, początkujący, siłownia)
// ============================================================

const fbwA: TemplateSeed = {
  name: 'FBW Start A',
  durationMinutes: 55,
  imageUrl: '/upload-data/7a55b9bc-db98-4beb-a1df-4dd9f3eb428e.webp',
  description:
    'Całe ciało z przysiadem i wyciskaniem hantli na pierwszym planie. Zacznij od 5 minut marszu lub roweru, potem zrób serie rozgrzewkowe. Ciężar dobierz tak, żeby po każdej serii zostały 2–3 powtórzenia w zapasie. Najpierw technika, potem kilogramy.',
  exerciseSeries: [
    {
      exercise: 'Przysiad z hantlem trzymanym przy klatce (goblet)',
      tempo: '3-1-1-0',
      tip: 'Hantel pionowo przy mostku. Siadaj w dół między stopy, kolana w linii palców, pięty na ziemi, plecy proste. Gdy zrobisz 3×10 z zapasem, następnym razem dołóż ciężar.',
      sets: [warmUp(10, 'Bez ciężaru albo z bardzo lekkim hantlem'), ...work(3, 10, 120)],
    },
    {
      exercise: 'Wyciskanie hantli na ławce',
      tempo: '3-0-1-0',
      tip: 'Łopatki ściągnij i dociśnij do ławki. Opuszczaj hantle po bokach klatki, łokcie około 45° od tułowia. Stopy cały czas na ziemi.',
      sets: [warmUp(10, HALF), ...work(3, 10, 120)],
    },
    {
      exercise: 'Wiosłowanie na wyciągu w siadzie',
      tempo: '2-0-1-1',
      tip: 'Najpierw ściągnij łopatki, potem prowadź łokcie wzdłuż żeber do brzucha. Tułów stoi w miejscu, bez bujania.',
      sets: work(3, 10, 90),
    },
    {
      exercise: 'Martwy ciąg rumuński z hantlami',
      tempo: '3-1-1-0',
      tip: 'Kolana lekko ugięte i nieruchome. Cofaj biodra, hantle prowadź tuż przy nogach. Zatrzymaj się, gdy poczujesz rozciąganie z tyłu ud. Plecy cały czas proste.',
      sets: work(3, 10, 120),
    },
    {
      exercise: 'Unoszenie hantli bokiem',
      tempo: '2-0-1-1',
      tip: 'Weź lekkie hantle. Unoś ręce do wysokości barków bez zamachu tułowiem i powoli opuszczaj.',
      sets: work(2, 12, 60),
    },
    {
      exercise: 'Deska przodem',
      tempo: 'izometria',
      tip: '30 sekund w każdej serii. Łokcie pod barkami, brzuch i pośladki napięte, biodra nie opadają. Gdy 30 sekund jest łatwe, wydłużaj o 5–10 sekund.',
      sets: hold(3, 30, 60),
    },
  ],
};

const fbwB: TemplateSeed = {
  name: 'FBW Start B',
  durationMinutes: 60,
  imageUrl: '/upload-data/3164d6de-0b39-4840-80bc-f2ff68e98f55.webp',
  description:
    'Całe ciało na maszynach, wyciągu i hantlach, z wyciskaniem nad głowę. Zacznij od 5 minut lekkiego cardio. Ustaw każdą maszynę pod swój wzrost, zanim dołożysz ciężar, i zostaw 2–3 powtórzenia w zapasie w każdej serii.',
  exerciseSeries: [
    {
      exercise: 'Wypychanie nóg na suwnicy 45°',
      tempo: '3-0-1-0',
      tip: 'Opuszczaj, dopóki pośladki i dół pleców leżą na oparciu. Stopy na szerokość barków, na górze nie blokuj kolan. Gdy zrobisz 3×12 z zapasem, następnym razem dołóż ciężar.',
      sets: [warmUp(12, 'Sama platforma albo bardzo lekki ciężar'), ...work(3, 12, 120)],
    },
    {
      exercise: 'Ściąganie na wyciągu',
      tempo: '2-0-1-1',
      tip: 'Chwyt trochę szerszy niż barki. Ściągaj łokcie w dół do żeber, a drążek do górnej części klatki. Nie bujaj tułowiem.',
      sets: [warmUp(10, HALF), ...work(3, 10, 90)],
    },
    {
      exercise: 'Wyciskanie hantli nad głowę w siadzie',
      tempo: '2-0-1-0',
      tip: 'Oparcie prawie pionowo, brzuch napięty, lędźwie się nie wyginają. Opuszczaj hantle do wysokości uszu i wyciskaj prosto w górę.',
      sets: work(3, 10, 90),
    },
    {
      exercise: 'Uginanie nóg w leżeniu na maszynie',
      tempo: '2-0-1-1',
      tip: 'Kolana ustaw w osi maszyny, wałek tuż nad piętami. Biodra dociśnięte do ławki, opuszczaj powoli.',
      sets: work(3, 12, 90),
    },
    {
      exercise: 'Uginanie ramion z hantlami',
      tempo: '2-0-1-0',
      tip: 'Łokcie przy tułowiu i nieruchome. Jeśli musisz pomagać plecami, weź lżejsze hantle.',
      sets: work(2, 12, 60),
    },
    {
      exercise: 'Prostowanie ramion na wyciągu (z liną)',
      tempo: '2-0-1-1',
      tip: 'Łokcie trzymaj przy żebrach. Na dole rozchyl końce liny i wyprostuj ręce do końca.',
      sets: work(2, 12, 60),
    },
    {
      exercise: 'Dead bug',
      tempo: '2-1-2-0',
      tip: '12 powtórzeń łącznie, po 6 na stronę. Dół pleców dociśnij do podłogi i oddychaj spokojnie. Opuszczaj rękę i nogę tylko tak nisko, żeby plecy zostały na ziemi.',
      sets: work(3, 12, 60),
    },
  ],
};

const fbwC: TemplateSeed = {
  name: 'FBW Start C',
  durationMinutes: 65,
  imageUrl: '/upload-data/28f7ec5f-915d-48ee-ba26-66fa5b7f7369.webp',
  description:
    'Całe ciało z wykrokami i hip thrustem, czyli więcej pracy dla pośladków i równowagi. Zacznij od 5 minut marszu. Jeśli wykroki są chwiejne, zrób je bez hantli: ciężar dołożysz, gdy ruch będzie pewny.',
  exerciseSeries: [
    {
      exercise: 'Wykrok z hantlami',
      tempo: '2-0-1-0',
      tip: '10 powtórzeń na każdą nogę. Długi krok, tylne kolano schodzi tuż nad podłogę, przednia pięta na ziemi, tułów prosto. Gdy zrobisz 3×10 pewnie, następnym razem dołóż ciężar.',
      sets: [warmUp(8, 'Bez hantli, po 8 na nogę'), ...work(3, 10, 90)],
    },
    {
      exercise: 'Wyciskanie klatki na maszynie',
      tempo: '2-1-1-0',
      tip: 'Siedzisko ustaw tak, żeby uchwyty były na wysokości środka klatki. Łopatki przy oparciu, barki z dala od uszu.',
      sets: [warmUp(10, HALF), ...work(3, 12, 90)],
    },
    {
      exercise: 'Wiosłowanie w siadzie na maszynie',
      tempo: '2-0-1-1',
      tip: 'Klatka oparta o podkładkę przez cały ruch. Ciągnij łokciami, nie dłońmi, i na sekundę ściągnij łopatki.',
      sets: work(3, 12, 90),
    },
    {
      exercise: 'Hip thrust ze sztangą',
      tempo: '2-0-1-1',
      tip: 'Brzeg ławki pod łopatkami, gąbka na sztandze. Pchaj piętami, aż tułów będzie równolegle do podłogi. Broda lekko do klatki, lędźwie się nie wyginają.',
      sets: [warmUp(10, EMPTY_BAR), ...work(3, 10, 120)],
    },
    {
      exercise: 'Odwrotne rozpiętki w siadzie na maszynie',
      tempo: '2-0-1-1',
      tip: 'Weź lekki ciężar. Prowadź łokcie szeroko do tyłu, barki trzymaj nisko. To ćwiczenie równoważy wszystkie wyciskania.',
      sets: work(2, 15, 60),
    },
    {
      exercise: 'Wspięcia na palce w siadzie na maszynie',
      tempo: '2-1-1-1',
      tip: 'Opuść pięty jak najniżej i zatrzymaj się na sekundę, potem wejdź wysoko na palce i znów zatrzymaj.',
      sets: work(3, 15, 60),
    },
    {
      exercise: 'Deska boczna',
      tempo: 'izometria',
      tip: '20 sekund na stronę, obie strony to jedna seria. Łokieć pod barkiem, biodra wysoko, ciało w jednej linii.',
      sets: hold(2, 20, 60),
    },
  ],
};

// ============================================================
// PLAN 2: GÓRA I DÓŁ: SIŁA I MASA (4 dni, średniozaawansowany)
// ============================================================

const upperA: TemplateSeed = {
  name: 'Góra A: ławka',
  durationMinutes: 75,
  imageUrl: '/upload-data/f9643a12-6a05-480a-81e8-901f9898725a.webp',
  description:
    'Góra ciała z ciężkim wyciskaniem na ławce i podciąganiem. Nie skracaj serii rozgrzewkowych: przygotowują barki do ciężaru roboczego. Wyciskaj z asekuracją albo w stojaku z ogranicznikami i zostaw 1–2 powtórzenia w zapasie.',
  exerciseSeries: [
    {
      exercise: 'Wyciskanie sztangi na ławce płaskiej',
      tempo: '2-1-1-0',
      tip: 'Zapas 1–2 powtórzeń. Gdy zrobisz 4×5, następnym razem dołóż 2,5 kg. Łopatki ściągnięte, stopy mocno na ziemi, dotknij klatki bez odbijania. Zawsze z asekuracją.',
      sets: [warmUp(10, EMPTY_BAR), warmUp(5, SIXTY), warmUp(3, EIGHTY, 90), ...work(4, 5, 180)],
    },
    {
      exercise: 'Podciąganie nachwytem',
      tempo: '2-0-1-0',
      tip: 'Nie robisz 6 powtórzeń? Użyj gumy albo maszyny z asystą. Robisz 8 i więcej? Dołóż obciążenie i zapisz je w notatce serii. Zaczynaj z pełnego zwisu.',
      sets: work(4, 6, 150),
    },
    {
      exercise: 'Wyciskanie hantli na ławce skośnej',
      tempo: '3-0-1-0',
      tip: 'Oparcie ustaw na około 30°. Opuszczaj hantle do wysokości górnej części klatki, łopatki cały czas na ławce.',
      sets: work(3, 10, 120),
    },
    {
      exercise: 'Wiosłowanie na wyciągu w siadzie',
      tempo: '2-0-1-1',
      tip: 'Łokcie blisko ciała, uchwyt do pępka. Na końcu zatrzymaj łopatki na sekundę, potem wróć do pełnego rozciągnięcia.',
      sets: work(3, 10, 90),
    },
    {
      exercise: 'Unoszenie hantli bokiem',
      tempo: '2-0-1-1',
      tip: 'Unoś hantle lekko przed linią tułowia, do wysokości barków. Opuszczaj 2 sekundy, bez bujania.',
      sets: work(3, 15, 60),
    },
    {
      exercise: 'Uginanie ramion ze sztangą łamaną',
      tempo: '2-0-1-0',
      tip: 'Łokcie przy żebrach, bez zarzucania biodrami. Na dole prostuj ręce prawie do końca.',
      sets: work(3, 10, 75),
    },
    {
      exercise: 'Prostowanie ramion na wyciągu (z liną)',
      tempo: '2-0-1-1',
      tip: 'Pracuje tylko łokieć, ramiona stoją w miejscu. Na dole rozchyl linę i zatrzymaj na sekundę.',
      sets: work(3, 12, 60),
    },
  ],
};

const lowerA: TemplateSeed = {
  name: 'Dół A: przysiad',
  durationMinutes: 70,
  imageUrl: '/upload-data/ebb6d2f9-29b7-4046-956c-0f89696b1ea1.webp',
  description:
    'Nogi z ciężkim przysiadem i martwym ciągiem rumuńskim. Zacznij od 5 minut roweru i kilku przysiadów bez ciężaru. Ograniczniki w stojaku ustaw tuż pod najniższą pozycją, a w przysiadzie zostaw 1–2 powtórzenia w zapasie.',
  exerciseSeries: [
    {
      exercise: 'Pełny przysiad ze sztangą',
      tempo: '3-0-1-0',
      tip: 'Zapas 1–2 powtórzeń. Gdy zrobisz 4×5, następnym razem dołóż 5 kg. Wdech i napięty brzuch przed zejściem, kolana w linii palców, uda co najmniej równolegle do ziemi.',
      sets: [warmUp(10, EMPTY_BAR), warmUp(5, SIXTY), warmUp(3, EIGHTY, 90), ...work(4, 5, 180)],
    },
    {
      exercise: 'Martwy ciąg rumuński ze sztangą',
      tempo: '3-0-1-0',
      tip: 'Biodra idą w tył, sztanga jedzie tuż przy nogach. Zatrzymaj się w połowie łydki albo wcześniej, jeśli plecy zaczynają się zaokrąglać. Gdy zrobisz 3×8, dołóż ciężar.',
      sets: [warmUp(8, SIXTY), ...work(3, 8, 150)],
    },
    {
      exercise: 'Wypychanie nóg na suwnicy 45°',
      tempo: '3-0-1-0',
      tip: 'Schodź głęboko, ale tylko dopóki miednica leży na oparciu. Pięty zostają na platformie, kolan na górze nie blokuj.',
      sets: work(3, 12, 120),
    },
    {
      exercise: 'Wypychanie łydek na suwnicy do wypychania nóg',
      tempo: '2-1-1-1',
      tip: 'Zostań na suwnicy i zmniejsz ciężar. Przesuń stopy tak, żeby pięty wystawały za dolną krawędź platformy. Sekunda w rozciągnięciu, sekunda na górze.',
      sets: work(4, 12, 60),
    },
    {
      exercise: 'Uginanie nóg w leżeniu na maszynie',
      tempo: '3-0-1-1',
      tip: 'Wałek tuż nad piętami, biodra dociśnięte do ławki. Opuszczaj 3 sekundy.',
      sets: work(3, 10, 90),
    },
    {
      exercise: 'Unoszenie nóg w zwisie',
      tempo: '2-0-1-0',
      tip: 'Na końcu ruchu podwiń miednicę, nie unoś samych nóg. Za trudno? Ugnij kolana. Między powtórzeniami zatrzymaj bujanie.',
      sets: work(3, 10, 60),
    },
  ],
};

const upperB: TemplateSeed = {
  name: 'Góra B: barki',
  durationMinutes: 75,
  imageUrl: '/upload-data/f52de986-c85d-4be5-90e3-819726243680.webp',
  description:
    'Góra ciała z wyciskaniem żołnierskim i wiosłowaniem z oparciem dla klatki. Dół pleców dostaje wolne, żeby był świeży na martwy ciąg. Przed pierwszą serią zrób kilka krążeń ramion i serie rozgrzewkowe.',
  exerciseSeries: [
    {
      exercise: 'Wyciskanie żołnierskie sztangi stojąc',
      tempo: '2-0-1-0',
      tip: 'Zapas 1–2 powtórzeń. Gdy zrobisz 4×6, następnym razem dołóż 2,5 kg. Brzuch i pośladki napięte, sztanga jedzie blisko twarzy, nie odchylaj się w lędźwiach.',
      sets: [warmUp(10, EMPTY_BAR), warmUp(5, SIXTY), warmUp(3, EIGHTY, 90), ...work(4, 6, 150)],
    },
    {
      exercise: 'Wiosłowanie hantlami na ławce skośnej',
      tempo: '2-0-1-1',
      tip: 'Klatka zostaje na oparciu przez całą serię. Ciągnij łokcie w stronę bioder, zatrzymaj na sekundę i opuść do pełnego wyprostu rąk.',
      sets: [warmUp(10, HALF), ...work(4, 8, 120)],
    },
    {
      exercise: 'Wyciskanie hantli na ławce',
      tempo: '3-0-1-0',
      tip: 'Zostaw 1–2 powtórzenia w zapasie. Łokcie około 45° od tułowia, na dole poczuj rozciągnięcie klatki, nie odbijaj.',
      sets: work(3, 10, 120),
    },
    {
      exercise: 'Ściąganie drążka wąskim chwytem do przodu na wyciągu',
      tempo: '2-0-1-1',
      tip: 'Prowadź łokcie w dół przed tułowiem, drążek do górnej części klatki. Na górze pozwól łopatkom się unieść.',
      sets: work(3, 12, 90),
    },
    {
      exercise: 'Unoszenie bokiem na wyciągu',
      tempo: '2-0-1-1',
      tip: 'Prowadź ruch łokciami, do wysokości barków. Linki cały czas napięte, także na dole.',
      sets: work(3, 15, 60),
    },
    {
      exercise: 'Face pull stojąc na wyciągu (z liną)',
      tempo: '2-0-1-1',
      tip: 'Ciągnij środek liny do twarzy, a jej końce w stronę uszu. Łokcie wysoko. Lekko i dokładnie, to ćwiczenie dla zdrowych barków.',
      sets: work(3, 15, 60),
    },
    {
      exercise: 'Uginanie ramion chwytem młotkowym z hantlami',
      tempo: '2-0-1-0',
      tip: 'Kciuki w górę przez cały ruch. Łokcie nie wędrują do przodu.',
      sets: work(2, 12, 60),
    },
    {
      exercise: 'Prostowanie ramion nad głową na wyciągu (z liną)',
      tempo: '3-0-1-0',
      tip: 'Łokcie blisko głowy i nieruchome. Pozwól linie rozciągnąć triceps za głową, potem wyprostuj ręce do końca.',
      sets: work(2, 12, 60),
    },
  ],
};

const lowerB: TemplateSeed = {
  name: 'Dół B: martwy ciąg',
  durationMinutes: 75,
  imageUrl: '/upload-data/902b2af2-89c4-45b0-b166-fc8a33b195f8.webp',
  description:
    'Ciężki martwy ciąg, a po nim nogi z większą liczbą powtórzeń na maszynach i w przysiadzie bułgarskim. W martwym ciągu zostaw 2 powtórzenia w zapasie i przerwij serię, gdy plecy zaczną się zaokrąglać.',
  exerciseSeries: [
    {
      exercise: 'Martwy ciąg ze sztangą',
      tempo: '2-1-1-0',
      tip: 'Zapas 2 powtórzeń. Gdy zrobisz 3×5, następnym razem dołóż 5 kg. Sztanga nad środkiem stopy, plecy proste. Napnij się, zanim oderwiesz ciężar, i odstawiaj go na ziemię.',
      sets: [warmUp(8, HALF), warmUp(5, SIXTY, 90), warmUp(3, EIGHTY, 120), ...work(3, 5, 180)],
    },
    {
      exercise: 'Przysiad hakenschmidta na suwnicy',
      tempo: '3-0-1-0',
      tip: 'Plecy i biodra cały czas na oparciu. Kolana prowadź w linii palców, schodź, aż uda będą równolegle do platformy lub niżej.',
      sets: [warmUp(10, HALF), ...work(3, 10, 120)],
    },
    {
      exercise: 'Przysiad bułgarski z hantlami',
      tempo: '3-0-1-0',
      tip: '10 powtórzeń na każdą nogę. Tylna stopa tylko pomaga w równowadze, pracuje przednia noga. Schodź prosto w dół, kolano w linii palców.',
      sets: work(3, 10, 90),
    },
    {
      exercise: 'Uginanie nóg w siadzie na maszynie',
      tempo: '2-0-1-1',
      tip: 'Uda mocno dociśnięte wałkiem, plecy przy oparciu. Ugnij nogi do końca i wracaj powoli.',
      sets: work(3, 12, 75),
    },
    {
      exercise: 'Prostowanie nóg na maszynie',
      tempo: '2-0-1-1',
      tip: 'Na górze zatrzymaj napięte uda na sekundę. Opuszczaj powoli i nie odkładaj ciężaru między powtórzeniami.',
      sets: work(3, 15, 60),
    },
    {
      exercise: 'Wspięcia na palce w siadzie na maszynie',
      tempo: '2-1-1-1',
      tip: 'Pełny zakres jest ważniejszy niż ciężar: sekunda w rozciągnięciu na dole, sekunda napięcia na górze.',
      sets: work(4, 15, 60),
    },
    {
      exercise: 'Spięcia brzucha na wyciągu w klęku',
      tempo: '2-0-1-1',
      tip: 'Zwijaj plecy i prowadź żebra do miednicy, biodra stoją w miejscu. Nie ciągnij rękami.',
      sets: work(3, 12, 60),
    },
  ],
};

// ============================================================
// PLAN 3: PUSH PULL LEGS NA MASĘ (6 dni, zaawansowany)
// ============================================================

const pushA: TemplateSeed = {
  name: 'Push A: klatka',
  durationMinutes: 70,
  imageUrl: '/upload-data/353270c6-78dc-4bd5-ab51-98844ad7f4dd.webp',
  description:
    'Klatka na pierwszym planie, potem barki i triceps. Ciężkie wyciskanie rób z asekuracją i zostaw 1–2 powtórzenia w zapasie. W ćwiczeniach izolowanych możesz podejść bliżej odmowy.',
  exerciseSeries: [
    {
      exercise: 'Wyciskanie sztangi na ławce płaskiej',
      tempo: '2-1-1-0',
      tip: 'Zapas 1–2 powtórzeń. Gdy zrobisz 4×6, następnym razem dołóż 2,5 kg. Łopatki ściągnięte do końca serii, krótka pauza na klatce, bez odbijania. Zawsze z asekuracją.',
      sets: [warmUp(10, EMPTY_BAR), warmUp(5, SIXTY), warmUp(3, EIGHTY, 90), ...work(4, 6, 180)],
    },
    {
      exercise: 'Wyciskanie hantli na ławce skośnej',
      tempo: '3-0-1-0',
      tip: 'Oparcie ustaw na około 30°. Opuszczaj 3 sekundy, aż poczujesz rozciągnięcie klatki. Hantlami na górze nie stukaj.',
      sets: work(3, 10, 120),
    },
    {
      exercise: 'Wyciskanie hantli nad głowę w siadzie',
      tempo: '2-0-1-0',
      tip: 'Łokcie trochę przed linią tułowia, żebra w dół, plecy przy oparciu. Opuszczaj hantle do wysokości uszu.',
      sets: work(3, 10, 120),
    },
    {
      exercise: 'Rozpiętki środkowe na wyciągu',
      tempo: '3-0-1-1',
      tip: 'Łokcie lekko ugięte, ich kąt się nie zmienia. Złącz dłonie przed klatką, zatrzymaj na sekundę i wróć do pełnego rozciągnięcia.',
      sets: work(3, 12, 75),
    },
    {
      exercise: 'Unoszenie bokiem na wyciągu',
      tempo: '2-0-1-1',
      tip: 'Ostatnia seria do odmowy, ale bez zarzucania tułowiem. Prowadź ruch łokciami, do wysokości barków.',
      sets: [...work(3, 15, 60), toFailure(15, 60)],
    },
    {
      exercise: 'Prostowanie ramion nad głową na wyciągu (z liną)',
      tempo: '3-0-1-0',
      tip: 'Nie skracaj dolnej fazy, bo rozciągnięcie tricepsa jest tu najważniejsze. Łokcie nieruchomo przy głowie.',
      sets: work(3, 12, 75),
    },
  ],
};

const pullA: TemplateSeed = {
  name: 'Pull A: grubość pleców',
  durationMinutes: 70,
  imageUrl: '/upload-data/9b1b7930-2839-45cd-b1e6-3d812d995c6a.webp',
  description:
    'Ciężkie wiosłowanie na środek pleców, do tego kaptury, tył barków i biceps. W każdym wiosłowaniu tułów ma podparcie, więc dół pleców odpoczywa przed dniem nóg. Zostaw 1–2 powtórzenia w zapasie w ćwiczeniach na plecy.',
  exerciseSeries: [
    {
      exercise: 'Wiosłowanie t-bar na maszynie',
      tempo: '2-0-1-1',
      tip: 'Zapas 1–2 powtórzeń. Gdy zrobisz 4×8, następnym razem dołóż ciężar. Klatka zostaje na podkładce, łokcie ciągnij za tułów, potem wróć do pełnego wyprostu rąk.',
      sets: [warmUp(10, HALF), warmUp(6, EIGHTY, 90), ...work(4, 8, 150)],
    },
    {
      exercise: 'Ściąganie drążka wąskim chwytem do przodu na wyciągu',
      tempo: '2-0-1-1',
      tip: 'Prowadź łokcie w dół przed sobą, aż miną tułów. Na górze pełne rozciągnięcie, bez szarpania ciężaru.',
      sets: work(3, 10, 120),
    },
    {
      exercise: 'Wiosłowanie hantla jednorącz w opadzie tułowia',
      tempo: '2-0-1-1',
      tip: '10 powtórzeń na każdą rękę. Wolną dłoń oprzyj na ławce, hantel prowadź do biodra. Tułów się nie skręca.',
      sets: work(3, 10, 75),
    },
    {
      exercise: 'Odwrotne rozpiętki w siadzie na maszynie',
      tempo: '2-0-1-1',
      tip: 'Ręce prawie proste, ruch zaczyna tył barku. Zatrzymaj na sekundę z tyłu i wracaj powoli.',
      sets: work(3, 15, 60),
    },
    {
      exercise: 'Szrugsy z hantlami',
      tempo: '2-0-1-1',
      tip: 'Unoś barki prosto w górę, w stronę uszu, i zatrzymaj na sekundę. Bez krążenia barkami.',
      sets: work(3, 12, 75),
    },
    {
      exercise: 'Uginanie ramion ze sztangą łamaną',
      tempo: '3-0-1-0',
      tip: 'Opuszczaj 3 sekundy, łokcie przy żebrach. Gdy zaczynasz pomagać biodrami, zakończ serię.',
      sets: work(3, 10, 75),
    },
    {
      exercise: 'Uginanie ramion chwytem młotkowym z hantlami',
      tempo: '2-0-1-0',
      tip: 'Kciuki w górę, hantle do wysokości barków, na dole pełny wyprost. Buduje przedramię i grubość ramienia.',
      sets: work(3, 12, 60),
    },
  ],
};

const legsA: TemplateSeed = {
  name: 'Legs A: przód uda',
  durationMinutes: 70,
  imageUrl: '/upload-data/091a44a5-e0f7-4cd4-ab62-fe3d562e7119.webp',
  description:
    'Ciężki przysiad i dużo pracy dla przodu uda, do tego dwugłowe, łydki i brzuch. Zacznij od 5 minut roweru. Ograniczniki w stojaku ustaw tuż pod najniższą pozycją i zostaw 1–2 powtórzenia w zapasie.',
  exerciseSeries: [
    {
      exercise: 'Pełny przysiad ze sztangą',
      tempo: '3-0-1-0',
      tip: 'Zapas 1–2 powtórzeń. Gdy zrobisz 4×6, następnym razem dołóż 2,5–5 kg. Wdech i napięty brzuch przed zejściem, kolana w linii palców, uda co najmniej równolegle do ziemi.',
      sets: [warmUp(10, EMPTY_BAR), warmUp(5, SIXTY), warmUp(3, EIGHTY, 90), ...work(4, 6, 180)],
    },
    {
      exercise: 'Wypychanie nóg na suwnicy 45°',
      tempo: '3-0-1-0',
      tip: 'Stopy trochę niżej na platformie, żeby mocniej pracował przód uda. Pięty się nie odrywają, miednica zostaje na oparciu.',
      sets: work(3, 12, 150),
    },
    {
      exercise: 'Prostowanie nóg na maszynie',
      tempo: '2-0-1-1',
      tip: 'Ostatnia seria do odmowy. Na górze sekunda napięcia, opuszczaj powoli.',
      sets: [...work(2, 15, 75), toFailure(15, 90)],
    },
    {
      exercise: 'Uginanie nóg w leżeniu na maszynie',
      tempo: '3-0-1-1',
      tip: 'Opuszczaj 3 sekundy, biodra dociśnięte do ławki. Nie odrywaj ich, gdy robi się ciężko.',
      sets: work(3, 10, 90),
    },
    {
      exercise: 'Wspięcia na palce z hantlami stojąc',
      tempo: '2-1-1-1',
      tip: 'Stań palcami na stopniu lub talerzu od sztangi i opuść pięty poniżej krawędzi. Kolana prawie proste, sekunda zatrzymania na dole i na górze.',
      sets: work(4, 12, 60),
    },
    {
      exercise: 'Unoszenie nóg w zwisie',
      tempo: '2-0-1-0',
      tip: 'Na końcu ruchu podwiń miednicę. Gdy robisz 3×12 bez bujania, prostuj nogi bardziej albo zwolnij opuszczanie.',
      sets: work(3, 12, 60),
    },
  ],
};

const pushB: TemplateSeed = {
  name: 'Push B: barki',
  durationMinutes: 75,
  imageUrl: '/upload-data/aeca1737-6bca-4f9f-82e4-976fe1f2804c.webp',
  description:
    'Wyciskanie żołnierskie na początek, potem góra klatki, boczny akton barków i triceps. Rozgrzej barki krążeniami ramion i seriami rozgrzewkowymi. Maszyny pozwalają bezpiecznie podejść blisko odmowy bez asekuracji.',
  exerciseSeries: [
    {
      exercise: 'Wyciskanie żołnierskie sztangi stojąc',
      tempo: '2-0-1-0',
      tip: 'Zapas 1–2 powtórzeń. Gdy zrobisz 4×6, następnym razem dołóż 1–2,5 kg. Brzuch i pośladki napięte, sztanga jedzie blisko twarzy i kończy nad środkiem stopy.',
      sets: [warmUp(10, EMPTY_BAR), warmUp(5, SIXTY), warmUp(3, EIGHTY, 90), ...work(4, 6, 180)],
    },
    {
      exercise: 'Wyciskanie sztangi na ławce skośnej',
      tempo: '2-1-1-0',
      tip: 'Oparcie ustaw na około 30°. Sztanga schodzi do górnej części klatki, łokcie pod sztangą. Zostaw 1–2 powtórzenia w zapasie.',
      sets: [warmUp(5, SIXTY), ...work(3, 8, 150)],
    },
    {
      exercise: 'Wyciskanie klatki na maszynie',
      tempo: '3-0-1-0',
      tip: 'Zostaw najwyżej 1 powtórzenie w zapasie. Łopatki przy oparciu, wracaj do pełnego rozciągnięcia klatki.',
      sets: work(3, 12, 90),
    },
    {
      exercise: 'Rozpiętki na maszynie butterfly',
      tempo: '3-0-1-1',
      tip: 'Łokcie lekko ugięte, uchwyty na wysokości klatki. Z przodu sekunda napięcia, potem powolny powrót.',
      sets: work(3, 15, 60),
    },
    {
      exercise: 'Unoszenie hantli bokiem',
      tempo: '2-0-1-1',
      tip: 'Ostatnia seria do odmowy. Weź taki ciężar, żeby opuszczanie trwało 2 sekundy, a tułów się nie bujał.',
      sets: [...work(3, 15, 60), toFailure(15, 60)],
    },
    {
      exercise: 'Wyciskanie francuskie ze sztangą w leżeniu',
      tempo: '3-0-1-0',
      tip: 'Opuszczaj sztangę powoli tuż nad czoło, łokcie wąsko i nieruchomo. Jeśli bolą łokcie, zmniejsz ciężar.',
      sets: work(3, 10, 90),
    },
    {
      exercise: 'Prostowanie ramion na wyciągu (z liną)',
      tempo: '2-0-1-1',
      tip: 'Ostatnia seria do odmowy. Łokcie przy żebrach, na dole rozchyl linę.',
      sets: [...work(1, 15, 60), toFailure(15, 60)],
    },
  ],
};

const pullB: TemplateSeed = {
  name: 'Pull B: szerokość pleców',
  durationMinutes: 60,
  imageUrl: '/upload-data/2ef5815f-4cc4-46fe-8652-43fbd602e666.webp',
  description:
    'Podciąganie i ściągania na najszersze grzbietu, potem tył barków i biceps. To krótszy dzień, więc skup się na pełnym zakresie ruchu. Dół pleców znów odpoczywa przed dniem nóg.',
  exerciseSeries: [
    {
      exercise: 'Podciąganie nachwytem',
      tempo: '3-0-1-0',
      tip: 'Zapas 1 powtórzenia. Gdy robisz 4×8, dołóż obciążenie na pasie i zapisz je w notatce serii. Zaczynaj z pełnego zwisu, broda nad drążek.',
      sets: [warmUp(5, 'Z gumą lub na maszynie z asystą, lekko'), ...work(4, 8, 150)],
    },
    {
      exercise: 'Wiosłowanie na wyciągu w siadzie',
      tempo: '2-0-1-1',
      tip: 'Uchwyt prowadź nisko, do pępka, łokcie blisko ciała. W rozciągnięciu pozwól łopatkom iść do przodu, ale tułów trzymaj prosto.',
      sets: work(3, 10, 120),
    },
    {
      exercise: 'Ściąganie prostych ramion na wyciągu',
      tempo: '3-0-1-1',
      tip: 'Ręce prawie proste, prowadź drążek łukiem do ud. Jeśli czujesz głównie triceps, zmniejsz ciężar.',
      sets: work(3, 15, 75),
    },
    {
      exercise: 'Face pull stojąc na wyciągu (z liną)',
      tempo: '2-0-1-1',
      tip: 'Ciągnij środek liny do twarzy, a jej końce w stronę uszu. Łokcie wysoko, zatrzymaj na sekundę.',
      sets: work(3, 15, 60),
    },
    {
      exercise: 'Uginanie ramion z hantlami na ławce skośnej wer. 2',
      tempo: '3-0-1-0',
      tip: 'Ręce zwisają za tułowiem i tam zostają łokcie, dzięki temu biceps pracuje w rozciągnięciu. Weź lżejsze hantle niż stojąc.',
      sets: work(3, 10, 75),
    },
    {
      exercise: 'Uginanie ramion na wyciągu',
      tempo: '2-0-1-1',
      tip: 'Ostatnia seria do odmowy. Łokcie przy bokach, napięcie trzymaj także na dole.',
      sets: [...work(1, 15, 60), toFailure(15, 60)],
    },
  ],
};

const legsB: TemplateSeed = {
  name: 'Legs B: tył uda i pośladki',
  durationMinutes: 75,
  imageUrl: '/upload-data/e305ac77-8df5-41dd-8718-7871b7b2b608.webp',
  description:
    'Martwy ciąg rumuński i hip thrust na pierwszym planie, potem przysiad bułgarski, łydki i brzuch. Zacznij od 5 minut roweru i kilku skłonów z samą sztangą. Po tym treningu zaplanuj dzień odpoczynku.',
  exerciseSeries: [
    {
      exercise: 'Martwy ciąg rumuński ze sztangą',
      tempo: '3-1-1-0',
      tip: 'Zapas 1–2 powtórzeń. Gdy zrobisz 4×8, następnym razem dołóż ciężar. Cofaj biodra, aż poczujesz rozciąganie z tyłu ud, plecy proste. Jeśli puszcza chwyt, użyj pasków.',
      sets: [warmUp(8, HALF), warmUp(5, EIGHTY, 90), ...work(4, 8, 150)],
    },
    {
      exercise: 'Hip thrust ze sztangą',
      tempo: '2-0-1-1',
      tip: 'Brzeg ławki pod łopatkami, na górze łydki stoją pionowo. Sekunda napięcia, broda lekko do klatki, lędźwie się nie wyginają.',
      sets: [warmUp(8, SIXTY), ...work(3, 10, 120)],
    },
    {
      exercise: 'Przysiad bułgarski z hantlami',
      tempo: '3-0-1-0',
      tip: '10 powtórzeń na każdą nogę. Lekko pochyl tułów i pchaj przednią piętą, wtedy mocniej pracują pośladki.',
      sets: work(3, 10, 90),
    },
    {
      exercise: 'Uginanie nóg w siadzie na maszynie',
      tempo: '3-0-1-1',
      tip: 'Ostatnia seria do odmowy. Uda dociśnięte wałkiem, opuszczaj 3 sekundy.',
      sets: [...work(2, 12, 75), toFailure(12, 90)],
    },
    {
      exercise: 'Przywodzenie bioder w siadzie na maszynie',
      tempo: '2-1-1-1',
      tip: 'Łącz uda powoli i zatrzymaj na sekundę. Zakres ma być bezbolesny, nie rozciągaj się na siłę.',
      sets: work(2, 15, 60),
    },
    {
      exercise: 'Wspięcia na palce w siadzie na maszynie',
      tempo: '2-1-1-1',
      tip: 'Sekunda w rozciągnięciu na dole, sekunda napięcia na górze. Bez sprężynowania.',
      sets: work(4, 15, 60),
    },
    {
      exercise: 'Spięcia brzucha na wyciągu w klęku',
      tempo: '2-0-1-1',
      tip: 'Zwijaj plecy i prowadź żebra do miednicy, biodra stoją w miejscu. Dokładaj ciężar jak w każdym innym ćwiczeniu.',
      sets: work(3, 12, 60),
    },
  ],
};

// ============================================================
// PLAN 4: DOM Z HANTLAMI (3 dni, początkujący, bez siłowni)
// ============================================================

const homeA: TemplateSeed = {
  name: 'Dom z hantlami A',
  durationMinutes: 55,
  imageUrl: '/upload-data/2d42513b-9626-4682-8e4d-f727a5d1fce9.webp',
  description:
    'Całe ciało w domu: przysiad, wyciskanie z podłogi, wiosłowanie i martwy ciąg rumuński. Potrzebujesz hantli, maty i krzesła. Na rozgrzewkę przez 3–5 minut maszeruj w miejscu, krąż ramionami i zrób kilka przysiadów bez ciężaru.',
  exerciseSeries: [
    {
      exercise: 'Przysiad z hantlem trzymanym przy klatce (goblet)',
      tempo: '3-1-1-0',
      tip: 'Hantel pionowo przy mostku, siadaj między stopy, pięty na ziemi. Za lekko? Najpierw dołóż powtórzenia, potem schodź 4 sekundy, a na końcu weź cięższy hantel.',
      sets: [warmUp(10, 'Bez hantla'), ...work(3, 12, 75)],
    },
    {
      exercise: 'Wyciskanie hantli w leżeniu na podłodze',
      tempo: '3-1-1-0',
      tip: 'Kolana ugięte, stopy na ziemi, łokcie około 45° od tułowia. Opuść ramiona, aż lekko dotkną podłogi, zatrzymaj na sekundę i wyciśnij.',
      sets: work(3, 12, 75),
    },
    {
      exercise: 'Wiosłowanie hantla jednorącz w opadzie tułowia',
      tempo: '2-0-1-1',
      tip: '12 powtórzeń na każdą rękę. Wolną dłoń oprzyj o stabilne krzesło lub kanapę, plecy proste. Hantel prowadź do biodra, nie do barku.',
      sets: work(3, 12, 60),
    },
    {
      exercise: 'Martwy ciąg rumuński z hantlami',
      tempo: '3-1-1-0',
      tip: 'Kolana lekko ugięte, biodra idą w tył, hantle tuż przy nogach. Zatrzymaj się, gdy poczujesz rozciąganie z tyłu ud. Plecy cały czas proste.',
      sets: work(3, 12, 75),
    },
    {
      exercise: 'Unoszenie hantli bokiem',
      tempo: '2-0-1-1',
      tip: 'Unoś ręce do wysokości barków, bez zamachu. Jeśli hantle są za ciężkie, ugnij mocniej łokcie.',
      sets: work(2, 12, 45),
    },
    {
      exercise: 'Wspięcia na palce z hantlami stojąc',
      tempo: '2-1-1-1',
      tip: 'Stań palcami na schodku albo grubej książce, jeśli możesz. Opuść pięty jak najniżej i zatrzymaj się na sekundę na dole i na górze.',
      sets: work(2, 15, 45),
    },
    {
      exercise: 'Deska przodem',
      tempo: 'izometria',
      tip: '30 sekund w każdej serii. Łokcie pod barkami, brzuch i pośladki napięte. Za trudno? Oprzyj kolana. Za łatwo? Wydłużaj o 5–10 sekund.',
      sets: hold(3, 30, 45),
    },
  ],
};

const homeB: TemplateSeed = {
  name: 'Dom z hantlami B',
  durationMinutes: 50,
  imageUrl: '/upload-data/2ab5e98f-af70-4e1a-9aee-6c88964e757a.webp',
  description:
    'Całe ciało w domu: wykroki, pompki i hip thrust, a na koniec tył barków, ręce i brzuch. Potrzebujesz hantli, maty, krzesła i kanapy dosuniętej do ściany. Na rozgrzewkę przez 3–5 minut maszeruj w miejscu i krąż ramionami i biodrami.',
  exerciseSeries: [
    {
      exercise: 'Wykrok z hantlami',
      tempo: '2-0-1-0',
      tip: '10 powtórzeń na każdą nogę. Długi krok, tylne kolano schodzi tuż nad podłogę, przednia pięta na ziemi. Zacznij bez hantli, jeśli brakuje równowagi.',
      sets: [warmUp(8, 'Bez hantli, po 8 na nogę'), ...work(3, 10, 75)],
    },
    {
      exercise: 'Pompka z rękami na podwyższeniu',
      tempo: '2-1-1-0',
      tip: 'Dłonie na kanapie, schodku lub krześle dosuniętym do ściany. Im wyżej ręce, tym łatwiej. Gdy zrobisz 3×10, wybierz niższe podparcie, a w końcu podłogę.',
      sets: work(3, 10, 75),
    },
    {
      exercise: 'Hip thrust z hantlem',
      tempo: '2-0-1-1',
      tip: 'Łopatki na brzegu kanapy dosuniętej do ściany, hantel na biodrach. Unieś biodra, aż tułów będzie równolegle do podłogi, i zatrzymaj na sekundę.',
      sets: work(3, 15, 60),
    },
    {
      exercise: 'Rozpiętki z hantlami na tylne aktony',
      tempo: '2-0-1-1',
      tip: 'Weź lekkie hantle albo butelki z wodą. Pochyl się z prostymi plecami i unoś ręce szeroko w bok, bez zamachu.',
      sets: work(3, 12, 45),
    },
    {
      exercise: 'Uginanie ramion z hantlami',
      tempo: '3-0-1-0',
      tip: 'Łokcie przy tułowiu, opuszczaj 3 sekundy. Bez bujania plecami.',
      sets: work(2, 12, 45),
    },
    {
      exercise: 'Prostowanie ramion z hantlem w siadzie',
      tempo: '3-0-1-0',
      tip: 'Usiądź na krześle i trzymaj jeden hantel oburącz. Opuść go za głowę, łokcie blisko uszu, brzuch napięty.',
      sets: work(2, 12, 45),
    },
    {
      exercise: 'Dead bug',
      tempo: '2-1-2-0',
      tip: '12 powtórzeń łącznie, po 6 na stronę. Dół pleców cały czas dociśnięty do podłogi. Ruch powolny, oddech spokojny.',
      sets: work(3, 12, 45),
    },
  ],
};

const homeC: TemplateSeed = {
  name: 'Dom z hantlami C',
  durationMinutes: 55,
  imageUrl: '/upload-data/aa27963c-fe4c-4c9a-97c4-e0f7d5966523.webp',
  description:
    'Całe ciało w domu: przysiad, wyciskanie nad głowę, plecy i tył ud, a na koniec ręce i brzuch. Potrzebujesz hantli, maty i krzesła. Na rozgrzewkę przez 3–5 minut maszeruj w miejscu, krąż ramionami i zrób kilka przysiadów.',
  exerciseSeries: [
    {
      exercise: 'Przysiad z hantlami',
      tempo: '3-0-1-0',
      tip: 'Hantle po bokach, klatka wysoko, schodź 3 sekundy. Dwa hantle to więcej ciężaru niż jeden przy klatce, więc tu dokładaj najśmielej.',
      sets: [warmUp(10, 'Bez hantli'), ...work(3, 12, 75)],
    },
    {
      exercise: 'Wyciskanie hantli nad głowę stojąc',
      tempo: '2-0-1-0',
      tip: 'Brzuch i pośladki napięte, nie odchylaj się do tyłu. Opuszczaj hantle do wysokości uszu i wyciskaj prosto w górę.',
      sets: work(3, 10, 75),
    },
    {
      exercise: 'Wiosłowanie hantla jednorącz w opadzie tułowia',
      tempo: '3-0-1-1',
      tip: '10 powtórzeń na każdą rękę. Wolną dłoń oprzyj o krzesło lub kanapę. Weź cięższy hantel niż w treningu A i opuszczaj go 3 sekundy.',
      sets: work(4, 10, 60),
    },
    {
      exercise: 'Martwy ciąg rumuński z hantlami',
      tempo: '3-1-1-0',
      tip: 'Cofaj biodra, hantle prowadź tuż przy nogach, plecy proste. Za lekko? Stań na jednej nodze, drugą tylko podpieraj na palcach z tyłu i zrób 12 powtórzeń na stronę.',
      sets: work(3, 12, 75),
    },
    {
      exercise: 'Uginanie ramion chwytem młotkowym z hantlami',
      tempo: '2-0-1-0',
      tip: 'Kciuki w górę przez cały ruch, łokcie przy tułowiu.',
      sets: work(2, 12, 45),
    },
    {
      exercise: 'Odkopnięcie z hantlem',
      tempo: '2-0-1-1',
      tip: 'Weź lekkie hantle. Pochyl się z prostymi plecami, ramiona trzymaj przy tułowiu i prostuj same łokcie.',
      sets: work(2, 12, 45),
    },
    {
      exercise: 'Deska boczna',
      tempo: 'izometria',
      tip: '20 sekund na stronę, obie strony to jedna seria. Łokieć pod barkiem, biodra wysoko. Za trudno? Ugnij i oprzyj kolana.',
      sets: hold(3, 20, 45),
    },
  ],
};

// ============================================================
// PLAN 5: MOCNE POŚLADKI I NOGI (4 dni, średniozaawansowany)
// ============================================================

const glutesA: TemplateSeed = {
  name: 'Pośladki A: hip thrust',
  durationMinutes: 55,
  imageUrl: '/upload-data/1fc961f7-0a5a-4ad6-9318-d555dd4e134f.webp',
  description:
    'Ciężki hip thrust, a po nim przysiad bułgarski i ćwiczenia, w których pośladki i tył ud pracują w pełnym zakresie. Zacznij od 5 minut marszu pod górę i serii rozgrzewkowych. W każdej serii zostaw 1–2 powtórzenia w zapasie.',
  exerciseSeries: [
    {
      exercise: 'Hip thrust ze sztangą',
      tempo: '2-0-1-1',
      tip: 'Zapas 1–2 powtórzeń. Gdy zrobisz 4×8, następnym razem dołóż 2,5–5 kg. Brzeg ławki pod łopatkami, gąbka na sztandze, sekunda napięcia na górze, lędźwie się nie wyginają.',
      sets: [warmUp(10, EMPTY_BAR), warmUp(6, SIXTY), ...work(4, 8, 150)],
    },
    {
      exercise: 'Przysiad bułgarski z hantlami',
      tempo: '3-0-1-0',
      tip: '10 powtórzeń na każdą nogę. Lekko pochyl tułów i pchaj przednią piętą, wtedy mocniej pracują pośladki.',
      sets: work(3, 10, 90),
    },
    {
      exercise: 'Pull through na wyciągu',
      tempo: '3-0-1-1',
      tip: 'Stań tyłem do dolnego wyciągu, lina między nogami. Cofaj biodra z prostymi plecami i wstawaj, napinając pośladki. Ręce tylko trzymają linę.',
      sets: work(3, 15, 75),
    },
    {
      exercise: 'Uginanie nóg w leżeniu na maszynie',
      tempo: '3-0-1-1',
      tip: 'Biodra dociśnięte do ławki, opuszczaj 3 sekundy.',
      sets: work(3, 12, 75),
    },
    {
      exercise: 'Odwodzenie bioder w siadzie na maszynie',
      tempo: '2-0-1-1',
      tip: 'Rozsuwaj uda powoli i zatrzymaj na sekundę w najszerszej pozycji. Wracaj bez opuszczania ciężaru do końca.',
      sets: work(3, 15, 60),
    },
  ],
};

const upperCore: TemplateSeed = {
  name: 'Góra i brzuch',
  durationMinutes: 65,
  imageUrl: '/upload-data/b11ccec5-bde6-4dde-aaa0-301a7200855e.webp',
  description:
    'Pełny trening góry ciała: plecy, klatka, barki, ręce i brzuch. Mocne plecy i barki pomagają utrzymać ciężar w przysiadzie i martwym ciągu. Zacznij od 5 minut na orbitreku lub ergometrze wioślarskim i zostaw 1–2 powtórzenia w zapasie.',
  exerciseSeries: [
    {
      exercise: 'Ściąganie drążka szerokim chwytem na wyciągu',
      tempo: '2-0-1-1',
      tip: 'Opuść barki, potem ściągaj łokcie w dół do żeber. Drążek do górnej części klatki, tułów się nie buja. Gdy zrobisz 3×10 z zapasem, następnym razem dołóż ciężar.',
      sets: [warmUp(10, HALF), ...work(3, 10, 90)],
    },
    {
      exercise: 'Wyciskanie hantli na ławce',
      tempo: '3-0-1-0',
      tip: 'Łopatki ściągnij i dociśnij do ławki, łokcie około 45° od tułowia. Opuszczaj 3 sekundy.',
      sets: [warmUp(10, HALF), ...work(3, 10, 120)],
    },
    {
      exercise: 'Wiosłowanie na wyciągu w siadzie',
      tempo: '2-0-1-1',
      tip: 'Uchwyt prowadź do pępka, łokcie blisko ciała. Na końcu zatrzymaj łopatki na sekundę.',
      sets: work(3, 12, 90),
    },
    {
      exercise: 'Wyciskanie hantli nad głowę w siadzie',
      tempo: '2-0-1-0',
      tip: 'Plecy przy oparciu, brzuch napięty. Opuszczaj hantle do wysokości uszu i wyciskaj prosto w górę.',
      sets: work(3, 10, 90),
    },
    {
      exercise: 'Unoszenie hantli bokiem',
      tempo: '2-0-1-1',
      tip: 'Unoś ręce do wysokości barków, opuszczaj 2 sekundy. Lżej, ale bez bujania.',
      sets: work(3, 15, 60),
    },
    {
      exercise: 'Uginanie ramion z hantlami',
      tempo: '2-0-1-0',
      tip: 'Łokcie przy tułowiu i nieruchome, na dole pełny wyprost.',
      sets: work(2, 12, 60),
    },
    {
      exercise: 'Prostowanie ramion na wyciągu (z liną)',
      tempo: '2-0-1-1',
      tip: 'Łokcie przy żebrach, na dole rozchyl linę i wyprostuj ręce do końca.',
      sets: work(2, 12, 60),
    },
    {
      exercise: 'Odwrotne spięcia brzucha',
      tempo: '2-0-1-1',
      tip: 'Zwijaj miednicę w stronę żeber i odrywaj biodra od maty. Opuszczaj powoli, bez zamachu nogami.',
      sets: work(3, 12, 60),
    },
  ],
};

const legsSquat: TemplateSeed = {
  name: 'Nogi: przysiad',
  durationMinutes: 65,
  imageUrl: '/upload-data/e3536ad1-714e-468c-b40b-6e40a91416db.webp',
  description:
    'Przysiad ze sztangą i suwnica, a po nich osobna praca dla tyłu i przodu uda, łydek i brzucha. Zacznij od 5 minut roweru, ustaw ograniczniki w stojaku tuż pod najniższą pozycją i zostaw 1–2 powtórzenia w zapasie.',
  exerciseSeries: [
    {
      exercise: 'Pełny przysiad ze sztangą',
      tempo: '3-0-1-0',
      tip: 'Zapas 1–2 powtórzeń. Gdy zrobisz 4×8, następnym razem dołóż 2,5–5 kg. Wdech i napięty brzuch przed zejściem, kolana w linii palców, uda co najmniej równolegle do ziemi.',
      sets: [warmUp(10, EMPTY_BAR), warmUp(6, SIXTY), ...work(4, 8, 150)],
    },
    {
      exercise: 'Wypychanie nóg na suwnicy 45°',
      tempo: '3-0-1-0',
      tip: 'Stopy trochę wyżej i szerzej na platformie, żeby mocniej pracowały pośladki. Miednica zostaje na oparciu, kolan na górze nie blokuj.',
      sets: work(3, 12, 120),
    },
    {
      exercise: 'Uginanie nóg w siadzie na maszynie',
      tempo: '2-0-1-1',
      tip: 'Uda mocno dociśnięte wałkiem, plecy przy oparciu. Ugnij nogi do końca i wracaj powoli.',
      sets: work(3, 12, 75),
    },
    {
      exercise: 'Prostowanie nóg na maszynie',
      tempo: '2-0-1-1',
      tip: 'Na górze sekunda napięcia, opuszczaj powoli. Nie odkładaj ciężaru między powtórzeniami.',
      sets: work(3, 15, 60),
    },
    {
      exercise: 'Wspięcia na palce w siadzie na maszynie',
      tempo: '2-1-1-1',
      tip: 'Sekunda w rozciągnięciu na dole, sekunda napięcia na górze. Bez sprężynowania.',
      sets: work(4, 15, 60),
    },
    {
      exercise: 'Spięcia brzucha na wyciągu w klęku',
      tempo: '2-0-1-1',
      tip: 'Zwijaj plecy i prowadź żebra do miednicy, biodra stoją w miejscu. Nie ciągnij rękami.',
      sets: work(3, 12, 60),
    },
  ],
};

const glutesB: TemplateSeed = {
  name: 'Pośladki B: tył uda',
  durationMinutes: 65,
  imageUrl: '/upload-data/d00a99b1-717c-4b80-8619-681cc12d3025.webp',
  description:
    'Martwy ciąg rumuński i wejścia na skrzynię, a do tego drugie w tygodniu wiosłowanie i wyciskanie. Zacznij od 5 minut marszu i kilku skłonów z samą sztangą. Ruch w martwym ciągu wychodzi z bioder, plecy zostają proste.',
  exerciseSeries: [
    {
      exercise: 'Martwy ciąg rumuński ze sztangą',
      tempo: '3-1-1-0',
      tip: 'Zapas 1–2 powtórzeń. Gdy zrobisz 4×8, następnym razem dołóż 2,5–5 kg. Cofaj biodra, aż poczujesz rozciąganie z tyłu ud. Sztanga tuż przy nogach, plecy proste.',
      sets: [warmUp(8, HALF), warmUp(5, EIGHTY, 90), ...work(4, 8, 150)],
    },
    {
      exercise: 'Wejście na podwyższenie z hantlami',
      tempo: '3-0-1-0',
      tip: '10 powtórzeń na każdą nogę. Cała stopa na skrzyni, najwyżej na wysokości kolana. Wstawaj siłą górnej nogi i nie odbijaj się dolną.',
      sets: work(3, 10, 90),
    },
    {
      exercise: 'Wiosłowanie hantlami na ławce skośnej',
      tempo: '2-0-1-1',
      tip: 'Klatka zostaje na oparciu, więc dół pleców odpoczywa po martwym ciągu. Ciągnij łokcie w stronę bioder.',
      sets: work(3, 10, 90),
    },
    {
      exercise: 'Wyciskanie klatki na maszynie',
      tempo: '3-0-1-0',
      tip: 'Uchwyty na wysokości środka klatki, łopatki przy oparciu, barki z dala od uszu.',
      sets: work(3, 12, 90),
    },
    {
      exercise: 'Odkopnięcie pośladkowe w klęku na wyciągu',
      tempo: '2-0-1-1',
      tip: '15 powtórzeń na każdą nogę, lekki ciężar. Ruch tylko w biodrze: zatrzymaj się, zanim zaczną się wyginać lędźwie.',
      sets: work(3, 15, 45),
    },
    {
      exercise: 'Deska boczna',
      tempo: 'izometria',
      tip: '30 sekund na stronę, obie strony to jedna seria. Łokieć pod barkiem, biodra wysoko, ciało w jednej linii.',
      sets: hold(2, 30, 60),
    },
  ],
};

// ============================================================
// PLANY
// ============================================================

export const TRAINING_PLANS: PlanSeed[] = [
  {
    name: 'FBW na start',
    level: TrainingLevel.Beginner,
    imageUrl: '/upload-data/1d7ea84b-8f97-4702-9d16-80f711038049.webp',
    description:
      'Trzy treningi całego ciała w tygodniu dla osób, które zaczynają ćwiczyć na siłowni albo wracają po przerwie. Dobieraj ciężar tak, żeby po serii zostały 2–3 powtórzenia w zapasie. Gdy zrobisz wszystkie serie z założoną liczbą powtórzeń, dołóż najmniejszy możliwy ciężar. Wybierz 8–12 tygodni, a w co szóstym zrób połowę serii.',
    days: [fbwA, REST_DAY, fbwB, REST_DAY, fbwC, REST_DAY, REST_DAY],
  },
  {
    name: 'Góra i dół: siła i masa',
    level: TrainingLevel.Intermediate,
    imageUrl: '/upload-data/829e3cc6-a10e-4229-8793-019ac035f15c.webp',
    description:
      'Cztery treningi w tygodniu dla osób, które znają podstawowe ćwiczenia i trenują od co najmniej pół roku. Każdy dzień otwiera jedno ciężkie ćwiczenie (5–6 powtórzeń), a reszta buduje masę. Zostaw 1–2 powtórzenia w zapasie i dokładaj ciężar, gdy zrobisz wszystkie serie. Wybierz 8–12 tygodni, a w co szóstym zrób połowę serii.',
    days: [upperA, lowerA, REST_DAY, upperB, lowerB, REST_DAY, REST_DAY],
  },
  {
    name: 'Push Pull Legs na masę',
    level: TrainingLevel.Advanced,
    imageUrl: '/upload-data/d7c7f6fb-24c4-4c9f-a359-a54b195652ef.webp',
    description:
      'Sześć treningów w tygodniu dla osób, które trenują od co najmniej dwóch lat i dobrze się regenerują. Każda partia pracuje dwa razy: treningi A i B mają inne ćwiczenia i inny akcent. W ćwiczeniach ze sztangą zostaw 1–2 powtórzenia w zapasie, w izolowanych 0–1. Co 5–6 tygodni zrób lżejszy tydzień z połową serii.',
    days: [pushA, pullA, legsA, pushB, pullB, legsB, REST_DAY],
  },
  {
    name: 'Dom z hantlami',
    level: TrainingLevel.Beginner,
    imageUrl: '/upload-data/4f2afa93-afbc-4c3c-8443-df949ae627fb.webp',
    description:
      'Całe ciało trzy razy w tygodniu bez siłowni. Potrzebujesz pary hantli, maty, krzesła i kanapy. Po serii zostaw 2–3 powtórzenia w zapasie. Gdy robi się za lekko, najpierw dołóż do 5 powtórzeń w serii, potem opuszczaj ciężar 4 sekundy, a na końcu weź cięższe hantle. Wybierz 8–12 tygodni, a w co szóstym zrób połowę serii.',
    days: [homeA, REST_DAY, homeB, REST_DAY, homeC, REST_DAY, REST_DAY],
  },
  {
    name: 'Mocne pośladki i nogi',
    level: TrainingLevel.Intermediate,
    imageUrl: '/upload-data/98e461ea-cfbc-41ae-ab5a-5c6c53df334c.webp',
    description:
      'Cztery treningi w tygodniu z naciskiem na pośladki i nogi, ale z pełną górą ciała. Hip thrust, przysiad i martwy ciąg rumuński mają osobne dni. Dla osób, które ćwiczą od kilku miesięcy i znają te ruchy. Zostaw 1–2 powtórzenia w zapasie i dokładaj ciężar, gdy zrobisz wszystkie serie. Wybierz 8–12 tygodni, a w co szóstym zrób połowę serii.',
    days: [glutesA, upperCore, REST_DAY, legsSquat, REST_DAY, glutesB, REST_DAY],
  },
];
