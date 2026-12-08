/**
 * Katalog zwierzaka: gatunki i przedmioty sklepu. Żyje w kodzie (jak katalog
 * osiągnięć), więc ceny i efekty zmienia się jednym commitem, bez migracji.
 * Grafiki SVG po stronie aplikacji są dopasowane po `key`.
 */

export const PET_SPECIES = ['hamster', 'fox', 'bear', 'deer', 'anteater'] as const;
export type PetSpecies = (typeof PET_SPECIES)[number];

export const SPECIES_META: Record<PetSpecies, { name: string; description: string }> = {
  hamster: { name: 'Chomik', description: 'Mały sprinter. Kocha bieżnię i przekąski.' },
  fox: { name: 'Lis', description: 'Zwinny i ciekawski. Zawsze gotowy na przebieżkę.' },
  bear: { name: 'Niedźwiadek', description: 'Spokojny siłacz. Lubi ciężary i drzemki.' },
  deer: { name: 'Sarenka', description: 'Lekka i skoczna. Uwielbia leśne ścieżki i długie wybiegania.' },
  anteater: { name: 'Mrówkojad', description: 'Wytrwały długodystansowiec. Wszędzie wetknie swój długi nos.' },
};

export const PET_ITEM_CATEGORIES = ['food', 'toy', 'clothes', 'decor'] as const;
export type PetItemCategory = (typeof PET_ITEM_CATEGORIES)[number];

export const PET_SLOTS = ['head', 'eyes', 'back', 'wrists', 'feet'] as const;
export type PetSlot = (typeof PET_SLOTS)[number];

export interface PetItem {
  key: string;
  category: PetItemCategory;
  name: string;
  description: string;
  price: number;
  /** Jedzenie: ile sytości dodaje (0–100). */
  hunger?: number;
  /** Jedzenie i zabawki: ile radości dodaje. */
  joy?: number;
  /** Jedzenie: przez tyle godzin po posiłku sytość nie spada („syci na dłużej”). */
  holdHours?: number;
  /** Odżywki: tymczasowy połysk futerka przez tyle godzin. */
  shineHours?: number;
  /** Ubranka: miejsce na zwierzaku. */
  slot?: PetSlot;
  /** Wystrój: tło pokoju albo mebel. */
  decor?: 'background' | 'furniture';
}

/** Tło, które każdy ma od początku. */
export const DEFAULT_BACKGROUND = 'bg_room';

/** Najdroższy przedmiot, jaki może wypaść ze skrzyni — droższe trzeba kupić. */
export const CHEST_MAX_ITEM_PRICE = 1500;

/**
 * Jedzenie zostaje tanie, bo to codzienny wydatek. Przedmioty trwałe (zabawki,
 * ubranka, wystrój) drożeją wykładniczo — w każdej kategorii kolejny kosztuje
 * ok. 2–3× więcej. Przy ~1000 FitCoins tygodniowo najtańsze są w zasięgu po
 * kilku dniach, a podstawowy komplet (~107 tys.) to cel na 2–3 lata.
 *
 * Nad nim jest półka premium: po 10 najdroższych pozycji w każdej kategorii.
 * Tam ceny rosną już łagodnie (ok. 1,2× na pozycję) — to cele dla wytrwałych,
 * nie komplet do zebrania.
 */
