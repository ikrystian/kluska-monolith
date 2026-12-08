import type { RewardAvailability, RewardCategory, RewardTier } from '@/models/Reward';

/**
 * Nagrody za FitCoiny, które trafiają do sklepu grywalizacji. Zasiewa je
 * `scripts/seed-gamification-rewards.ts` (idempotentnie, po tytule), a potem
 * są zwykłymi dokumentami kolekcji `rewards` — admin może je zmieniać.
 *
 * Koszt rośnie z poziomem: brąz do 300, srebro do 1000, złoto do 3000,
 * platyna od 3000 FitCoins. Nagrody z ograniczoną pulą mają `maxRedemptions`.
 */
export interface RewardDefinition {
  title: string;
  description: string;
  category: RewardCategory;
  fitCoinCost: number;
  tier: RewardTier;
  availability: RewardAvailability;
  maxRedemptions?: number;
}

export const REWARD_CATALOG: RewardDefinition[] = [
  // Brąz
  {
    title: 'Zestaw naklejek Leniwa Kluska',
    description: 'Pięć naklejek z logo do bidonu, laptopa albo sprzętu na siłowni. Wysyłka pocztą.',
    category: 'physical',
    fitCoinCost: 120,
    tier: 'bronze',
    availability: 'always',
  },
  {
    title: 'Przepisy na szybkie posiłki (PDF)',
    description: 'Dziesięć przepisów na posiłki przed i po treningu, z gotowymi makro. Plik do pobrania.',
    category: 'digital',
    fitCoinCost: 220,
    tier: 'bronze',
    availability: 'always',
  },
  {
    title: 'Pakiet rozgrzewek (PDF)',
    description: 'Pięć rozgrzewek dla każdej partii ciała, z opisem i czasem trwania. Plik do pobrania.',
    category: 'digital',
    fitCoinCost: 260,
    tier: 'bronze',
    availability: 'always',
  },

  // Srebro
  {
    title: 'Opaska na rękę z logo',
    description: 'Elastyczna opaska na nadgarstek, która nie zsuwa się podczas serii.',
    category: 'physical',
    fitCoinCost: 300,
    tier: 'bronze',
    availability: 'always',
  },
  {
    title: 'Ręcznik treningowy',
    description: 'Szybkoschnący ręcznik z mikrofibry z haftowanym logo. Wysyłka pocztą.',
    category: 'physical',
    fitCoinCost: 350,
    tier: 'silver',
    availability: 'always',
  },
  {
    title: 'Shaker 700 ml z logo',
    description: 'Shaker z siatką do mieszania odżywek, z logo Leniwej Kluski. Wysyłka pocztą.',
    category: 'physical',
    fitCoinCost: 450,
    tier: 'silver',
    availability: 'always',
  },
  {
    title: 'Konsultacja techniki na wideo',
    description: 'Trener analizuje nagranie trzech Twoich ćwiczeń i wysyła krótki komentarz z poprawkami.',
    category: 'experience',
    fitCoinCost: 700,
    tier: 'silver',
    availability: 'always',
  },
  {
    title: 'Dzień w partnerskiej siłowni',
    description: 'Jednorazowe wejście na siłownię z sieci partnerów Leniwej Kluski. Ważne 60 dni od odbioru.',
    category: 'experience',
    fitCoinCost: 800,
    tier: 'silver',
    availability: 'limited',
    maxRedemptions: 40,
  },
  {
    title: 'Ośmiotygodniowy plan od trenera',
    description: 'Plan treningowy przygotowany przez trenera pod Twój cel, z korektą po dwóch tygodniach.',
    category: 'digital',
    fitCoinCost: 900,
    tier: 'silver',
    availability: 'always',
  },
  {
    title: 'Torba sportowa',
    description: 'Torba z przegrodą na buty i kieszenią na bidon, w kolorze czarnym z białym logo. Wysyłka pocztą.',
    category: 'physical',
    fitCoinCost: 950,
    tier: 'silver',
    availability: 'always',
  },

  // Złoto
  {
    title: 'Pół godziny z dietetykiem',
    description: 'Rozmowa online o diecie, nawykach i celach, z krótkim podsumowaniem po spotkaniu.',
    category: 'experience',
    fitCoinCost: 1500,
    tier: 'gold',
    availability: 'always',
  },
  {
    title: 'Bluza #leniwakluska',
    description: 'Bluza z kapturem w wybranym kolorze z oferty sklepu. Wysyłka pocztą, rozmiar wybierasz przy odbiorze.',
    category: 'physical',
    fitCoinCost: 2000,
    tier: 'gold',
    availability: 'limited',
    maxRedemptions: 30,
  },
  {
    title: 'Analiza składu ciała',
    description: 'Pomiar składu ciała w partnerskim gabinecie z omówieniem wyniku przez trenera.',
    category: 'experience',
    fitCoinCost: 2500,
    tier: 'gold',
    availability: 'limited',
    maxRedemptions: 20,
  },

  // Platyna
  {
    title: 'Sesja zdjęciowa sylwetki',
    description: 'Dwugodzinna sesja z fotografem w studiu partnerskim, z dziesięcioma obrobionymi zdjęciami.',
    category: 'experience',
    fitCoinCost: 4000,
    tier: 'platinum',
    availability: 'limited',
    maxRedemptions: 5,
  },
  {
    title: 'Miesiąc z trenerem personalnym',
    description: 'Cztery indywidualne treningi online i stały plan od trenera przez 30 dni.',
    category: 'experience',
    fitCoinCost: 5000,
    tier: 'platinum',
    availability: 'limited',
    maxRedemptions: 10,
  },
];
