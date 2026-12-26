/**
 * Dodatkowe plany publiczne. Zasady i typy: training-plans.ts.
 *
 * Układ dni i objętość opierają się na zestawieniu
 * https://smartworkout.app/pl/plan-treningowy; opisy, wskazówki i dobór
 * ćwiczeń z naszej bazy są własne. Zakres powtórzeń ze źródła zamieniamy na
 * jeden cel (np. 8–12 → 10), bo tak działa pole `reps`.
 *
 * Grafiki są wspólne z szablonami z training-plans.ts: leżą już na serwerze.
 */
import { TrainingLevel } from '../../src/models/types/enums';
import {
  EIGHTY,
  EMPTY_BAR,
  HALF,
  REST_DAY,
  SIXTY,
  hold,
  warmUp,
  work,
  type PlanSeed,
  type SeriesSeed,
  type SetSeed,
  type TemplateSeed,
} from './training-plans';

const IMAGES = {
  backSquat: '/upload-data/ebb6d2f9-29b7-4046-956c-0f89696b1ea1.webp',
  backSquatWoman: '/upload-data/e3536ad1-714e-468c-b40b-6e40a91416db.webp',
  legPress: '/upload-data/091a44a5-e0f7-4cd4-ab62-fe3d562e7119.webp',
  pulldown: '/upload-data/3164d6de-0b39-4840-80bc-f2ff68e98f55.webp',
  cableRow: '/upload-data/b11ccec5-bde6-4dde-aaa0-301a7200855e.webp',
  cableFly: '/upload-data/353270c6-78dc-4bd5-ab51-98844ad7f4dd.webp',
  bench: '/upload-data/f9643a12-6a05-480a-81e8-901f9898725a.webp',
  overheadPress: '/upload-data/f52de986-c85d-4be5-90e3-819726243680.webp',
  deadlift: '/upload-data/902b2af2-89c4-45b0-b166-fc8a33b195f8.webp',
  romanianDeadlift: '/upload-data/e305ac77-8df5-41dd-8718-7871b7b2b608.webp',
  hipThrust: '/upload-data/1fc961f7-0a5a-4ad6-9318-d555dd4e134f.webp',
  dumbbellRow: '/upload-data/9b1b7930-2839-45cd-b1e6-3d812d995c6a.webp',
  pullUp: '/upload-data/2ef5815f-4cc4-46fe-8652-43fbd602e666.webp',
  lateralRaise: '/upload-data/aeca1737-6bca-4f9f-82e4-976fe1f2804c.webp',
  lunge: '/upload-data/28f7ec5f-915d-48ee-ba26-66fa5b7f7369.webp',
};

type Movement = Pick<SeriesSeed, 'exercise' | 'tempo' | 'tip'>;

const movement = (exercise: string, tempo: string, tip: string): Movement => ({ exercise, tempo, tip });

/** Ćwiczenie w treningu; `lead` staje na początku wskazówki, bo tylko jej pierwszą linię widać podczas treningu. */
const series = (item: Movement, sets: SetSeed[], lead?: string): SeriesSeed => ({
  ...item,
  tip: lead ? `${lead} ${item.tip}` : item.tip,
  sets,
});

/** Rozgrzewka przed ciężkim ćwiczeniem ze sztangą. */
const barbellRamp = [warmUp(10, EMPTY_BAR), warmUp(5, SIXTY), warmUp(3, EIGHTY, 90)];

// ============================================================
// ĆWICZENIA
// ============================================================

// Nogi i pośladki
const squat = movement('Pełny przysiad ze sztangą', '3-0-1-0', 'Wdech i napięty brzuch przed zejściem, kolana w linii palców, uda co najmniej równolegle do ziemi. Ograniczniki ustaw tuż pod najniższą pozycją.');
const legPress = movement('Wypychanie nóg na suwnicy 45°', '3-0-1-0', 'Schodź, dopóki pośladki i dół pleców leżą na oparciu. Pięty zostają na platformie, na górze nie blokuj kolan.');
const hackSled = movement('Przysiad hakenschmidta na suwnicy', '3-0-1-0', 'Plecy i biodra cały czas na oparciu, kolana w linii palców. Schodź, aż uda będą równolegle do platformy lub niżej.');
const hackMachine = movement('Przysiad hack na maszynie', '3-0-1-0', 'Plecy dociśnięte do oparcia, stopy na szerokość barków. Schodź powoli tak nisko, jak pozwalają pięty na platformie.');
const romanianBarbell = movement('Martwy ciąg rumuński ze sztangą', '3-1-1-0', 'Cofaj biodra, aż poczujesz rozciąganie z tyłu ud. Sztanga jedzie tuż przy nogach, kolana lekko ugięte, plecy proste.');
const romanianDumbbell = movement('Martwy ciąg rumuński z hantlami', '3-1-1-0', 'Kolana lekko ugięte i nieruchome. Cofaj biodra, hantle prowadź tuż przy nogach i zatrzymaj się, gdy poczujesz rozciąganie z tyłu ud.');
const deadlift = movement('Martwy ciąg ze sztangą', '2-1-1-0', 'Sztanga nad środkiem stopy, plecy proste. Napnij się, zanim oderwiesz ciężar, i odstawiaj go na ziemię. Przerwij, gdy plecy zaczną się zaokrąglać.');
const hipThrustBarbell = movement('Hip thrust ze sztangą', '2-0-1-1', 'Brzeg ławki pod łopatkami, gąbka na sztandze. Na górze sekunda napięcia, broda lekko do klatki, lędźwie się nie wyginają.');
const hipThrustSmith = movement('Hip thrust na maszynie smitha', '2-0-1-1', 'Brzeg ławki pod łopatkami, gąbka na sztandze. Pchaj piętami, aż tułów będzie równolegle do podłogi, i zatrzymaj na sekundę.');
const lunge = movement('Wykrok z hantlami', '2-0-1-0', 'Długi krok, tylne kolano schodzi tuż nad podłogę, przednia pięta zostaje na ziemi, tułów prosto.');
const legCurlSeated = movement('Uginanie nóg w siadzie na maszynie', '2-0-1-1', 'Uda mocno dociśnięte wałkiem, plecy przy oparciu. Ugnij nogi do końca i wracaj powoli.');
const legCurlLying = movement('Uginanie nóg w leżeniu na maszynie', '3-0-1-1', 'Wałek tuż nad piętami, biodra dociśnięte do ławki. Opuszczaj 3 sekundy.');
const legExtension = movement('Prostowanie nóg na maszynie', '2-0-1-1', 'Kolana w osi maszyny. Na górze sekunda napięcia, opuszczaj powoli i nie odkładaj ciężaru między powtórzeniami.');
const hipAbduction = movement('Odwodzenie bioder w siadzie na maszynie', '2-0-1-1', 'Rozsuwaj uda powoli i zatrzymaj na sekundę w najszerszej pozycji. Wracaj, nie odkładając ciężaru.');
const calfSeated = movement('Wspięcia na palce w siadzie na maszynie', '2-1-1-1', 'Sekunda w rozciągnięciu na dole, sekunda napięcia na górze. Bez sprężynowania.');

