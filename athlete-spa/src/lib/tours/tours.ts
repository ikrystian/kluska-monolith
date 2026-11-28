import { t } from '@/i18n';
import type { TourDef } from './types';

/**
 * First-run tours, one per screen. Each explains only what is not obvious from
 * the screen itself: what a colour or ring means, what a tap leads to, where a
 * less visible action hides. Keep steps short; a tour is read standing in a gym.
 *
 * Steps point at `data-tour="…"` attributes in the screens. A step whose
 * element is missing is skipped, so the list can cover states (a trainer's
 * plan, a connected Strava) that only some accounts have.
 */

const at = (path: string) => (pathname: string) => pathname === path;

export const TOURS: TourDef[] = [
  {
    id: 'dashboard',
    version: 1,
    match: at('/athlete/dashboard'),
    steps: [
      {
        title: t('Witaj w Leniwej Klusce'),
        body: t('W pół minuty pokażemy Ci, co gdzie jest. Każdy nowy ekran przedstawi się sam przy pierwszym wejściu, a wskazówki wyłączysz w Ustawieniach.'),
      },
      {
        target: 'week-strip',
        title: t('Twój tydzień'),
        body: t('Limonkowe kółko to zrobiony trening, pomarańczowa obwódka to zaplanowany. Dotknij paska, aby otworzyć kalendarz.'),
      },
      {
        target: 'today-hero',
        title: t('Najbliższy krok'),
        body: t('Ta karta zawsze podpowiada, co teraz: zaplanowany trening, sesję w toku albo szybki start nowej.'),
      },
      {
        target: 'dashboard-daily-goals',
        title: t('Cele dnia'),
        body: t('Trening, jedzenie i nawyki w jednym miejscu. Pierścienie wypełniają się w ciągu dnia, a dotknięcie wiersza przenosi do szczegółów.'),
      },
      {
        target: 'tab-bar',
        title: t('Główne zakładki'),
        body: t('Dziś, Trening, Dieta, Ekipa i Twój profil są zawsze pod kciukiem. Wszystkie pozostałe ekrany i wyszukiwarkę znajdziesz w <strong>Menu</strong>.'),
      },
      {
        target: 'quick-add',
        title: t('Szybkie dodawanie'),
        body: t('Plus zapisuje to, co robisz najczęściej: trening, bieg, posiłek, wagę, pomiary albo nowy cel. Dzisiejsze nawyki odhaczysz tam jednym tapnięciem. Działa z każdego ekranu.'),
      },
      {
        target: 'header-actions',
        title: t('Powiadomienia, czat, ustawienia'),
        body: t('Dzwonek zbiera nowości, dymek otwiera rozmowy, a zębatka prowadzi do ustawień aplikacji.'),
      },
      {
        target: 'dashboard-customize',
        title: t('Ułóż ekran po swojemu'),
        body: t('Zmień kolejność sekcji albo ukryj te, z których nie korzystasz. Układ zapisuje się na tym urządzeniu.'),
      },
    ],
  },
  {
    id: 'log',
    version: 1,
    // The session itself (`?logId=`) is not interrupted: its elements are absent, so nothing starts.
    match: (pathname, search) => pathname === '/athlete/log' && !search.has('logId'),
    steps: [
      {
        target: 'log-quick-start',
        title: t('Zacznij od razu'),
        body: t('Pusty trening budujesz w trakcie, dodając ćwiczenia po kolei. Bieg uruchamia zapis trasy z GPS.'),
      },
      {
        target: 'log-recovery',
        title: t('Regeneracja mięśni'),
        body: t('Mapa liczona z Twoich ostatnich treningów: pokazuje, które partie jeszcze odpoczywają, a które są gotowe na kolejny bodziec.'),
      },
      {
        target: 'log-recent',
        title: t('Powtórz trening'),
        body: t('Dotknij karty, aby podejrzeć ćwiczenia z poprzedniej sesji i uruchomić ją jeszcze raz.'),
      },
      {
        target: 'log-templates',
        title: t('Szablony'),
        body: t('Gotowe treningi do uruchomienia jednym dotknięciem. Własne stworzysz i poprawisz w <strong>Zarządzaj</strong>.'),
      },
      {
        target: 'log-plans',
        title: t('Plany'),
        body: t('Programy rozpisane na tygodnie, także te od trenera. Otwórz plan, aby zobaczyć kolejne treningi.'),
      },
    ],
  },
  {
    id: 'diet',
    version: 1,
    match: at('/athlete/diet'),
    steps: [
      {
        target: 'diet-hero',
        title: t('Twój jadłospis'),
        body: t('Tu mieszka plan diety od trenera, rozpisany na dni i posiłki. Bez planu też skorzystasz z przepisów i dzienniczka.'),
      },
      {
        target: 'diet-diary',
        title: t('Dzisiejszy bilans'),
        body: t('Kalorie zjedzone dziś na tle celu. Dotknij, aby otworzyć dzienniczek i dopisać posiłek.'),
      },
      {
        target: 'diet-days',
        title: t('Dni planu'),
        body: t('Przełączaj dni, aby zobaczyć ich posiłki. Zjedzony posiłek dodasz do dzienniczka przyciskiem na jego karcie.'),
      },
      {
        target: 'diet-recipes',
        title: t('Przepisy'),
        body: t('Dania z policzonymi kaloriami i makro. Plus na kafelku dodaje danie do Twojego jadłospisu.'),
      },
    ],
  },
  {
    id: 'nutrition',
    version: 2,
    match: at('/athlete/nutrition'),
    steps: [
      {
        target: 'nutrition-day',
        title: t('Tydzień na jednym pasku'),
        body: t('Dotknij dnia, żeby go otworzyć — także wczorajszy albo jutrzejszy. Obręcz wokół daty pokazuje, ile celu wtedy zjedzono, a strzałki przewijają tygodnie.'),
      },
      {
        target: 'nutrition-summary',
        title: t('Bilans dnia'),
        body: t('Ile kalorii zostało do celu oraz jak idzie białko, węglowodany i tłuszcz. Dotknij celu, żeby go ustawić lub zmienić — możemy też policzyć go z Twoich danych.'),
      },
      {
        target: 'nutrition-meal',
        title: t('Posiłki'),
        body: t('Plus otwiera wyszukiwarkę, skaner kodów i szybki wpis samych kalorii — dodasz kilka rzeczy pod rząd. Dotknij wpisu, żeby zmienić ilość, przenieść go albo usunąć. Pusty posiłek skopiujesz z poprzedniego dnia.'),
      },
    ],
  },
  {
    id: 'social',
    version: 1,
    match: at('/athlete/social'),
    steps: [
      {
        target: 'social-tabs',
        title: t('Trzy widoki ekipy'),
        body: t('<strong>Znajomi</strong> to treningi, biegi i statusy osób, które znasz. <strong>Odkrywaj</strong> pokazuje zdjęcia społeczności, a w <strong>Ludziach</strong> czekają zaproszenia i osoby z okolicy.'),
      },
      {
        target: 'social-composer',
        title: t('Daj znać, co u Ciebie'),
        body: t('Krótki status trafia do znajomych razem z Twoimi treningami i celami.'),
      },
    ],
  },
  {
    id: 'menu',
    version: 1,
    match: at('/athlete/menu'),
    steps: [
      {
        target: 'menu-search',
        title: t('Szukaj zamiast przewijać'),
        body: t('Wpisz nazwę ekranu albo to, co chcesz zrobić, np. „waga”, „strava” czy „motyw”, a przejdziesz tam od razu.'),
      },
      {
        target: 'menu-shortcuts',
        title: t('Szybki dostęp'),
        body: t('Ekrany, które ostatnio otwierasz, zawsze na górze. Lista dopasowuje się do Ciebie z czasem.'),
      },
      {
        target: 'menu-directory',
        title: t('Wszystkie ekrany'),
        body: t('Reszta aplikacji pogrupowana tematycznie, zawsze w tej samej kolejności. Konto, ustawienia i motyw znajdziesz na samym dole.'),
      },
    ],
  },
  {
    id: 'you',
    version: 1,
    match: at('/athlete/you'),
    steps: [
      {
        target: 'you-hero',
        title: t('Twoja wizytówka'),
        body: t('Zdjęcie, poziom i najważniejsze liczby. Pasek pod poziomem pokazuje, ile XP brakuje do kolejnego.'),
      },
      {
        target: 'you-profile',
        title: t('Twój profil'),
        body: t('W tym miejscu sprawdzisz podsumowanie, zaktualizujesz dane profilu i ulubione siłownie.'),
      },
    ],
  },
  {
    id: 'settings',
    version: 1,
    match: at('/athlete/settings'),
    steps: [
      {
        title: t('Ustawienia aplikacji'),
        body: t('Dostosuj motyw, dźwięki przerw, powiadomienia, pobierz dane offline oraz połącz konto ze Stravą, Spotify i Google Health.'),
      },
    ],
  },
  {
    id: 'workouts',
    version: 1,
    match: at('/athlete/workouts'),
    steps: [
      {
        target: 'workouts-actions',
        title: t('Twoje szablony'),
        body: t('Szablon to trening zapisany na później: ćwiczenia, serie i przerwy. Stwórz własny albo zacznij pustą sesję.'),
      },
      {
        target: 'workouts-filters',
        title: t('Szukaj i filtruj'),
        body: t('Znajdź szablon po nazwie albo zawęź listę do partii mięśni, które chcesz dziś trenować.'),
      },
    ],
  },
  {
    id: 'exercises',
    version: 1,
    match: at('/athlete/exercises'),
    steps: [
      {
        target: 'exercises-filters',
        title: t('Baza ćwiczeń'),
        body: t('Szukaj po nazwie albo filtruj po partii mięśni. Dotknięcie ćwiczenia otwiera opis techniki.'),
      },
      {
        target: 'exercises-tools',
        title: t('Widok i własne ćwiczenia'),
        body: t('Zmień układ listy albo dodaj własne ćwiczenie, jeśli brakuje go w bazie.'),
      },
    ],
  },
  {
    id: 'running',
    version: 1,
    match: at('/athlete/running'),
    steps: [
      {
        target: 'running-start',
        title: t('Start biegu'),
        body: t('Duży przycisk uruchamia zapis trasy. Mniejsze obok pozwalają dopisać bieg ręcznie i pobrać aktywności ze Stravy, jeśli ją połączysz.'),
      },
      {
        target: 'running-week',
        title: t('Twój tydzień biegowy'),
        body: t('Kilometry dzień po dniu, żeby jednym spojrzeniem ocenić obciążenie.'),
      },
      {
        target: 'running-history',
        title: t('Historia biegów'),
        body: t('Wszystkie biegi w jednym miejscu. Dotknij dowolnego, aby zobaczyć jego szczegóły.'),
      },
    ],
  },
  {
    id: 'habits',
    version: 1,
    match: at('/athlete/habits'),
    steps: [
      {
        target: 'habits-add',
        title: t('Nowy nawyk'),
        body: t('Nadaj nazwę, wybierz ikonę i częstotliwość: codziennie, co kilka dni albo w wybrane dni tygodnia.'),
      },
      {
        target: 'habits-stats',
        title: t('Wykonanie tygodnia'),
        body: t('Jaki procent zaplanowanych nawyków udało się odhaczyć w tym tygodniu.'),
      },
      {
        target: 'habits-view',
        title: t('Tydzień lub miesiąc'),
        body: t('Przełącz widok i odhaczaj nawyki dotknięciem. Dzisiejsze znajdziesz też na ekranie Dziś.'),
      },
    ],
  },
  {
    id: 'progress',
    version: 1,
    match: at('/athlete/progress'),
    steps: [
      {
        target: 'progress-period',
        title: t('Okres'),
        body: t('Wybierz przedział czasu. Wszystkie liczby i wykresy poniżej przeliczą się dla niego.'),
      },
      {
        target: 'progress-summary',
        title: t('Podsumowanie'),
        body: t('Najważniejsze liczby z wybranego okresu, zebrane z Twoich treningów i pomiarów.'),
      },
      {
        target: 'progress-charts',
        title: t('Cztery wykresy'),
        body: t('Objętość treningów, siła w wybranym ćwiczeniu (szacowany 1RM), waga i obwody. Dotknij punktu na wykresie, aby zobaczyć wartość.'),
      },
    ],
  },
  {
    id: 'calendar',
    version: 1,
    match: at('/athlete/calendar'),
    steps: [
      {
        target: 'calendar-strip',
        title: t('Wybierz dzień'),
        body: t('Przesuwaj pasek w bok i dotknij dnia. Kropki pod datą oznaczają, że coś jest na ten dzień wpisane.'),
      },
      {
        target: 'calendar-agenda',
        title: t('Plan dnia'),
        body: t('Treningi i sesje z trenerem na wybrany dzień. Dotknij wpisu, aby zobaczyć szczegóły.'),
      },
    ],
  },
  {
    id: 'goals',
    version: 1,
    match: at('/athlete/goals'),
    steps: [
      {
        target: 'goals-hero',
        title: t('Poziom i punkty'),
        body: t('Twój poziom i punkty zdobywane za aktywność w aplikacji.'),
      },
      {
        target: 'goals-list',
        title: t('Twoje cele'),
        body: t('Ustaw cel z liczbą i jednostką, np. 100 kg w wyciskaniu. Postęp aktualizujesz dotknięciem karty.'),
      },
      {
        target: 'goals-tracks',
        title: t('Osiągnięcia'),
        body: t('Odznaki, które aplikacja przyznaje sama, gdy przekraczasz kolejne progi.'),
      },
      {
        target: 'goals-trophies',
        title: t('Trofea'),
        body: t('Miejsce na własne trofea, np. medale z zawodów. Dodajesz je ręcznie.'),
      },
    ],
  },
  {
    id: 'measurements',
    version: 1,
    match: at('/athlete/measurements'),
    steps: [
      {
        target: 'measurements-hero',
        title: t('Waga i nowy pomiar'),
        body: t('Aktualna waga i kierunek zmian. Stąd dodasz nowy pomiar: wagę, obwody i zdjęcia sylwetki.'),
      },
      {
        target: 'measurements-tiles',
        title: t('Obwody'),
        body: t('Dotknij kafelka, aby zobaczyć na wykresie, jak dany pomiar zmieniał się w czasie.'),
      },
      {
        target: 'measurements-photos',
        title: t('Zdjęcia sylwetki'),
        body: t('Porównaj dwa zdjęcia z różnych dni obok siebie i zobacz zmianę, której nie pokaże waga.'),
      },
    ],
  },
  {
    id: 'history',
    version: 1,
    match: at('/athlete/history'),
    steps: [
      {
        target: 'history-list',
        title: t('Historia'),
        body: t('Ukończone treningi i biegi w jednej osi czasu. Dotknij wpisu, aby zobaczyć szczegóły sesji.'),
      },
    ],
  },
  {
    id: 'challenges',
    version: 1,
    match: at('/athlete/challenges'),
    steps: [
      {
        target: 'challenges-new',
        title: t('Wyzwij znajomego'),
        body: t('Wybierz osobę, dystans i termin. Wygrywa ten, kto pierwszy przebiegnie dystans. Liczą się biegi z aplikacji i ze Stravy.'),
      },
      {
        target: 'challenges-record',
        title: t('Twój bilans'),
        body: t('Wygrane, remisy i porażki ze wszystkich zakończonych wyzwań.'),
      },
    ],
  },
  {
    id: 'gamification',
    version: 1,
    match: at('/athlete/gamification'),
    steps: [
      {
        target: 'gamification-stats',
        title: t('Poziom i serie'),
        body: t('Twój poziom, punkty i serie. Tu widać, jak regularnie trenujesz.'),
      },
      {
        target: 'gamification-tabs',
        title: t('Nagrody, osiągnięcia, ranking'),
        body: t('Przeglądaj dostępne nagrody, zdobyte odznaki i swoje miejsce w rankingu.'),
      },
    ],
  },
];

export function findTourForRoute(pathname: string, search: string): TourDef | undefined {
  const params = new URLSearchParams(search);
  return TOURS.find(tour => tour.match(pathname, params));
}