export const PET_ITEMS: PetItem[] = [
  // Jedzenie i suplementy
  { key: 'food_kibble', category: 'food', name: 'Karma', description: 'Podstawowa miska chrupek.', price: 15, hunger: 25 },
  { key: 'food_apple', category: 'food', name: 'Jabłko', description: 'Chrupiąca, zdrowa przekąska.', price: 25, hunger: 30, joy: 5, holdHours: 3 },
  { key: 'food_veggies', category: 'food', name: 'Miska warzyw', description: 'Syci na pół dnia.', price: 45, hunger: 50, holdHours: 12 },
  { key: 'food_chicken_rice', category: 'food', name: 'Kurczak z ryżem', description: 'Klasyk. Pełny brzuszek na całą dobę.', price: 70, hunger: 85, holdHours: 24 },
  { key: 'food_energy_bar', category: 'food', name: 'Baton energetyczny', description: 'Mało syci, za to poprawia humor.', price: 40, hunger: 15, joy: 25 },
  { key: 'food_protein_shake', category: 'food', name: 'Odżywka białkowa', description: 'Futerko lśni przez całą dobę.', price: 120, hunger: 40, joy: 15, holdHours: 6, shineHours: 24 },
  { key: 'food_oatmeal', category: 'food', name: 'Owsianka z owocami', description: 'Ciepła miska na dobry początek dnia.', price: 150, hunger: 60, joy: 10, holdHours: 14 },
  { key: 'food_smoothie', category: 'food', name: 'Koktajl owocowy', description: 'Słodki zastrzyk dobrego humoru.', price: 180, hunger: 35, joy: 30, holdHours: 6 },
  { key: 'food_salmon', category: 'food', name: 'Łosoś z warzywami', description: 'Zdrowe tłuszcze i pełny brzuszek na długo.', price: 220, hunger: 90, joy: 10, holdHours: 30 },
  { key: 'food_pancakes', category: 'food', name: 'Naleśniki proteinowe', description: 'Puszysty stos z syropem.', price: 260, hunger: 70, joy: 35, holdHours: 12 },
  { key: 'food_sushi', category: 'food', name: 'Zestaw sushi', description: 'Elegancka kolacja po treningu.', price: 320, hunger: 80, joy: 30, holdHours: 24 },
  { key: 'food_steak', category: 'food', name: 'Stek z batatami', description: 'Porcja dla prawdziwego siłacza.', price: 380, hunger: 100, joy: 15, holdHours: 36 },
  { key: 'food_acai', category: 'food', name: 'Miska açaí', description: 'Superowoce, po których futerko lśni.', price: 450, hunger: 50, joy: 30, holdHours: 10, shineHours: 36 },
  { key: 'food_pizza', category: 'food', name: 'Pizza po treningu', description: 'Zasłużona nagroda. Cała dla pupila.', price: 550, hunger: 100, joy: 50, holdHours: 24 },
  { key: 'food_cake', category: 'food', name: 'Tort urodzinowy', description: 'Świętujemy! Radość murowana.', price: 700, hunger: 60, joy: 80, holdHours: 12, shineHours: 24 },
  { key: 'food_feast', category: 'food', name: 'Uczta mistrza', description: 'Wszystko, co najlepsze, pod srebrną pokrywą.', price: 900, hunger: 100, joy: 60, holdHours: 48, shineHours: 48 },

  // Zabawki
  { key: 'toy_ball', category: 'toy', name: 'Piłka', description: 'Rzuć, a przyniesie. Może.', price: 150, joy: 20 },
  { key: 'toy_chew', category: 'toy', name: 'Gryzak', description: 'Do gryzienia zamiast kapci.', price: 300, joy: 20 },
  { key: 'toy_rope', category: 'toy', name: 'Lina', description: 'Przeciąganie liny na całego.', price: 600, joy: 25 },
  { key: 'toy_frisbee', category: 'toy', name: 'Frisbee', description: 'Wysokie loty i efektowne chwyty.', price: 1500, joy: 30 },
  { key: 'toy_dumbbells', category: 'toy', name: 'Mini-hantle', description: 'Trening biceps dla pupila.', price: 4000, joy: 35 },
  { key: 'toy_treadmill', category: 'toy', name: 'Bieżnia', description: 'Szybkie nóżki, wielka frajda.', price: 10000, joy: 40 },
  { key: 'toy_plush', category: 'toy', name: 'Pluszowy miś', description: 'Do tarmoszenia i przytulania.', price: 12000, joy: 42 },
  { key: 'toy_basketball', category: 'toy', name: 'Piłka do kosza', description: 'Kozłowanie i podbijanie bez końca.', price: 15000, joy: 45 },
  { key: 'toy_jump_rope', category: 'toy', name: 'Skakanka', description: 'Sto podskoków i ani jednej skuchy.', price: 18000, joy: 48 },
  { key: 'toy_kettlebell', category: 'toy', name: 'Kettlebell', description: 'Mały odważnik, wielka moc.', price: 22000, joy: 50 },
  { key: 'toy_hula_hoop', category: 'toy', name: 'Hula-hoop', description: 'Kręci się, kręci i nie spada.', price: 27000, joy: 53 },
  { key: 'toy_skateboard', category: 'toy', name: 'Deskorolka', description: 'Pierwsze triki i pierwsze wywrotki.', price: 33000, joy: 56 },
  { key: 'toy_punching_bag', category: 'toy', name: 'Worek treningowy', description: 'Lewy prosty, prawy sierpowy.', price: 40000, joy: 60 },
  { key: 'toy_trampoline', category: 'toy', name: 'Trampolina', description: 'Skoki prawie pod sufit.', price: 50000, joy: 65 },
  { key: 'toy_barbell', category: 'toy', name: 'Sztanga olimpijska', description: 'Prawdziwy sprzęt w wersji mini.', price: 62000, joy: 70 },
  { key: 'toy_golden_ball', category: 'toy', name: 'Złota piłka', description: 'Trofeum, którym można się bawić.', price: 75000, joy: 80 },

  // Ubranka i akcesoria
  { key: 'wear_wristbands', category: 'clothes', name: 'Frotki', description: 'Na łapki, w stylu retro.', price: 200, slot: 'wrists' },
  { key: 'wear_headband', category: 'clothes', name: 'Opaska', description: 'Pot nie zalewa oczu.', price: 500, slot: 'head' },
  { key: 'wear_cap', category: 'clothes', name: 'Czapka z daszkiem', description: 'Sportowa klasyka.', price: 1200, slot: 'head' },
  { key: 'wear_sunglasses', category: 'clothes', name: 'Okulary przeciwsłoneczne', description: 'Luz i blask.', price: 3000, slot: 'eyes' },
  { key: 'wear_sneakers', category: 'clothes', name: 'Sportowe buty', description: 'Amortyzacja na każdy dystans.', price: 8000, slot: 'feet' },
  { key: 'wear_cape', category: 'clothes', name: 'Peleryna superbohatera', description: 'Dla tych, co nie odpuszczają.', price: 20000, slot: 'back' },
  { key: 'wear_watch', category: 'clothes', name: 'Zegarek sportowy', description: 'Liczy każdy krok i każde tętno.', price: 24000, slot: 'wrists' },
  { key: 'wear_headphones', category: 'clothes', name: 'Słuchawki', description: 'Playlista do treningu zawsze pod łapką.', price: 28000, slot: 'head' },
  { key: 'wear_backpack', category: 'clothes', name: 'Plecak biegowy', description: 'Mieści wodę i przekąskę na długą trasę.', price: 33000, slot: 'back' },
  { key: 'wear_ski_goggles', category: 'clothes', name: 'Gogle narciarskie', description: 'Na stok i na zamieć.', price: 39000, slot: 'eyes' },
  { key: 'wear_football_boots', category: 'clothes', name: 'Korki piłkarskie', description: 'Przyczepność na każdej murawie.', price: 46000, slot: 'feet' },
  { key: 'wear_boxing_gloves', category: 'clothes', name: 'Rękawice bokserskie', description: 'Garda wysoko, łapki gotowe.', price: 55000, slot: 'wrists' },
  { key: 'wear_star_glasses', category: 'clothes', name: 'Okulary gwiazdy', description: 'Sława zobowiązuje.', price: 65000, slot: 'eyes' },
  { key: 'wear_wings', category: 'clothes', name: 'Skrzydła', description: 'Po takim treningu można latać.', price: 78000, slot: 'back' },
  { key: 'wear_gold_sneakers', category: 'clothes', name: 'Złote buty', description: 'Nagroda dla króla strzelców.', price: 90000, slot: 'feet' },
  { key: 'wear_crown', category: 'clothes', name: 'Korona mistrza', description: 'Dla niekwestionowanego czempiona.', price: 100000, slot: 'head' },

  // Wystrój otoczenia
  { key: DEFAULT_BACKGROUND, category: 'decor', name: 'Sala siłowni', description: 'Sztanga na stojaku i pomost. Tu się wszystko zaczyna.', price: 0, decor: 'background' },
  { key: 'bg_gym', category: 'decor', name: 'Siłownia', description: 'Lustra, guma na podłodze, stojak z hantlami.', price: 5000, decor: 'background' },
  { key: 'bg_forest', category: 'decor', name: 'Leśna polana', description: 'Miękka ścieżka do biegania.', price: 12000, decor: 'background' },
  { key: 'bg_beach', category: 'decor', name: 'Tropikalna plaża', description: 'Palmy, piasek i szum fal.', price: 30000, decor: 'background' },
  { key: 'decor_plant', category: 'decor', name: 'Roślina', description: 'Trochę zieleni w kącie.', price: 250, decor: 'furniture' },
  { key: 'decor_poster', category: 'decor', name: 'Plakat motywacyjny', description: '„Jeszcze jedna seria.”', price: 700, decor: 'furniture' },
  { key: 'decor_bed', category: 'decor', name: 'Legowisko', description: 'Miękkie miejsce na regenerację.', price: 2500, decor: 'furniture' },
  { key: 'decor_trophy', category: 'decor', name: 'Półka z pucharami', description: 'Na przyszłe zwycięstwa.', price: 7500, decor: 'furniture' },
  { key: 'decor_rug', category: 'decor', name: 'Puszysty dywan', description: 'Miękko pod łapkami.', price: 35000, decor: 'furniture' },
  { key: 'decor_boombox', category: 'decor', name: 'Boombox', description: 'Muzyka, przy której seria sama się robi.', price: 40000, decor: 'furniture' },
  { key: 'decor_disco', category: 'decor', name: 'Kula dyskotekowa', description: 'Każdy trening zamienia w imprezę.', price: 46000, decor: 'furniture' },
  { key: 'decor_lights', category: 'decor', name: 'Girlanda lampek', description: 'Kolorowe światełka nad głową.', price: 53000, decor: 'furniture' },
  { key: 'bg_mountain', category: 'decor', name: 'Górski szczyt', description: 'Ponad chmurami, z widokiem na cały świat.', price: 62000, decor: 'background' },
  { key: 'decor_torch', category: 'decor', name: 'Znicz olimpijski', description: 'Ogień, który nigdy nie gaśnie.', price: 72000, decor: 'furniture' },
  { key: 'bg_stadium', category: 'decor', name: 'Stadion', description: 'Bieżnia, trybuny i tłum kibiców.', price: 85000, decor: 'background' },
  { key: 'decor_podium', category: 'decor', name: 'Podium zwycięzców', description: 'Najwyższy stopień czeka na pupila.', price: 100000, decor: 'furniture' },
  { key: 'bg_rooftop', category: 'decor', name: 'Dach nad miastem', description: 'Nocny trening z widokiem na światła miasta.', price: 120000, decor: 'background' },
  { key: 'bg_space', category: 'decor', name: 'Baza na Księżycu', description: 'Trening w niskiej grawitacji, z widokiem na Ziemię.', price: 150000, decor: 'background' },
];

const ITEM_BY_KEY = new Map(PET_ITEMS.map(item => [item.key, item]));

export function getPetItem(key: string): PetItem | undefined {
  return ITEM_BY_KEY.get(key);
}

export function isPetSpecies(value: unknown): value is PetSpecies {
  return typeof value === 'string' && (PET_SPECIES as readonly string[]).includes(value);
}