// Klatka i barki
const bench = movement('Wyciskanie sztangi na ławce płaskiej', '2-1-1-0', 'Łopatki ściągnięte, stopy mocno na ziemi, dotknij klatki bez odbijania. Zawsze z asekuracją albo w stojaku z ogranicznikami.');
const benchDumbbell = movement('Wyciskanie hantli na ławce', '3-0-1-0', 'Łopatki ściągnij i dociśnij do ławki, łokcie około 45° od tułowia. Opuszczaj hantle po bokach klatki.');
const inclineDumbbell = movement('Wyciskanie hantli na ławce skośnej', '3-0-1-0', 'Oparcie ustaw na około 30°. Opuszczaj hantle do wysokości górnej części klatki, łopatki cały czas na ławce.');
const chestMachine = movement('Wyciskanie klatki na maszynie', '2-1-1-0', 'Siedzisko ustaw tak, żeby uchwyty były na wysokości środka klatki. Łopatki przy oparciu, barki z dala od uszu.');
const cableFly = movement('Rozpiętki środkowe na wyciągu', '3-0-1-1', 'Łokcie lekko ugięte, ich kąt się nie zmienia. Złącz dłonie przed klatką, zatrzymaj na sekundę i wracaj powoli.');
const pecDeck = movement('Rozpiętki na maszynie butterfly', '3-0-1-1', 'Łokcie lekko ugięte, uchwyty na wysokości klatki. Z przodu sekunda napięcia, potem powolny powrót.');
const overheadBarbell = movement('Wyciskanie żołnierskie sztangi stojąc', '2-0-1-0', 'Brzuch i pośladki napięte, sztanga jedzie blisko twarzy i kończy nad środkiem stopy. Nie odchylaj się w lędźwiach.');
const overheadDumbbell = movement('Wyciskanie hantli nad głowę w siadzie', '2-0-1-0', 'Oparcie prawie pionowo, brzuch napięty. Opuszczaj hantle do wysokości uszu i wyciskaj prosto w górę.');
const overheadMachine = movement('Wyciskanie nad głowę na maszynie', '2-0-1-0', 'Uchwyty na starcie na wysokości barków, plecy przy oparciu. Wyciskaj bez unoszenia barków do uszu.');
const lateralDumbbell = movement('Unoszenie hantli bokiem', '2-0-1-1', 'Weź lekkie hantle. Unoś ręce do wysokości barków bez zamachu tułowiem i opuszczaj 2 sekundy.');
const lateralCable = movement('Unoszenie bokiem na wyciągu', '2-0-1-1', 'Prowadź ruch łokciami, do wysokości barków. Linki cały czas napięte, także na dole.');
const lateralMachine = movement('Unoszenie bokiem na maszynie', '2-0-1-1', 'Podkładki na ramionach tuż nad łokciami. Unoś łokcie do wysokości barków, barki trzymaj nisko.');
const rearDeltMachine = movement('Odwrotne rozpiętki w siadzie na maszynie', '2-0-1-1', 'Lekki ciężar. Prowadź łokcie szeroko do tyłu, zatrzymaj na sekundę, barki trzymaj nisko.');
const facePull = movement('Face pull stojąc na wyciągu (z liną)', '2-0-1-1', 'Ciągnij środek liny do twarzy, a jej końce w stronę uszu. Łokcie wysoko, lekko i dokładnie.');

// Plecy
const pullUp = movement('Podciąganie nachwytem', '2-0-1-0', 'Nie robisz 6 powtórzeń? Użyj gumy albo maszyny z asystą. Zaczynaj z pełnego zwisu, broda nad drążek.');
const chinUp = movement('Podciąganie podchwytem', '2-0-1-0', 'Nie robisz 6 powtórzeń? Użyj gumy albo maszyny z asystą. Chwyt na szerokość barków, zaczynaj z pełnego zwisu.');
const pulldown = movement('Ściąganie na wyciągu', '2-0-1-1', 'Chwyt trochę szerszy niż barki. Ściągaj łokcie w dół do żeber, a drążek do górnej części klatki. Nie bujaj tułowiem.');
const pulldownWide = movement('Ściąganie drążka szerokim chwytem na wyciągu', '2-0-1-1', 'Opuść barki, potem ściągaj łokcie do żeber. Drążek do górnej części klatki, na górze pełne rozciągnięcie.');
const pulldownNarrow = movement('Ściąganie drążka wąskim chwytem do przodu na wyciągu', '2-0-1-1', 'Prowadź łokcie w dół przed tułowiem, drążek do górnej części klatki. Na górze pozwól łopatkom się unieść.');
const rowBarbell = movement('Wiosłowanie sztangą w opadzie tułowia', '2-0-1-0', 'Tułów nisko i nieruchomo, plecy proste, brzuch napięty. Sztangę ciągnij do dolnych żeber, bez zarzucania biodrami.');
const rowCable = movement('Wiosłowanie na wyciągu w siadzie', '2-0-1-1', 'Najpierw ściągnij łopatki, potem prowadź łokcie wzdłuż żeber. Tułów stoi w miejscu, bez bujania.');
const rowTbar = movement('Wiosłowanie t-bar na maszynie', '2-0-1-1', 'Klatka zostaje na podkładce. Łokcie ciągnij za tułów, potem wróć do pełnego wyprostu rąk.');
const rowDumbbell = movement('Wiosłowanie hantla jednorącz w opadzie tułowia', '2-0-1-1', 'Wolną dłoń oprzyj na ławce, hantel prowadź do biodra. Tułów się nie skręca.');

// Ręce i brzuch
const curlDumbbell = movement('Uginanie ramion z hantlami', '2-0-1-0', 'Łokcie przy tułowiu i nieruchome. Jeśli musisz pomagać plecami, weź lżejsze hantle.');
const curlEz = movement('Uginanie ramion ze sztangą łamaną', '2-0-1-0', 'Łokcie przy żebrach, bez zarzucania biodrami. Na dole prostuj ręce prawie do końca.');
const curlIncline = movement('Uginanie ramion z hantlami na ławce skośnej wer. 2', '3-0-1-0', 'Ręce zwisają za tułowiem i tam zostają łokcie. Weź lżejsze hantle niż stojąc.');
const curlHammer = movement('Uginanie ramion chwytem młotkowym z hantlami', '2-0-1-0', 'Kciuki w górę przez cały ruch, łokcie nie wędrują do przodu.');
const curlMachine = movement('Uginanie ramion na maszynie', '2-0-1-1', 'Łokcie w osi maszyny, ramiona na podkładce. Opuszczaj powoli, prawie do wyprostu.');
const tricepsRope = movement('Prostowanie ramion na wyciągu (z liną)', '2-0-1-1', 'Łokcie przy żebrach. Na dole rozchyl końce liny i wyprostuj ręce do końca.');
const tricepsBar = movement('Prostowanie ramion na wyciągu (uchwyt v)', '2-0-1-1', 'Pracuje tylko łokieć, ramiona stoją przy tułowiu. Na dole pełny wyprost i sekunda napięcia.');
const tricepsOverhead = movement('Prostowanie ramion nad głową na wyciągu (z liną)', '3-0-1-0', 'Łokcie blisko głowy i nieruchome. Pozwól linie rozciągnąć triceps za głową, potem wyprostuj ręce.');
const tricepsMachine = movement('Prostowanie ramion na maszynie', '2-0-1-1', 'Łokcie na podkładce, barki nisko. Wyprostuj ręce do końca i wracaj powoli.');
const cableCrunch = movement('Spięcia brzucha na wyciągu w klęku', '2-0-1-1', 'Zwijaj plecy i prowadź żebra do miednicy, biodra stoją w miejscu. Nie ciągnij rękami.');
const machineCrunch = movement('Spięcia brzucha w siadzie na maszynie', '2-0-1-1', 'Zwijaj tułów brzuchem, nie rękami. Wracaj powoli i nie odkładaj ciężaru.');
const reverseCrunch = movement('Odwrotne spięcia brzucha', '2-0-1-1', 'Zwijaj miednicę w stronę żeber i odrywaj biodra od maty. Opuszczaj powoli, bez zamachu nogami.');
const plank = movement('Deska przodem', 'izometria', '30 sekund w każdej serii. Łokcie pod barkami, brzuch i pośladki napięte, biodra nie opadają. Gdy jest łatwo, wydłużaj o 5–10 sekund.');

// ============================================================
// PLAN 6: FBW 2 DNI (początkujący, siłownia)
// ============================================================

const fbwTwoA: TemplateSeed = {
  name: 'FBW 2 dni A',
  durationMinutes: 60,
  imageUrl: IMAGES.backSquat,
  description:
    'Całe ciało z przysiadem ze sztangą na początku. Zacznij od 5 minut roweru lub marszu i nie pomijaj serii rozgrzewkowych. Ciężar dobierz tak, żeby po każdej serii zostały 2–3 powtórzenia w zapasie.',
  exerciseSeries: [
    series(squat, [warmUp(10, EMPTY_BAR), warmUp(5, SIXTY), ...work(3, 8, 150)], 'Gdy zrobisz 3×8 z zapasem, następnym razem dołóż 2,5 kg.'),
    series(chestMachine, [warmUp(10, HALF), ...work(3, 10, 120)], 'Gdy zrobisz 3×10 z zapasem, dołóż ciężar.'),
    series(rowCable, work(3, 10, 120)),
    series(legCurlSeated, work(3, 12, 90)),
    series(rearDeltMachine, work(3, 15, 60)),
    series(curlDumbbell, work(2, 12, 60)),
  ],
};

const fbwTwoB: TemplateSeed = {
  name: 'FBW 2 dni B',
  durationMinutes: 60,
  imageUrl: IMAGES.legPress,
  description:
    'Drugie w tygodniu całe ciało: suwnica, hantle i ściąganie na wyciągu. Zrób je 2–3 dni po treningu A. Zacznij od 5 minut lekkiego cardio i zostaw 2–3 powtórzenia w zapasie w każdej serii.',
  exerciseSeries: [
    series(legPress, [warmUp(12, 'Sama platforma albo bardzo lekki ciężar'), ...work(3, 10, 120)], 'Gdy zrobisz 3×10 z zapasem, następnym razem dołóż ciężar.'),
    series(benchDumbbell, [warmUp(10, HALF), ...work(3, 10, 120)], 'Gdy zrobisz 3×10 z zapasem, weź cięższe hantle.'),
    series(pulldown, work(3, 10, 120)),
    series(romanianDumbbell, work(2, 10, 120)),
    series(overheadDumbbell, work(3, 10, 120)),
    series(tricepsRope, work(2, 12, 60)),
    series(plank, hold(2, 30, 60)),
  ],
};

// ============================================================
// PLAN 7: MASZYNY NA START (3 dni, początkujący)
// ============================================================

const machinesA: TemplateSeed = {
  name: 'Maszyny A: suwnica',
  durationMinutes: 55,
  imageUrl: IMAGES.legPress,
  description:
    'Całe ciało na maszynach, bez sztangi i hantli. Zacznij od 5 minut na rowerze i ustaw każdą maszynę pod swój wzrost: oś maszyny ma się pokrywać ze stawem, który pracuje. Zostaw 2–3 powtórzenia w zapasie.',
  exerciseSeries: [
    series(legPress, [warmUp(12, 'Sama platforma albo bardzo lekki ciężar'), ...work(3, 10, 120)], 'Gdy zrobisz 3×10 z zapasem, następnym razem dołóż ciężar.'),
    series(chestMachine, [warmUp(10, HALF), ...work(3, 10, 120)], 'Gdy zrobisz 3×10 z zapasem, dołóż ciężar.'),
    series(pulldown, work(3, 10, 120)),
    series(legCurlSeated, work(2, 12, 90)),
    series(lateralMachine, work(2, 15, 60)),
    series(machineCrunch, work(2, 12, 60)),
  ],
};

const machinesB: TemplateSeed = {
  name: 'Maszyny B: plecy i pośladki',
  durationMinutes: 55,
  imageUrl: IMAGES.cableRow,
  description:
    'Pośladki na maszynie Smitha, wiosłowanie na wyciągu i wyciskanie nad głowę. Zacznij od 5 minut marszu pod górę. Powtórzenia rób spokojnie i nie odkładaj ciężaru z hukiem: tak ćwiczysz kontrolę i chronisz stawy.',
  exerciseSeries: [
    series(hipThrustSmith, [warmUp(10, 'Sama sztanga maszyny'), ...work(3, 10, 120)], 'Gdy zrobisz 3×10 z zapasem, następnym razem dołóż ciężar.'),
    series(rowCable, [warmUp(10, HALF), ...work(3, 10, 120)], 'Gdy zrobisz 3×10 z zapasem, dołóż ciężar.'),
    series(legExtension, work(3, 12, 90)),
    series(overheadMachine, work(2, 10, 120)),
    series(hipAbduction, work(2, 15, 60)),
    series(curlMachine, work(2, 12, 60)),
  ],
};

const machinesC: TemplateSeed = {
  name: 'Maszyny C: nogi i klatka',
  durationMinutes: 50,
  imageUrl: IMAGES.cableFly,
  description:
    'Przysiad na maszynie, ściąganie wąskim chwytem i rozpiętki na wyciągu. Zacznij od 5 minut na orbitreku. Na wyciągu weź mniej, niż myślisz: liczy się pełny, płynny ruch, a nie liczba płytek na stosie.',
  exerciseSeries: [
    series(hackMachine, [warmUp(10, 'Pusta maszyna'), ...work(3, 10, 120)], 'Gdy zrobisz 3×10 z zapasem, następnym razem dołóż ciężar.'),
    series(pulldownNarrow, [warmUp(10, HALF), ...work(3, 10, 120)], 'Gdy zrobisz 3×10 z zapasem, dołóż ciężar.'),
    series(cableFly, work(3, 12, 75)),
    series(legCurlLying, work(2, 12, 90)),
    series(rearDeltMachine, work(2, 15, 60)),
    series(tricepsMachine, work(2, 12, 60)),
  ],
};

// ============================================================
// PLAN 8: SIŁA 5×5 (3 dni, początkujący, sztanga)
// ============================================================

const SQUAT_5X5 = 'Gdy zrobisz 5×5, następnym razem dołóż 2,5 kg.';

const strengthA: TemplateSeed = {
  name: '5×5 A: ławka i wiosłowanie',
  durationMinutes: 70,
  imageUrl: IMAGES.bench,
  description:
    'Przysiad, wyciskanie na ławce i wiosłowanie, wszystko po pięć serii i pięć powtórzeń. Zacznij lekko, nawet od samej sztangi: ciężar szybko urośnie. Jeśli nie zrobisz wszystkich powtórzeń, następnym razem powtórz ten sam ciężar.',
  exerciseSeries: [
    series(squat, [...barbellRamp, ...work(5, 5, 180)], SQUAT_5X5),
    series(bench, [warmUp(10, EMPTY_BAR), warmUp(5, SIXTY), ...work(5, 5, 180)], 'Gdy zrobisz 5×5, następnym razem dołóż 2,5 kg.'),
    series(rowBarbell, [warmUp(5, SIXTY), ...work(5, 5, 150)], 'Gdy zrobisz 5×5, następnym razem dołóż 2,5 kg.'),
  ],
};

const strengthB: TemplateSeed = {
  name: '5×5 B: martwy ciąg',
  durationMinutes: 60,
  imageUrl: IMAGES.deadlift,
  description:
    'Przysiad, wyciskanie żołnierskie i jedna ciężka seria martwego ciągu. Jedna wystarczy, bo nogi i plecy pracują już w przysiadach. Przed martwym ciągiem zrób spokojnie wszystkie serie rozgrzewkowe.',
  exerciseSeries: [
    series(squat, [...barbellRamp, ...work(5, 5, 180)], SQUAT_5X5),
    series(overheadBarbell, [warmUp(10, EMPTY_BAR), warmUp(5, SIXTY), ...work(5, 5, 180)], 'Gdy zrobisz 5×5, następnym razem dołóż 1–2,5 kg.'),
    series(deadlift, [warmUp(5, HALF), warmUp(3, EIGHTY, 120), ...work(1, 5, 180)], 'Gdy zrobisz 5 powtórzeń, następnym razem dołóż 5 kg.'),
  ],
};

const strengthC: TemplateSeed = {
  name: '5×5 C: ławka i podciąganie',
  durationMinutes: 65,
  imageUrl: IMAGES.backSquat,
  description:
    'Trzeci w tygodniu przysiad i drugie wyciskanie na ławce, a zamiast wiosłowania podciąganie podchwytem. Dół pleców odpoczywa po martwym ciągu. Odpoczywaj pełne 3 minuty: w treningu siły przerwa jest częścią planu.',
  exerciseSeries: [
    series(squat, [...barbellRamp, ...work(5, 5, 180)], SQUAT_5X5),
    series(bench, [warmUp(10, EMPTY_BAR), warmUp(5, SIXTY), ...work(5, 5, 180)], 'Gdy zrobisz 5×5, następnym razem dołóż 2,5 kg.'),
    series(chinUp, work(3, 6, 120)),
    series(plank, hold(3, 30, 60)),
  ],
};

// ============================================================
// PLAN 9: GÓRA, DÓŁ I CAŁE CIAŁO (3 dni, średniozaawansowany)
// ============================================================

const threeUpper: TemplateSeed = {
  name: 'Trzy dni: góra',
  durationMinutes: 75,
  imageUrl: IMAGES.bench,
  description:
    'Cała góra ciała: dwa ćwiczenia ze sztangą, dwa na barki i plecy, a na koniec klatka i ręce. Zostaw 2 powtórzenia w zapasie w ćwiczeniach ze sztangą i 1 na maszynach. Ostatnie dwa ćwiczenia możesz robić na zmianę, żeby skrócić trening.',
  exerciseSeries: [
    series(bench, [...barbellRamp, ...work(3, 8, 180)], 'Zapas 2 powtórzeń. Gdy zrobisz 3×8, następnym razem dołóż 2,5 kg.'),
    series(rowBarbell, [warmUp(8, SIXTY), ...work(3, 8, 150)], 'Zapas 2 powtórzeń. Gdy zrobisz 3×8, dołóż 2,5 kg.'),
    series(overheadDumbbell, work(3, 10, 120)),
    series(pulldownWide, work(3, 10, 120)),
    series(pecDeck, work(3, 12, 60)),
    series(tricepsBar, work(3, 12, 60)),
    series(curlDumbbell, work(3, 12, 60)),
  ],
};

const threeLower: TemplateSeed = {
  name: 'Trzy dni: dół',
  durationMinutes: 65,
  imageUrl: IMAGES.romanianDeadlift,
  description:
    'Przysiad i martwy ciąg rumuński, potem przód i tył uda na maszynach, łydki i brzuch. Zacznij od 5 minut roweru. Zostaw 2 powtórzenia w zapasie w pierwszych dwóch ćwiczeniach, bo nogi pracują jeszcze raz w treningu całego ciała.',
  exerciseSeries: [
    series(squat, [...barbellRamp, ...work(3, 8, 180)], 'Zapas 2 powtórzeń. Gdy zrobisz 3×8, następnym razem dołóż 2,5–5 kg.'),
    series(romanianBarbell, [warmUp(8, SIXTY), ...work(3, 10, 150)], 'Zapas 2 powtórzeń. Gdy zrobisz 3×10, dołóż ciężar.'),
    series(legCurlSeated, work(3, 12, 90)),
    series(legExtension, work(3, 12, 90)),
    series(calfSeated, work(3, 15, 60)),
    series(cableCrunch, work(2, 12, 60)),
  ],
};

const threeFull: TemplateSeed = {
  name: 'Trzy dni: całe ciało',
  durationMinutes: 75,
  imageUrl: IMAGES.hipThrust,
  description:
    'Drugi w tygodniu bodziec dla każdej partii, na innych ćwiczeniach niż wcześniej. Większość ruchów ma podparcie, więc dół pleców odpoczywa. Jeśli brakuje czasu, pomiń ostatnie ćwiczenie na ręce, a nie pierwsze na nogi.',
  exerciseSeries: [
    series(hackSled, [warmUp(10, HALF), warmUp(5, EIGHTY, 90), ...work(3, 10, 150)], 'Zapas 1–2 powtórzeń. Gdy zrobisz 3×10, następnym razem dołóż ciężar.'),
    series(inclineDumbbell, [warmUp(10, HALF), ...work(3, 10, 120)], 'Zapas 1–2 powtórzeń. Gdy zrobisz 3×10, weź cięższe hantle.'),
    series(rowDumbbell, work(3, 10, 90), '10 powtórzeń na każdą rękę.'),
    series(hipThrustBarbell, [warmUp(8, SIXTY), ...work(2, 10, 120)]),
    series(lateralDumbbell, work(3, 15, 60)),
    series(rearDeltMachine, work(3, 15, 60)),
    series(curlIncline, work(2, 12, 60)),
    series(tricepsOverhead, work(2, 12, 60)),
  ],
};

// ============================================================
// PLAN 10: PUSH PULL (4 dni, średniozaawansowany)
// ============================================================

const pushPullPushA: TemplateSeed = {
  name: 'Push Pull 4 dni: pchanie A',
  durationMinutes: 70,
  imageUrl: IMAGES.lateralRaise,
  description:
    'Wszystko, co pcha: przysiad, ławka, barki i triceps. Przód uda trenujesz razem z klatką, dlatego plan nie ma osobnego dnia nóg. Między przysiadem a ławką odpocznij spokojnie 3 minuty i zostaw 2 powtórzenia w zapasie.',
  exerciseSeries: [
    series(squat, [...barbellRamp, ...work(3, 8, 180)], 'Zapas 2 powtórzeń. Gdy zrobisz 3×8, następnym razem dołóż 2,5–5 kg.'),
    series(bench, [warmUp(10, EMPTY_BAR), warmUp(5, SIXTY), ...work(3, 8, 180)], 'Zapas 2 powtórzeń. Gdy zrobisz 3×8, następnym razem dołóż 2,5 kg.'),
    series(overheadDumbbell, work(3, 10, 120)),
    series(legExtension, work(3, 12, 90)),
    series(lateralDumbbell, work(3, 15, 60)),
    series(tricepsRope, work(3, 12, 60)),
  ],
};

const pushPullPullA: TemplateSeed = {
  name: 'Push Pull 4 dni: ciągnięcie A',
  durationMinutes: 60,
  imageUrl: IMAGES.pullUp,
  description:
    'Podciąganie i wiosłowanie, a do tego tył uda, tył barków, biceps i brzuch. Dzień po treningu pchania nogi dostają tylko lekką pracę na maszynie. Zostaw 1–2 powtórzenia w zapasie w ćwiczeniach na plecy.',
  exerciseSeries: [
    series(pullUp, [warmUp(5, 'Z gumą lub na maszynie z asystą, lekko'), ...work(3, 6, 150)], 'Gdy robisz 3×8, dołóż obciążenie.'),
    series(rowCable, [warmUp(10, HALF), ...work(3, 10, 120)], 'Gdy zrobisz 3×10, następnym razem dołóż ciężar.'),
    series(legCurlLying, work(3, 12, 90)),
    series(facePull, work(3, 15, 60)),
    series(curlEz, work(3, 10, 75)),
    series(cableCrunch, work(3, 12, 60)),
  ],
};

const pushPullPushB: TemplateSeed = {
  name: 'Push Pull 4 dni: pchanie B',
  durationMinutes: 60,
  imageUrl: IMAGES.cableFly,
  description:
    'Lżejszy dzień pchania z większą liczbą powtórzeń: suwnica, hantle na skosie i wyciągi. Na maszynach możesz podejść bliżej odmowy, zostaw 1 powtórzenie w zapasie. Trzymaj pełny zakres ruchu, szczególnie w rozciągnięciu.',
  exerciseSeries: [
    series(hackSled, [warmUp(10, HALF), warmUp(5, EIGHTY, 90), ...work(3, 10, 150)], 'Zapas 1–2 powtórzeń. Gdy zrobisz 3×10, następnym razem dołóż ciężar.'),
    series(inclineDumbbell, [warmUp(10, HALF), ...work(3, 10, 120)], 'Zapas 1–2 powtórzeń. Gdy zrobisz 3×10, weź cięższe hantle.'),
    series(cableFly, work(3, 12, 60)),
    series(lateralCable, work(3, 15, 60)),
    series(tricepsOverhead, work(3, 12, 60)),
    series(calfSeated, work(3, 15, 60)),
  ],
};

const pushPullPullB: TemplateSeed = {
  name: 'Push Pull 4 dni: ciągnięcie B',
  durationMinutes: 70,
  imageUrl: IMAGES.romanianDeadlift,
  description:
    'Martwy ciąg rumuński i hip thrust, potem plecy z podparciem, tył barków i biceps. Po nim zaplanuj dzień odpoczynku. Zacznij od 5 minut roweru i kilku skłonów z samą sztangą.',
  exerciseSeries: [
    series(romanianBarbell, [warmUp(8, HALF), warmUp(5, EIGHTY, 90), ...work(3, 8, 150)], 'Zapas 2 powtórzeń. Gdy zrobisz 3×8, następnym razem dołóż ciężar.'),
    series(hipThrustBarbell, [warmUp(8, SIXTY), ...work(3, 10, 120)], 'Gdy zrobisz 3×10, dołóż 2,5–5 kg.'),
    series(pulldownNarrow, work(3, 10, 120)),
    series(rowTbar, work(3, 10, 120)),
    series(legCurlSeated, work(3, 12, 90)),
    series(rearDeltMachine, work(2, 15, 60)),
    series(curlIncline, work(3, 10, 75)),
  ],
};

// ============================================================
// PLAN 11: PPL PLUS GÓRA I DÓŁ (5 dni, średniozaawansowany)
// ============================================================

const fiveUpper: TemplateSeed = {
  name: 'Pięć dni: góra na siłę',
  durationMinutes: 65,
  imageUrl: IMAGES.overheadPress,
  description:
    'Ciężki początek tygodnia: ławka, wiosłowanie i wyciskanie żołnierskie ze sztangą, a na koniec krótko ręce. Zrób wszystkie serie rozgrzewkowe i zostaw 2 powtórzenia w zapasie. Więcej serii na klatkę i plecy przyjdzie w treningach push i pull.',
  exerciseSeries: [
    series(bench, [...barbellRamp, ...work(3, 6, 180)], 'Zapas 2 powtórzeń. Gdy zrobisz 3×6, następnym razem dołóż 2,5 kg.'),
    series(rowBarbell, [warmUp(8, SIXTY), ...work(3, 8, 150)], 'Zapas 2 powtórzeń. Gdy zrobisz 3×8, dołóż 2,5 kg.'),
    series(overheadBarbell, [warmUp(5, SIXTY), ...work(3, 8, 150)], 'Zapas 2 powtórzeń. Gdy zrobisz 3×8, dołóż 1–2,5 kg.'),
    series(pulldownWide, work(3, 10, 120)),
    series(tricepsBar, work(2, 12, 60)),
    series(curlDumbbell, work(2, 12, 60)),
  ],
};

const fiveLower: TemplateSeed = {
  name: 'Pięć dni: dół na siłę',
  durationMinutes: 60,
  imageUrl: IMAGES.backSquatWoman,
  description:
    'Ciężki przysiad i martwy ciąg rumuński, a po nich krótka praca na maszynach, łydki i brzuch. Zacznij od 5 minut roweru, ustaw ograniczniki w stojaku i zostaw 2 powtórzenia w zapasie. Po tym treningu zaplanuj dzień wolny.',
  exerciseSeries: [
    series(squat, [...barbellRamp, ...work(3, 6, 180)], 'Zapas 2 powtórzeń. Gdy zrobisz 3×6, następnym razem dołóż 2,5–5 kg.'),
    series(romanianBarbell, [warmUp(8, SIXTY), ...work(3, 8, 150)], 'Zapas 2 powtórzeń. Gdy zrobisz 3×8, dołóż ciężar.'),
    series(legCurlSeated, work(3, 12, 90)),
    series(legExtension, work(2, 12, 90)),
    series(calfSeated, work(3, 12, 60)),
    series(cableCrunch, work(2, 12, 60)),
  ],
};

const fivePush: TemplateSeed = {
  name: 'Pięć dni: push',
  durationMinutes: 45,
  imageUrl: IMAGES.lateralRaise,
  description:
    'Krótszy trening klatki, barków i tricepsa na hantlach i maszynach. Główny akcent to boczny akton barków, którego wyciskania ze sztangą nie dopracowują. Na maszynach zostaw 1 powtórzenie w zapasie.',
  exerciseSeries: [
    series(inclineDumbbell, [warmUp(10, HALF), ...work(3, 10, 120)], 'Zapas 1–2 powtórzeń. Gdy zrobisz 3×10, weź cięższe hantle.'),
    series(chestMachine, work(2, 12, 120)),
    series(pecDeck, work(2, 15, 60)),
    series(lateralDumbbell, work(4, 15, 60)),
    series(tricepsOverhead, work(3, 12, 60)),
  ],
};

const fivePull: TemplateSeed = {
  name: 'Pięć dni: pull',
  durationMinutes: 50,
  imageUrl: IMAGES.dumbbellRow,
  description:
    'Podciąganie, wiosłowanie hantlem, tył barków i biceps. Dół pleców ma podparcie, więc odpoczywa przed treningiem nóg. Skup się na pełnym rozciągnięciu na początku każdego powtórzenia.',
  exerciseSeries: [
    series(pullUp, [warmUp(5, 'Z gumą lub na maszynie z asystą, lekko'), ...work(3, 6, 150)], 'Gdy robisz 3×8, dołóż obciążenie.'),
    series(rowDumbbell, work(3, 10, 90), '10 powtórzeń na każdą rękę.'),
    series(rearDeltMachine, work(3, 15, 60)),
    series(curlHammer, work(3, 12, 60)),
    series(reverseCrunch, work(3, 12, 60)),
  ],
};

const fiveLegs: TemplateSeed = {
  name: 'Pięć dni: nogi',
  durationMinutes: 50,
  imageUrl: IMAGES.lunge,
  description:
    'Drugi dzień nóg, tym razem na większą liczbę powtórzeń: suwnica, hip thrust i wykroki. Ciężar jest mniejszy niż w dniu siłowym, ale przerwy krótsze. Zacznij od 5 minut marszu pod górę, a dzień po treningu odpocznij.',
  exerciseSeries: [
    series(hackSled, [warmUp(10, HALF), warmUp(5, EIGHTY, 90), ...work(3, 10, 150)], 'Zapas 1–2 powtórzeń. Gdy zrobisz 3×10, następnym razem dołóż ciężar.'),
    series(hipThrustBarbell, [warmUp(8, SIXTY), ...work(3, 10, 120)], 'Gdy zrobisz 3×10, dołóż 2,5–5 kg.'),
    series(lunge, work(2, 10, 90), '10 powtórzeń na każdą nogę.'),
    series(legCurlLying, work(3, 12, 90)),
    series(calfSeated, work(2, 15, 60)),
  ],
};

// ============================================================
// PLANY
// ============================================================

export const MORE_TRAINING_PLANS: PlanSeed[] = [
  {
    name: 'FBW dwa razy w tygodniu',
    level: TrainingLevel.Beginner,
    imageUrl: IMAGES.backSquatWoman,
    description:
      'Dwa treningi całego ciała dla osób, które zaczynają i mają mało czasu. Każda większa partia pracuje dwa razy w tygodniu. Zostaw 2–3 powtórzenia w zapasie i dokładaj ciężar, gdy zrobisz wszystkie serie. Zachowaj 2–3 dni przerwy między treningami. Wybierz 8 tygodni.',
    days: [fbwTwoA, REST_DAY, REST_DAY, fbwTwoB, REST_DAY, REST_DAY, REST_DAY],
  },
  {
    name: 'Maszyny na start',
    level: TrainingLevel.Beginner,
    imageUrl: IMAGES.pulldown,
    description:
      'Trzy treningi całego ciała tylko na maszynach i wyciągach. Dobry wybór, jeśli wolne ciężary Cię stresują: maszyna prowadzi ruch, a Ty uczysz się napinać właściwe mięśnie. Zostaw 2–3 powtórzenia w zapasie i dokładaj najmniejszy możliwy ciężar. Wybierz 8 tygodni.',
    days: [machinesA, REST_DAY, machinesB, REST_DAY, machinesC, REST_DAY, REST_DAY],
  },
  {
    name: 'Siła 5×5',
    level: TrainingLevel.Beginner,
    imageUrl: IMAGES.overheadPress,
    description:
      'Trzy treningi ze sztangą dla osób, które znają technikę i chcą szybko zwiększyć siłę. Zacznij lekko i po każdym udanym treningu dokładaj 2,5 kg. Nie wyszło? Powtórz ten sam ciężar, a po trzech nieudanych próbach zdejmij 10%. Potrzebujesz stojaka z ogranicznikami. Wybierz 12 tygodni.',
    days: [strengthA, REST_DAY, strengthB, REST_DAY, strengthC, REST_DAY, REST_DAY],
  },
  {
    name: 'Góra, dół i całe ciało',
    level: TrainingLevel.Intermediate,
    imageUrl: IMAGES.dumbbellRow,
    description:
      'Trzy treningi w tygodniu dla osób, które ćwiczą od kilku miesięcy i chcą budować masę bez czwartego dnia na siłowni. Każda partia pracuje dwa razy, za każdym razem na innych ćwiczeniach. Zostaw 1–2 powtórzenia w zapasie. Wybierz 8 tygodni, a w ostatnim zrób połowę serii.',
    days: [threeUpper, REST_DAY, threeLower, REST_DAY, threeFull, REST_DAY, REST_DAY],
  },
  {
    name: 'Push Pull cztery dni',
    level: TrainingLevel.Intermediate,
    imageUrl: IMAGES.backSquat,
    description:
      'Dwa dni pchania i dwa dni ciągnięcia, bez osobnego dnia nóg: przód uda ćwiczysz z klatką, a tył uda i pośladki z plecami. Dla osób, które znają podstawowe ćwiczenia ze sztangą. Zostaw 1–2 powtórzenia w zapasie. Wybierz 8 tygodni, a w ostatnim zrób połowę serii.',
    days: [pushPullPushA, pushPullPullA, REST_DAY, pushPullPushB, REST_DAY, pushPullPullB, REST_DAY],
  },
  {
    name: 'Pięć dni: siła i objętość',
    level: TrainingLevel.Intermediate,
    imageUrl: IMAGES.pullUp,
    description:
      'Początek tygodnia to ciężka góra i dół, a po dniu przerwy push, pull i nogi na większą liczbę powtórzeń. Dla osób, które trenują od co najmniej roku i chcą ćwiczyć pięć razy w tygodniu. Zostaw 1–2 powtórzenia w zapasie. Wybierz 8 tygodni, a w ostatnim zrób połowę serii.',
    days: [fiveUpper, fiveLower, REST_DAY, fivePush, fivePull, fiveLegs, REST_DAY],
  },
];
