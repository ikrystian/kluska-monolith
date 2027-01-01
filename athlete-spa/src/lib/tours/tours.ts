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
    version: 2,
    match: at('/athlete/dashboard'),
    steps: [
      {
        title: t('Witaj w Leniwej Klusce'),
        body: t('Przejdziemy po całym ekranie, sekcja po sekcji. Każdy nowy ekran przedstawi się sam przy pierwszym wejściu, a wskazówki wyłączysz w Ustawieniach.'),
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
        target: 'dashboard-friends-activity',
        title: t('Ekipa'),
        body: t('Ostatnia aktywność znajomych: treningi, biegi i statusy. Cały feed znajdziesz w zakładce Ekipa.'),
      },
      {
        target: 'dashboard-daily-goals',
        title: t('Cele dnia'),
        body: t('Trening, jedzenie i nawyki w jednym miejscu. Paski wypełniają się w ciągu dnia, a dotknięcie kafla przenosi do szczegółów.'),
      },
      {
        target: 'dashboard-pet',
        title: t('Zwierzak'),
        body: t('Jeśli włączysz go w układzie ekranu, karmisz go FitCoinami z treningów, a on rośnie razem z Tobą.'),
      },
      {
        target: 'dashboard-habits',
        title: t('Nawyki na dziś'),
        body: t('Odhaczaj nawyki dotknięciem kafla, bez wchodzenia do szczegółów. Zarządzanie nimi jest pod linkiem „Zarządzaj”.'),
      },
      {
        target: 'dashboard-nutrition',
        title: t('Jedzenie'),
        body: t('Ile kcal zostało na dziś albo ile już zjedzono. „Posiłek” dopisuje wpis od razu, a dotknięcie liczby otwiera dzienniczek.'),
      },
      {
        target: 'dashboard-hydration',
        title: t('Nawodnienie'),
        body: t('Ile wody wypiłeś względem dziennego celu. Dotknij kafla, aby przejść do szczegółów.'),
      },
      {
        target: 'dashboard-upcoming',
        title: t('Nadchodzące'),
        body: t('Zaplanowane treningi i sesje z trenerem. Dotknij wpisu, aby zobaczyć jego szczegóły, a „Kalendarz” otwiera pełny widok.'),
      },
      {
        target: 'dashboard-knowledge',
        title: t('Baza wiedzy'),
        body: t('Artykuły do przeczytania w przerwie. Przeczytane są oznaczone, a „Wszystkie” otwiera całą bazę wiedzy.'),
      },
      {
        target: 'dashboard-week-stats',
        title: t('Ten tydzień'),
        body: t('Objętość, bieganie i waga z tego tygodnia. Każda liczba prowadzi do swojej historii, a „Podsumowanie” otwiera pełen raport.'),
      },
      {
        target: 'dashboard-plans',
        title: t('Plan treningowy'),
        body: t('Program od trenera albo Twój aktywny plan. Dotknij go, aby przejść do treningów z planu.'),
      },
      {
        target: 'dashboard-challenges',
        title: t('Wyzwania biegowe'),
        body: t('Trwające pojedynki z Twoim udziałem. Dotknij karty, aby zobaczyć stan wyzwania.'),
      },
      {
        target: 'dashboard-recent',
        title: t('Ostatnie treningi'),
        body: t('Trzy ostatnie treningi z objętością w kg. Dotknij wpisu, aby zobaczyć jego ćwiczenia.'),
      },
      {
        target: 'dashboard-goals',
        title: t('Cele'),
        body: t('Otwarte cele z paskiem postępu. Nagłówek prowadzi do wszystkich celów i osiągnięć.'),
      },
      {
        target: 'tab-bar',
        title: t('Główne zakładki'),
        body: t('Dziś, Trening, Dieta, Ekipa i Czat są zawsze pod kciukiem. Wszystkie pozostałe ekrany znajdziesz w <strong>Menu</strong>.'),
      },
      {
        target: 'quick-add',
        title: t('Szybkie dodawanie'),
        body: t('Plus zapisuje to, co robisz najczęściej: trening, bieg, posiłek, wagę, pomiary albo nowy cel. Dzisiejsze nawyki odhaczysz tam jednym tapnięciem. Działa z każdego ekranu.'),
      },
      {
        target: 'header-actions',
        title: t('Wyszukiwarka, powiadomienia, profil'),
        body: t('Lupa znajduje ekrany i ustawienia, dzwonek zbiera nowości, a Twoje zdjęcie otwiera profil. Ustawienia aplikacji są w profilu i w Menu.'),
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
    version: 2,
    // The session itself (`?logId=`) is not interrupted: its elements are absent, so nothing starts.
    match: (pathname, search) => pathname === '/athlete/log' && !search.has('logId'),
    steps: [
      {
        target: 'log-quick-start',
        title: t('Zacznij od razu'),
        body: t('Pusty trening budujesz w trakcie, dodając ćwiczenia po kolei. Bieg uruchamia zapis trasy z GPS.'),
      },
      {
        target: 'log-plans',
        title: t('Plany treningowe'),
        body: t('Programy rozpisane na tygodnie, także te od trenera. Otwórz plan, aby zobaczyć kolejne treningi.'),
      },
      {
        target: 'log-public-plans',
        title: t('Plany publiczne'),
        body: t('Gotowe programy dla każdego. Dotknij karty planu, aby zobaczyć tygodnie i wybrać trening. „Pokaż wszystkie” otwiera pełną listę.'),
      },
      {
        target: 'log-recent',
        title: t('Powtórz trening'),
        body: t('Dotknij treningu, aby podejrzeć ćwiczenia z poprzedniej sesji, albo strzałki, aby go powtórzyć.'),
      },
      {
        target: 'log-templates',
        title: t('Szablony'),
        body: t('Przycisk obok nazwy zaczyna trening, a dotknięcie nazwy pokazuje ćwiczenia. Całą listę otworzysz odnośnikiem nad szablonami.'),
      },
      {
        target: 'log-recovery',
        title: t('Regeneracja mięśni'),
        body: t('Mapa liczona z Twoich ostatnich treningów: pokazuje, które partie jeszcze odpoczywają, a które są gotowe na kolejny bodziec.'),
      },
      {
        target: 'log-intervals',
        title: t('Interwały'),
        body: t('Gotowe i własne układy interwałów. Dotknij karty, aby zobaczyć strukturę, a w arkuszu wystartujesz, edytujesz albo zduplikujesz interwały.'),
      },
    ],
  },
  {
    id: 'diet',
    version: 2,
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
        target: 'diet-day',
        title: t('Posiłki dnia'),
        body: t('Podsumowanie wybranego dnia i jego posiłki. „Zjedzone” dopisuje posiłek z planu do dzienniczka, a składniki rozwiniesz na karcie.'),
      },
      {
        target: 'diet-recipes',
        title: t('Przepisy'),
        body: t('Dania z policzonymi kaloriami i makro. Plus na kafelku dodaje danie do Twojego jadłospisu.'),
      },
      {
        target: 'diet-shopping',
        title: t('Lista zakupów'),
        body: t('Składniki z przepisów i Twoje własne pozycje w jednej liście.'),
      },
      {
        target: 'diet-articles',
        title: t('Dieta i suplementacja'),
        body: t('Artykuły z bazy wiedzy o diecie i suplementach. Przeczytane są oznaczone, a nagłówek otwiera wszystkie.'),
      },
    ],
  },
  {
    id: 'nutrition',
    version: 3,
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
        target: 'nutrition-goal',
        title: t('Propozycja celu'),
        body: t('Gdy zbierzemy wystarczająco dziennika i pomiarów wagi, podpowiemy cel dopasowany do Ciebie. Zastosuj propozycję albo odłóż ją na później.'),
      },
      {
        target: 'nutrition-copy',
        title: t('Kopiowanie dnia'),
        body: t('Pusty dzień? Jednym dotknięciem przepiszesz wpisy z poprzedniego dnia.'),
      },
      {
        target: 'nutrition-meal',
        title: t('Posiłki'),
        body: t('Plus otwiera wyszukiwarkę, kalorie ze zdjęcia, skaner kodów i szybki wpis samych kalorii — dodasz kilka rzeczy pod rząd. Dotknij wpisu, żeby zmienić ilość, przenieść go albo usunąć. Pusty posiłek skopiujesz z poprzedniego dnia.'),
      },
    ],
  },
  {
    id: 'social',
    version: 2,
    // The feed is the default tab; the other two have their own tours (`?tab=`).
    match: (pathname, search) =>
      pathname === '/athlete/social' && !['discover', 'people'].includes(search.get('tab') ?? ''),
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
      {
        target: 'feed-filters',
        title: t('Filtr aktywności'),
        body: t('Zawęź tablicę do wybranego rodzaju aktywności znajomych.'),
      },
    ],
  },
  {
    id: 'social-discover',
    version: 1,
    match: (pathname, search) => pathname === '/athlete/social' && search.get('tab') === 'discover',
    steps: [
      {
        target: 'social-tabs',
        title: t('Odkrywaj'),
        body: t('Zdjęcia i filmy wszystkich sportowców w jednym miejscu. Wracasz do znajomych w pierwszej zakładce.'),
      },
      {
        target: 'discover-layout',
        title: t('Układ zdjęć'),
        body: t('Przełącz, jak mają wyglądać zdjęcia i filmy społeczności: siatka, karty albo listy.'),
      },
      {
        target: 'discover-posts',
        title: t('Posty społeczności'),
        body: t('Dotknij kafla, aby otworzyć post, a serduszkiem dasz polubienie. Własne zdjęcie dodasz przyciskiem „Dodaj” w nagłówku.'),
      },
    ],
  },
  {
    id: 'social-people',
    version: 1,
    match: (pathname, search) => pathname === '/athlete/social' && search.get('tab') === 'people',
    steps: [
      {
        target: 'social-tabs',
        title: t('Ludzie'),
        body: t('Wyszukiwarka sportowców, zaproszenia, znajomi i osoby z Twojej okolicy. Szukasz po nicku albo mieście.'),
      },
      {
        target: 'people-filters',
        title: t('Filtry osób'),
        body: t('Zawęź listę do wybranej grupy. Gdy zaczniesz szukać, filtry chowają się, a wyniki pokażą się u góry.'),
      },
      {
        target: 'people-invites',
        title: t('Zaproszenia'),
        body: t('Prośby o dodanie do znajomych. Przyjmij albo odrzuć je bezpośrednio z listy.'),
      },
      {
        target: 'people-nearby',
        title: t('Blisko Ciebie'),
        body: t('Sportowcy z Twojej okolicy. Dotknij osoby, aby zobaczyć jej profil.'),
      },
      {
        target: 'people-friends',
        title: t('Twoi znajomi'),
        body: t('Znajomego wyzwiesz na bieg, a z menu przy nim otworzysz profil albo usuniesz go z listy.'),
      },
      {
        target: 'people-others',
        title: t('Inni sportowcy'),
        body: t('Pozostali sportowcy z aplikacji. Dodaj ich, a po akceptacji zobaczysz ich aktywność w zakładce Znajomi.'),
      },
    ],
  },
  {
    id: 'you',
    version: 2,
    match: at('/athlete/you'),
    steps: [
      {
        target: 'you-hero',
        title: t('Twoja wizytówka'),
        body: t('Zdjęcie, poziom i najważniejsze liczby. Pasek pod poziomem pokazuje, ile XP brakuje do kolejnego.'),
      },
      {
        target: 'you-guest',
        title: t('Konto gościa'),
        body: t('Załóż konto, aby zapisać zmiany na stałe. Dotychczasowy progres zostanie przeniesiony na nowe konto.'),
      },
      {
        target: 'you-completeness',
        title: t('Uzupełnij profil'),
        body: t('Zdjęcie, miasto, social media i ulubione siłownie. Dotknij brakującego kroku, aby go dopisać.'),
      },
      {
        target: 'you-summary',
        title: t('Podsumowanie'),
        body: t('Treningi, kilometry i tony z wybranego okresu. Zakres zmienisz przyciskiem przy nagłówku.'),
      },
      {
        target: 'you-profile',
        title: t('Twój profil'),
        body: t('Dane profilu, ulubione siłownie i skrót do ustawień aplikacji.'),
      },
    ],
  },
  {
    id: 'settings',
    version: 2,
    match: at('/athlete/settings'),
    steps: [
      {
        title: t('Ustawienia aplikacji'),
        body: t('Dostosuj motyw, dźwięki przerw, powiadomienia, pobierz dane offline oraz połącz konto ze Stravą, Spotify i Google Health.'),
      },
      {
        target: 'settings-jump',
        title: t('Skok do sekcji'),
        body: t('Przyciski na górze przenoszą od razu do wybranej sekcji. Pasek zostaje przyklejony, gdy przewijasz.'),
      },
      {
        target: 'settings-account',
        title: t('Konto'),
        body: t('Typ konta i to, co zmienia się po zostaniu trenerem. Twój dziennik, treningi i postępy zostają bez zmian.'),
      },
      {
        target: 'settings-language',
        title: t('Język'),
        body: t('Polski, English albo Deutsch. Po zmianie aplikacja przeładuje się w nowym języku.'),
      },
      {
        target: 'settings-theme',
        title: t('Motyw i barwy'),
        body: t('Jasny, ciemny albo automatyczny wygląd oraz kolor przycisków i postępów.'),
      },
      {
        target: 'settings-app',
        title: t('Przerwy i ekran'),
        body: t('Przerwy między seriami, wibracje i to, czy ekran ma się nie wygaszać podczas treningu.'),
      },
      {
        target: 'settings-tutorial',
        title: t('Samouczek'),
        body: t('Wskazówki na nowych ekranach możesz wyłączyć, a „Pokaż wskazówki od nowa” przywraca wszystkie.'),
      },
      {
        target: 'settings-notifications',
        title: t('Powiadomienia'),
        body: t('Przypomnienia o treningu, tygodniowe podsumowanie i powiadomienia push. Nowości e-mailem włączysz osobno.'),
      },
      {
        target: 'settings-permissions',
        title: t('Uprawnienia'),
        body: t('Lokalizacja do biegów na żywo i aparat do skanowania kodów produktów. Zgodę zmienisz dla każdego z nich osobno.'),
      },
      {
        target: 'settings-privacy',
        title: t('Prywatność'),
        body: t('Kto widzi Twój profil i czy wysyłamy anonimowe statystyki odwiedzin.'),
      },
      {
        target: 'settings-health',
        title: t('Dane o zdrowiu'),
        body: t('Źródła danych zdrowotnych. Widzisz je tylko Ty, dopóki nie włączysz udostępniania trenerowi.'),
      },
      {
        target: 'settings-integrations',
        title: t('Integracje'),
        body: t('Strava do pobierania biegów i Spotify do muzyki podczas treningu.'),
      },
      {
        target: 'settings-offline',
        title: t('Dane offline'),
        body: t('Pobierz ćwiczenia, żeby wyszukiwać je bez zasięgu. Zaktualizuj, gdy pojawią się nowe.'),
      },
      {
        target: 'settings-export',
        title: t('Twoje dane'),
        body: t('Eksport danych. Trasę biegu pobierzesz jako GPX z ekranu tego biegu.'),
      },
      {
        target: 'settings-logout',
        title: t('Wyloguj się'),
        body: t('Na koncie gościa dane zostają tylko na tym urządzeniu, więc przed wyjściem załóż konto, jeśli chcesz je zachować.'),
      },
    ],
  },
  {
    id: 'menu',
    version: 2,
    match: at('/athlete/menu'),
    steps: [
      {
        target: 'menu-search',
        title: t('Szukaj zamiast przewijać'),
        body: t('Dotknij lupy na dowolnym ekranie i wpisz nazwę miejsca albo to, co chcesz zrobić, np. „waga”, „strava” czy „motyw”, a przejdziesz tam od razu.'),
      },
      {
        target: 'menu-shortcuts',
        title: t('Szybki dostęp'),
        body: t('Ekrany, które ostatnio otwierasz, zawsze na górze. Lista dopasowuje się do Ciebie z czasem.'),
      },
      {
        target: 'menu-trainer',
        title: t('Twój trener'),
        body: t('Baner z Twoim trenerem prowadzi do jego profilu albo prosto do czatu.'),
      },
      {
        target: 'menu-directory',
        title: t('Wszystkie ekrany'),
        body: t('Reszta aplikacji pogrupowana tematycznie, zawsze w tej samej kolejności. Konto, ustawienia i motyw znajdziesz na samym dole.'),
      },
      {
        target: 'menu-account',
        title: t('Konto i wyjście'),
        body: t('Profil, ustawienia, motyw i wylogowanie. Na dole widać wersję aplikacji i to, czy jesteś online.'),
      },
    ],
  },
  {
    id: 'workouts',
    version: 2,
    match: at('/athlete/workouts'),
    steps: [
      {
        target: 'workouts-active',
        title: t('Trening w toku'),
        body: t('Masz rozpoczęty trening. Dotknij banera, aby do niego wrócić.'),
      },
      {
        target: 'workouts-actions',
        title: t('Twoje szablony'),
        body: t('Szablon to trening zapisany na później: ćwiczenia, serie i przerwy. Stwórz własny albo zacznij pustą sesję.'),
      },
      {
        target: 'workouts-filters',
        title: t('Szukaj i filtruj'),
        body: t('Szukaj po nazwie i zawęź listę do partii mięśni. Przełącznik pokaże wszystkie szablony, Twoje albo publiczne.'),
      },
      {
        target: 'workouts-toolbar',
        title: t('Sortowanie i widok'),
        body: t('Liczba wyników, sortowanie i przełącznik między siatką a listą.'),
      },
      {
        target: 'workouts-list',
        title: t('Lista szablonów'),
        body: t('Dotknij szablonu, aby zobaczyć ćwiczenia i go edytować. Przycisk na karcie rozpoczyna trening od razu.'),
      },
    ],
  },
  {
    id: 'exercises',
    version: 2,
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
      {
        target: 'exercises-results',
        title: t('Lista ćwiczeń'),
        body: t('Wyniki ładują się w miarę przewijania. Dotknięcie karty otwiera opis techniki.'),
      },
    ],
  },
  {
    id: 'running',
    version: 2,
    match: at('/athlete/running'),
    steps: [
      {
        target: 'running-start',
        title: t('Start biegu'),
        body: t('Duży przycisk uruchamia zapis trasy z GPS. Obok dopiszesz bieg ręcznie, zaimportujesz plik GPX, a po połączeniu ze Stravą pobierzesz aktywności.'),
      },
      {
        target: 'running-challenges',
        title: t('Wyzwania ze znajomymi'),
        body: t('Trwające pojedynki biegowe. Dotknij karty, aby zobaczyć stan wyzwania, albo rzuć nowe.'),
      },
      {
        target: 'running-programs',
        title: t('Treningi od trenera'),
        body: t('Gotowe biegi z celem dystansu i sygnałami audio. Dotknij karty, aby od razu wystartować z nagrywaniem trasy.'),
      },
      {
        target: 'running-week',
        title: t('Twój tydzień biegowy'),
        body: t('Kilometry dzień po dniu, żeby jednym spojrzeniem ocenić obciążenie.'),
      },
      {
        target: 'running-totals',
        title: t('Łącznie'),
        body: t('Dystans, liczba biegów, czas i średnie tempo od początku. Niżej rekordy: najdłuższy bieg i najszybsze tempo.'),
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
    version: 2,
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
      {
        target: 'habits-list',
        title: t('Twoje nawyki'),
        body: t('Każdy nawyk ma kartę z dniami. Dotknij dnia, aby go odhaczyć, a przycisk „Opcje” na karcie edytuje nawyk albo go usuwa.'),
      },
    ],
  },
  {
    id: 'progress',
    version: 2,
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
        body: t('Objętość, siła w wybranym ćwiczeniu (szacowany 1RM), waga i obwody. Przełączasz je dotknięciem zakładki.'),
      },
      {
        target: 'progress-volume',
        title: t('Trend objętości'),
        body: t('Objętość treningów w wybranym okresie. Dotknij punktu na wykresie, aby zobaczyć jego wartość.'),
      },
      {
        target: 'progress-top',
        title: t('Najwięcej objętości'),
        body: t('Ćwiczenia, w których podniosłeś najwięcej kilogramów w wybranym okresie.'),
      },
    ],
  },
  {
    id: 'history',
    version: 3,
    match: at('/athlete/history'),
    steps: [
      {
        target: 'calendar-strip',
        title: t('Kalendarz i widoki'),
        body: t('Przełączaj między siatką miesiąca a paskiem dni, zmieniaj miesiące i dotknij dnia, aby podejrzeć treningi i sesje z trenerem.'),
      },
      {
        target: 'history-filters',
        title: t('Rodzaj aktywności'),
        body: t('Zawęź listę do jednego rodzaju aktywności.'),
      },
      {
        target: 'history-list',
        title: t('Historia i plan'),
        body: t('Ukończone treningi, biegi, zaplanowane sesje oraz treningi z trenerem w jednym miejscu. Dotknij wpisu, aby zobaczyć szczegóły.'),
      },
      {
        target: 'calendar-agenda',
        title: t('Wybrany dzień'),
        body: t('Treningi i sesje z dnia, który wybrałeś w kalendarzu. Dotknij wpisu, aby zobaczyć szczegóły.'),
      },
    ],
  },
  {
    id: 'goals',
    version: 3,
    match: (pathname, search) => pathname === '/athlete/goals' && (search.get('tab') ?? 'goals') === 'goals',
    steps: [
      {
        target: 'goals-hero',
        title: t('Poziom i punkty'),
        body: t('Twój poziom i punkty zdobywane za aktywność w aplikacji.'),
      },
      {
        target: 'goals-checkin',
        title: t('Dzienny Check-in'),
        body: t('Zaglądaj codziennie i odbieraj punkty za check-in. Kolejne dni z rzędu budują serię.'),
      },
      {
        target: 'goals-tabs',
        title: t('Cele, osiągnięcia, nagrody, ranking'),
        body: t('Wszystko w jednym miejscu: Twoje cele, odznaki i trofea, sklep nagród za FitCoins oraz ranking. Każdą zakładkę pokażemy osobno.'),
      },
      {
        target: 'goals-list',
        title: t('Twoje cele'),
        body: t('Ustaw cel z liczbą i jednostką, np. 100 kg w wyciskaniu. Postęp aktualizujesz dotknięciem karty.'),
      },
    ],
  },
  {
    id: 'goals-achievements',
    version: 1,
    match: (pathname, search) => pathname === '/athlete/goals' && search.get('tab') === 'achievements',
    steps: [
      {
        target: 'goals-tabs',
        title: t('Osiągnięcia'),
        body: t('Ta zakładka pokazuje, co już zdobyłeś, oraz Twoje trofea. Inne widoki przełączysz u góry.'),
      },
      {
        target: 'goals-tracks',
        title: t('Ścieżki osiągnięć'),
        body: t('Osiągnięcia pogrupowane w ścieżki z postępem. Licznik u góry pokazuje, ile już zdobyłeś.'),
      },
      {
        target: 'goals-trophies',
        title: t('Trofea'),
        body: t('Zdjęcia z zawodów, rekordów i przemian. Dodaj trofeum przyciskiem „Dodaj”.'),
      },
    ],
  },
  {
    id: 'goals-rewards',
    version: 1,
    match: (pathname, search) => pathname === '/athlete/goals' && search.get('tab') === 'rewards',
    steps: [
      {
        target: 'goals-tabs',
        title: t('Nagrody'),
        body: t('Zakładka, w której wymienisz FitCoins zdobyte w treningach i aktywności.'),
      },
      {
        target: 'goals-rewards',
        title: t('Dostępne nagrody'),
        body: t('Nagrody do wymiany za FitCoins. Wymiana odejmuje je z Twojego salda, które widzisz w nagłówku.'),
      },
    ],
  },
  {
    id: 'goals-ranking',
    version: 1,
    match: (pathname, search) => pathname === '/athlete/goals' && search.get('tab') === 'ranking',
    steps: [
      {
        target: 'goals-tabs',
        title: t('Ranking'),
        body: t('Zestawienie najbardziej aktywnych sportowców w aplikacji.'),
      },
      {
        target: 'goals-ranking',
        title: t('Top 10 sportowców'),
        body: t('Dziesięciu najlepszych sportowców w zestawieniu.'),
      },
    ],
  },
  {
    id: 'measurements',
    version: 2,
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
        target: 'measurements-chart',
        title: t('Wykres pomiaru'),
        body: t('Zmiana wybranego pomiaru w czasie. Miarę zmienisz kafelkiem nad wykresem.'),
      },
      {
        target: 'measurements-photos',
        title: t('Zdjęcia sylwetki'),
        body: t('Porównaj dwa zdjęcia z różnych dni obok siebie i zobacz zmianę, której nie pokaże waga.'),
      },
      {
        target: 'measurements-history',
        title: t('Historia pomiarów'),
        body: t('Wszystkie wpisy z datami. Dotknij zdjęcia, aby je powiększyć, albo usuń pomiar wpisany z błędem.'),
      },
    ],
  },
  {
    id: 'challenges',
    version: 2,
    match: at('/athlete/challenges'),
    steps: [
      {
        target: 'challenges-new',
        title: t('Wyzwij znajomego'),
        body: t('Wybierz osobę, dystans i termin. Wygrywa ten, kto pierwszy przebiegnie dystans. Liczą się biegi zapisane w aplikacji.'),
      },
      {
        target: 'challenges-record',
        title: t('Twój bilans'),
        body: t('Wygrane, remisy i porażki ze wszystkich zakończonych wyzwań.'),
      },
      {
        target: 'challenges-invites',
        title: t('Zaproszenia'),
        body: t('Wyzwania od znajomych czekają na Twoją decyzję. Przyjmij albo odrzuć je.'),
      },
      {
        target: 'challenges-active',
        title: t('Trwające'),
        body: t('Wyścigi, które trwają teraz. Dotknij karty, aby zobaczyć szczegóły i postęp.'),
      },
      {
        target: 'challenges-sent',
        title: t('Czekają na odpowiedź'),
        body: t('Wyzwania, które wysłałeś. Wyścig wystartuje, gdy znajomy je przyjmie.'),
      },
      {
        target: 'challenges-history',
        title: t('Historia'),
        body: t('Zakończone wyzwania z wynikiem. Najnowsze widzisz od razu, resztę rozwiniesz przyciskiem pod listą.'),
      },
      {
        target: 'challenges-rules',
        title: t('Zasady'),
        body: t('Wyścig startuje, gdy znajomy przyjmie wyzwanie. Liczą się biegi zapisane w aplikacji, a biegi ze Stravy nie są doliczane.'),
      },
    ],
  },
  {
    id: 'chat',
    version: 1,
    match: (pathname, search) => pathname === '/athlete/chat' && !search.has('conversationId') && !search.has('userId'),
    steps: [
      {
        target: 'chat-header',
        title: t('Wiadomości'),
        body: t('Tutaj znajdziesz liczbę nieprzeczytanych wiadomości, przycisk nowej rozmowy oraz wyszukiwarkę z filtrami.'),
      },
      {
        target: 'chat-list',
        title: t('Lista rozmów'),
        body: t('Najnowsze rozmowy są na górze. Dotknij wiersza, aby otworzyć wątek. Ikony przy ostatniej wiadomości pokazują, czy została wysłana i przeczytana.'),
      },
    ],
  },
  {
    id: 'chat-thread',
    version: 1,
    match: (pathname, search) => pathname === '/athlete/chat' && (search.has('conversationId') || search.has('userId')),
    steps: [
      {
        target: 'chat-thread-header',
        title: t('Rozmówca'),
        body: t('W nagłówku widzisz, z kim rozmawiasz. Przyciskiem wstecz wrócisz do listy rozmów.'),
      },
      {
        target: 'chat-messages',
        title: t('Historia rozmowy'),
        body: t('Wiadomości tekstowe, zdjęcia i dokumenty w kolejności wysyłania.'),
      },
      {
        target: 'chat-input',
        title: t('Napisz wiadomość'),
        body: t('Wpisz tekst w polu na dole. Przycisk dodawania załącza zdjęcie lub dokument, a przycisk wysyłania wysyła wiadomość.'),
      },
    ],
  },
  {
    id: 'survey',
    version: 1,
    match: pathname => /^\/athlete\/surveys\/[^/]+$/.test(pathname),
    steps: [
      {
        target: 'survey-header',
        title: t('Ankieta od trenera'),
        body: t('Tytuł i opis ankiety. Trener zobaczy Twoje odpowiedzi, gdy je wyślesz.'),
      },
      {
        target: 'survey-questions',
        title: t('Pytania'),
        body: t('Odpowiadaj po kolei. Pytania oznaczone jako wymagane muszą zostać wypełnione przed wysłaniem.'),
      },
      {
        target: 'survey-submit',
        title: t('Wyślij odpowiedzi'),
        body: t('Po wysłaniu trener dostanie Twoje odpowiedzi, więc sprawdź je przed kliknięciem.'),
      },
    ],
  },
  {
    id: 'social-profile',
    version: 1,
    match: pathname => /^\/athlete\/social\/profile\/[^/]+$/.test(pathname),
    steps: [
      {
        target: 'profile-hero',
        title: t('Profil'),
        body: t('Imię, poziom, data dołączenia i krótki opis. Jeśli to Twój profil, zobaczysz tu oznaczenie.'),
      },
      {
        target: 'profile-actions',
        title: t('Kontakt i udostępnianie'),
        body: t('Dodaj do znajomych, wyzwij na wyzwanie, udostępnij profil lub otwórz linki do mediów społecznościowych.'),
      },
      {
        target: 'profile-stats',
        title: t('Statystyki'),
        body: t('Poziom i najważniejsze statystyki tej osoby. Które dane są widoczne, zależy od jej ustawień prywatności.'),
      },
      {
        target: 'profile-training',
        title: t('Treningi i rekordy'),
        body: t('Trend objętości, rozkład mięśni, ostatnie treningi, najlepsze ćwiczenia i osiągnięcia.'),
      },
      {
        target: 'profile-posts',
        title: t('Ostatnie posty'),
        body: t('Zdjęcia opublikowane przez tę osobę. Dotknij zdjęcia, aby je powiększyć.'),
      },
    ],
  },
  {
    id: 'challenge-detail',
    version: 1,
    match: pathname => /^\/athlete\/challenges\/[^/]+$/.test(pathname),
    steps: [
      {
        target: 'challenge-hero',
        title: t('Wyzwanie'),
        body: t('Uczestnicy, dystans i stan wyzwania. Gdy wyzwanie się zakończy, zdjęcie w tle robi się czarno-białe.'),
      },
      {
        target: 'challenge-invite',
        title: t('Zaproszenie'),
        body: t('Przyjmij albo odrzuć wyzwanie. Po przyjęciu liczą się biegi zapisane od tej chwili.'),
      },
      {
        target: 'challenge-race',
        title: t('Wyścig'),
        body: t('Pasek pokazuje, kto jest bliżej mety. Odległość liczy się z biegów zapisanych w aplikacji.'),
      },
      {
        target: 'challenge-live',
        title: t('Na żywo'),
        body: t('Kilometry obu stron i dystans pozostały do mety.'),
      },
      {
        target: 'challenge-result',
        title: t('Wynik'),
        body: t('Zwycięzca i końcowe liczby. Stąd możesz też zaproponować rewanż.'),
      },
      {
        target: 'challenge-rematch',
        title: t('Rewanż'),
        body: t('Zaproponuj rewanż, czyli nowe wyzwanie po zakończonym.'),
      },
      {
        target: 'challenge-runs',
        title: t('Biegi w wyzwaniu'),
        body: t('Biegi obu stron, które zostały zaliczone do wyzwania.'),
      },
      {
        target: 'challenge-forfeit',
        title: t('Poddanie'),
        body: t('Poddanie kończy wyzwanie przed metą. Najpierw zobaczysz potwierdzenie.'),
      },
    ],
  },
  {
    id: 'health',
    version: 1,
    match: at('/athlete/health'),
    steps: [
      {
        target: 'health-sync',
        title: t('Synchronizacja'),
        body: t('Kiedy ostatnio pobrano dane. Przycisk odświeżenia pobiera je od razu, bez czekania na zaplanowaną synchronizację.'),
      },
      {
        target: 'health-reauth',
        title: t('Połączenie'),
        body: t('Jeśli połączenie z Google Health wygasło, pojawi się tu przycisk ponownego połączenia.'),
      },
      {
        target: 'health-range',
        title: t('Okres'),
        body: t('Wybierz zakres dni. Wszystkie karty poniżej pokazują dane z tego okresu.'),
      },
      {
        target: 'health-today',
        title: t('Dziś'),
        body: t('Najważniejsze liczby z dnia: kroki, tętno i inne wskaźniki z zegarka lub telefonu.'),
      },
      {
        target: 'health-activity',
        title: t('Aktywność'),
        body: t('Wykres aktywności dzień po dniu w wybranym okresie.'),
      },
      {
        target: 'health-sleep',
        title: t('Sen'),
        body: t('Ostatnia noc i historia snu z wybranego okresu.'),
      },
      {
        target: 'health-recovery',
        title: t('Regeneracja'),
        body: t('Wskaźniki regeneracji z kolejnych dni.'),
      },
      {
        target: 'health-body',
        title: t('Ciało'),
        body: t('Waga i tkanka tłuszczowa z ostatnich pomiarów. Z tej karty przejdziesz do pomiarów.'),
      },
      {
        target: 'health-workouts',
        title: t('Ostatnie treningi'),
        body: t('Treningi zarejestrowane przez zegarek lub telefon.'),
      },
    ],
  },
  {
    id: 'exercise-quick',
    version: 1,
    match: pathname => /^\/athlete\/exercise\/[^/]+$/.test(pathname),
    steps: [
      {
        target: 'exercise-media',
        title: t('Pokaz ćwiczenia'),
        body: t('Animacja lub zdjęcie pokazujące prawidłowe ustawienie maszyny i ruch.'),
      },
      {
        target: 'exercise-title',
        title: t('Nazwa i partie'),
        body: t('Nazwa ćwiczenia oraz główne partie mięśniowe, które angażuje.'),
      },
      {
        target: 'exercise-actions',
        title: t('Szybkie działania'),
        body: t('Rozpocznij trening z tym ćwiczeniem albo przejdź do pełnej biblioteki ćwiczeń.'),
      },
      {
        target: 'exercise-steps',
        title: t('Instrukcje'),
        body: t('Krok po kroku, jak wykonać ćwiczenie.'),
      },
    ],
  },
  {
    id: 'hydration',
    version: 1,
    match: at('/athlete/hydration'),
    steps: [
      {
        target: 'hydration-days',
        title: t('Dni'),
        body: t('Wybierz dzień, aby zobaczyć jego wpisy. Pierścień pokazuje, jaką część celu wypito tego dnia.'),
      },
      {
        target: 'hydration-hero',
        title: t('Postęp dnia'),
        body: t('Ile wypito względem celu. Przycisk przy celu pozwala go zmienić.'),
      },
      {
        target: 'hydration-portions',
        title: t('Dodaj porcję'),
        body: t('Dotknij porcji, aby dodać ją od razu. Osobny przycisk pozwala wpisać własną ilość i rodzaj napoju.'),
      },
      {
        target: 'hydration-drinks',
        title: t('Wpisy'),
        body: t('Lista napojów z tego dnia. Dotknij wpisu, aby zmienić jego ilość lub usunąć go.'),
      },
      {
        target: 'hydration-history',
        title: t('Historia'),
        body: t('Wykres ostatnich dni. Pokazuje, w których dniach osiągnięto cel.'),
      },
      {
        target: 'hydration-settings',
        title: t('Ustawienia'),
        body: t('Cel i porcje oraz przypomnienia. Zmienisz je tutaj w dowolnej chwili.'),
      },
    ],
  },
  {
    id: 'history-detail',
    version: 1,
    match: pathname => /^\/athlete\/history\/[^/]+$/.test(pathname),
    steps: [
      {
        target: 'history-summary',
        title: t('Podsumowanie treningu'),
        body: t('Nazwa, data i główne liczby treningu. Zdjęcie po prawej pojawia się, jeśli je dodano.'),
      },
      {
        target: 'history-stats',
        title: t('Liczby'),
        body: t('Czas, objętość, serie i inne wskaźniki tego treningu.'),
      },
      {
        target: 'history-muscles',
        title: t('Partie mięśniowe'),
        body: t('Które partie najbardziej obciążył ten trening.'),
      },
      {
        target: 'history-exercises',
        title: t('Ćwiczenia i serie'),
        body: t('Każde ćwiczenie z rozpisanymi seriami, ciężarami i powtórzeniami. Szacowane 1RM liczymy ze wzoru Epleya.'),
      },
      {
        target: 'history-feedback',
        title: t('Opinia trenera'),
        body: t('Komentarz trenera do tego treningu, jeśli go napisał.'),
      },
      {
        target: 'history-actions',
        title: t('Powtórz lub zapisz'),
        body: t('Powtórz ten trening jako nowy albo zapisz go jako szablon, żeby mieć go pod ręką.'),
      },
    ],
  },
  {
    id: 'knowledge-zone',
    version: 1,
    match: at('/athlete/knowledge-zone'),
    steps: [
      {
        target: 'kz-header',
        title: t('Strefa wiedzy'),
        body: t('Porady o treningu, odżywianiu i regeneracji. Ołówek w rogu otwiera zarządzanie artykułami.'),
      },
      {
        target: 'kz-search',
        title: t('Szukaj artykułów'),
        body: t('Wpisz frazę, aby przeszukać artykuły po tytule i treści.'),
      },
      {
        target: 'kz-categories',
        title: t('Kategorie'),
        body: t('Zawęź listę do wybranego tematu.'),
      },
      {
        target: 'kz-list',
        title: t('Artykuły'),
        body: t('Dotknij artykułu, aby go przeczytać. Przy przepisach zobaczysz wartości odżywcze i składniki.'),
      },
    ],
  },
  {
    id: 'knowledge-zone-manage',
    version: 2,
    match: at('/athlete/knowledge-zone/manage'),
    steps: [
      {
        target: 'kzm-new',
        title: t('Nowy artykuł'),
        body: t('Otwiera edytor. Zaczęty tekst zostaje na tym urządzeniu, więc możesz go dokończyć później.'),
      },
      {
        target: 'kzm-filters',
        title: t('Szukanie i filtry'),
        body: t('Oddziel szkice od opublikowanych, wybierz kategorię albo znajdź artykuł po tytule.'),
      },
      {
        target: 'kzm-list',
        title: t('Twoje artykuły'),
        body: t('Dotknij artykułu, aby go edytować. Pod trzema kropkami opublikujesz go, skopiujesz albo usuniesz.'),
      },
    ],
  },
  {
    id: 'knowledge-zone-editor',
    version: 1,
    match: (pathname: string) => /^\/athlete\/knowledge-zone\/manage\/[^/]+$/.test(pathname),
    steps: [
      {
        target: 'kze-tabs',
        title: t('Podgląd'),
        body: t('W każdej chwili sprawdzisz, jak artykuł zobaczą czytelnicy.'),
      },
      {
        target: 'kze-toolbar',
        title: t('Formatowanie'),
        body: t('Nagłówki, listy, linki i zdjęcia. Przesuń pasek w bok, aby zobaczyć resztę.'),
      },
      {
        target: 'kze-save',
        title: t('Szkic albo publikacja'),
        body: t('Szkic widzisz tylko Ty. Zmiany w opublikowanym artykule czytelnicy zobaczą dopiero po zapisaniu.'),
      },
    ],
  },
  {
    id: 'knowledge-zone-article',
    version: 1,
    match: (pathname: string) => pathname !== '/athlete/knowledge-zone/manage' && /^\/athlete\/knowledge-zone\/[^/]+$/.test(pathname),
    steps: [
      {
        target: 'kza-title',
        title: t('Artykuł'),
        body: t('Tytuł artykułu. Przewiń niżej, aby czytać całość.'),
      },
      {
        target: 'kza-share',
        title: t('Udostępnij'),
        body: t('Wyślij link do artykułu znajomym albo innej aplikacji.'),
      },
      {
        target: 'kza-nutrition',
        title: t('Wartości odżywcze'),
        body: t('Wartości odżywcze na porcję. Przycisk dodaje przepis do dziennika żywienia.'),
      },
      {
        target: 'kza-ingredients',
        title: t('Składniki'),
        body: t('Składniki przepisu. Możesz dodać je do listy zakupów, wszystkie naraz albo pojedynczo.'),
      },
      {
        target: 'kza-related',
        title: t('Czytaj dalej'),
        body: t('Inne artykuły, które mogą Cię zainteresować.'),
      },
    ],
  },
  {
    id: 'map',
    version: 1,
    match: at('/athlete/map'),
    steps: [
      {
        target: 'map-search',
        title: t('Szukaj siłowni'),
        body: t('Wpisz nazwę albo adres, aby znaleźć siłownię na mapie. Wybrana siłownia otworzy się w karcie na dole.'),
      },
      {
        target: 'map-locate',
        title: t('Siłownie blisko mnie'),
        body: t('Przycisk pokazuje siłownie najbliżej Twojej lokalizacji. Wymaga zgody na dostęp do lokalizacji.'),
      },
      {
        target: 'map-details',
        title: t('Karta siłowni'),
        body: t('Adres, telefon i strona siłowni. Zamknij kartę krzyżykiem, aby wrócić do mapy.'),
      },
    ],
  },
  {
    id: 'plans',
    version: 1,
    match: at('/athlete/plans'),
    steps: [
      {
        target: 'plans-list',
        title: t('Plany treningowe'),
        body: t('Publiczne plany przygotowane przez trenerów. Dotknij planu, aby zobaczyć szczegóły i go rozpocząć. Jednocześnie może działać tylko jeden plan.'),
      },
    ],
  },
  {
    id: 'pet',
    version: 1,
    match: at('/athlete/pet'),
    steps: [
      {
        target: 'pet-stage',
        title: t('Twój zwierzak'),
        body: t('Zwierzak reaguje na Twoją aktywność. Dotknij go, aby zwrócić uwagę, albo otwórz skrzynię z nagrodami.'),
      },
      {
        target: 'pet-needs',
        title: t('Potrzeby'),
        body: t('Karmienie i zabawa. Zadbaj o nie, żeby zwierzak był w dobrej formie.'),
      },
      {
        target: 'pet-shelf-tabs',
        title: t('Półka'),
        body: t('Przedmioty podzielone na kategorie. Wybierz kategorię, aby zobaczyć, co masz w ekwipunku.'),
      },
      {
        target: 'pet-shelf',
        title: t('Przedmioty'),
        body: t('Wybierz przedmiot, aby zobaczyć, co robi i jak go użyć.'),
      },
      {
        target: 'pet-actions',
        title: t('Akcje'),
        body: t('Użyj wybranego przedmiotu albo wykonaj akcję dla zwierzaka.'),
      },
    ],
  },
  {
    id: 'recap',
    version: 1,
    match: at('/athlete/recap'),
    steps: [
      {
        target: 'recap-period',
        title: t('Tydzień lub miesiąc'),
        body: t('Wybierz okres, który chcesz podsumować.'),
      },
      {
        target: 'recap-nav',
        title: t('Poprzednie okresy'),
        body: t('Strzałkami przechodzisz do wcześniejszych tygodni lub miesięcy.'),
      },
      {
        target: 'recap-tiles',
        title: t('Liczby okresu'),
        body: t('Treningi, czas, tonaż, serie i inne wskaźniki. Pod każdą liczbą widzisz porównanie z poprzednim okresem.'),
      },
      {
        target: 'recap-lifted',
        title: t('Najwięcej kilogramów'),
        body: t('Ćwiczenia, w których podniosłeś najwięcej w tym okresie.'),
      },
      {
        target: 'recap-share',
        title: t('Udostępnij'),
        body: t('Stwórz obraz z podsumowaniem okresu i udostępnij go.'),
      },
    ],
  },
  {
    id: 'run-detail',
    version: 1,
    match: pathname => pathname !== '/athlete/running/record' && /^\/athlete\/running\/[^/]+$/.test(pathname),
    steps: [
      {
        target: 'run-hero',
        title: t('Bieg'),
        body: t('Nazwa biegu i najważniejsze liczby.'),
      },
      {
        target: 'run-records',
        title: t('Rekordy'),
        body: t('Rekordy osiągnięte podczas tego biegu.'),
      },
      {
        target: 'run-route',
        title: t('Trasa'),
        body: t('Przebieg trasy na mapie.'),
      },
      {
        target: 'run-insights',
        title: t('Wnioski'),
        body: t('Podsumowanie biegu, np. zmiana tempa w drugiej połowie i porównanie z ostatnimi biegami.'),
      },
      {
        target: 'run-splits',
        title: t('Kilometry'),
        body: t('Tempo na każdym kilometrze. Pozwala znaleźć miejsca, w których zwolniłeś albo przyspieszyłeś.'),
      },
    ],
  },
  {
    id: 'run-detail-strava',
    version: 1,
    match: pathname => /^\/athlete\/running\/strava\/[^/]+$/.test(pathname),
    steps: [
      {
        target: 'run-hero',
        title: t('Aktywność ze Stravy'),
        body: t('Nazwa aktywności i najważniejsze liczby.'),
      },
      {
        target: 'run-route',
        title: t('Trasa'),
        body: t('Przebieg trasy na mapie.'),
      },
      {
        target: 'run-strava-extra',
        title: t('Dane ze Stravy'),
        body: t('Dodatkowe informacje z Stravy przy tej aktywności.'),
      },
    ],
  },
  {
    id: 'cycling',
    version: 1,
    match: at('/athlete/cycling'),
    steps: [
      {
        target: 'cycling-start',
        title: t('Nowa jazda'),
        body: t('Rozpocznij jazdę na rowerze stacjonarnym. Jazdy terenowe z GPS są w przygotowaniu.'),
      },
      {
        target: 'cycling-totals',
        title: t('Łącznie'),
        body: t('Suma jazd: czas, dystans i spalone kalorie.'),
      },
      {
        target: 'cycling-history',
        title: t('Historia'),
        body: t('Lista Twoich jazd. Dotknij jazdy, aby zobaczyć szczegóły. Starsze wczytasz przyciskiem pod listą.'),
      },
    ],
  },
  {
    id: 'cycling-detail',
    version: 1,
    match: pathname => /^\/athlete\/cycling\/[^/]+$/.test(pathname),
    steps: [
      {
        target: 'cycling-hero',
        title: t('Jazda'),
        body: t('Nazwa jazdy i najważniejsze liczby.'),
      },
      {
        target: 'cycling-stats',
        title: t('Liczby jazdy'),
        body: t('Czas, dystans i inne dane tej jazdy.'),
      },
      {
        target: 'cycling-notes',
        title: t('Notatki'),
        body: t('Twoje notatki do tej jazdy.'),
      },
      {
        target: 'cycling-delete',
        title: t('Usuń jazdę'),
        body: t('Usunięcie wymaga potwierdzenia.'),
      },
    ],
  },
  {
    id: 'pushups',
    version: 1,
    match: at('/athlete/pushups'),
    steps: [
      {
        target: 'pushups-hero',
        title: t('Twój poziom'),
        body: t('Aktualny poziom i postęp w planie pompek.'),
      },
      {
        target: 'pushups-modes',
        title: t('Tryby'),
        body: t('Test maksymalny ustawia poziom. Wolny trening nie wpływa na plan. Ustawienia są w trzecim wierszu.'),
      },
      {
        target: 'pushups-plan',
        title: t('Plan'),
        body: t('Plan składa się z poziomów trwających kilka dni. Zobacz wszystkie poziomy, aby poznać cały plan.'),
      },
      {
        target: 'pushups-history',
        title: t('Historia sesji'),
        body: t('Poprzednie sesje. Dotknij sesji, aby zobaczyć jej szczegóły.'),
      },
      {
        target: 'pushups-guide',
        title: t('Jak to działa'),
        body: t('Krótki poradnik w rozwijanych punktach.'),
      },
    ],
  },
  {
    id: 'templates',
    version: 1,
    match: at('/athlete/templates'),
    steps: [
      {
        target: 'templates-tabs',
        title: t('Treningi i plany'),
        body: t('Przełączaj się między zapisanymi treningami a planami treningowymi.'),
      },
      {
        target: 'templates-new-workout',
        title: t('Nowy trening'),
        body: t('Utwórz trening od zera i dodaj do niego ćwiczenia.'),
      },
      {
        target: 'templates-list',
        title: t('Twoje szablony'),
        body: t('Edytuj trening przyciskiem ołówka albo usuń go. Usunięcie wymaga potwierdzenia.'),
      },
      {
        target: 'templates-new-plan',
        title: t('Nowy plan'),
        body: t('Na zakładce Plany utwórz nowy plan treningowy.'),
      },
    ],
  },
  {
    id: 'trainers',
    version: 1,
    match: at('/athlete/trainers'),
    steps: [
      {
        target: 'trainers-mine',
        title: t('Twój trener'),
        body: t('Trener prowadzący. Napisz do niego na czacie albo zobacz jego profil.'),
      },
      {
        target: 'trainers-featured',
        title: t('Wyróżniony trener'),
        body: t('Trener polecany przez aplikację. Zobacz profil i sprawdź, czy ma wolne miejsca.'),
      },
      {
        target: 'trainers-filters',
        title: t('Szukaj i filtruj'),
        body: t('Wpisz nazwę, miasto lub specjalizację. Filtry pozwalają wybrać formę współpracy i trenerów z wolnymi miejscami.'),
      },
      {
        target: 'trainers-list',
        title: t('Lista trenerów'),
        body: t('Trenerzy dopasowani do filtrów. Dotknij karty, aby zobaczyć pełny profil.'),
      },
    ],
  },
  {
    id: 'trainer-detail',
    version: 1,
    match: pathname => /^\/athlete\/trainers\/[^/]+$/.test(pathname),
    steps: [
      {
        target: 'trainer-hero',
        title: t('Trener'),
        body: t('Zdjęcie, imię i najważniejsze informacje o trenerze.'),
      },
      {
        target: 'trainer-facts',
        title: t('Szybkie dane'),
        body: t('Najważniejsze dane o trenerze po lewej, a przyciski po prawej.'),
      },
      {
        target: 'trainer-contact',
        title: t('Kontakt'),
        body: t('Napisz na czacie albo zapytaj o współpracę.'),
      },
      {
        target: 'trainer-about',
        title: t('O trenerze'),
        body: t('Opis i specjalizacje trenera.'),
      },
      {
        target: 'trainer-services',
        title: t('Usługi'),
        body: t('Oferta trenera. Przy każdej usłudze możesz zapytać o współpracę.'),
      },
      {
        target: 'trainer-gallery',
        title: t('Zdjęcia z treningów'),
        body: t('Zdjęcia z treningów prowadzonych przez tego trenera.'),
      },
      {
        target: 'trainer-reviews',
        title: t('Opinie'),
        body: t('Opinie innych osób. Jeśli to Twój trener, możesz dodać własną.'),
      },
    ],
  },
  {
    id: 'trainer-panel',
    version: 1,
    match: at('/athlete/trainer-panel'),
    steps: [
      {
        target: 'panel-hero',
        title: t('Panel trenera'),
        body: t('Podopieczni, harmonogram i zapytania w jednym miejscu.'),
      },
      {
        target: 'panel-stats',
        title: t('Liczby'),
        body: t('Najważniejsze liczby Twojej pracy z podopiecznymi.'),
      },
      {
        target: 'panel-inquiries',
        title: t('Zapytania o współpracę'),
        body: t('Nowe prośby o współpracę. Możesz je zaakceptować albo odrzucić.'),
      },
      {
        target: 'panel-schedule',
        title: t('Harmonogram'),
        body: t('Zajęcia w najbliższych 7 dniach.'),
      },
      {
        target: 'panel-athletes',
        title: t('Przegląd podopiecznych'),
        body: t('Lista podopiecznych. Dotknij osoby, aby zobaczyć jej postępy.'),
      },
    ],
  },
  {
    id: 'trainer-athlete',
    version: 1,
    match: pathname => /^\/athlete\/trainer-panel\/[^/]+$/.test(pathname),
    steps: [
      {
        target: 'trainerathlete-hero',
        title: t('Podopieczny'),
        body: t('Imię i najważniejsze informacje z profilu podopiecznego.'),
      },
      {
        target: 'trainerathlete-tabs',
        title: t('Zakładki'),
        body: t('Przegląd, treningi, żywienie i nagrody. Zakładka jest zapisana w adresie, więc powrót z treningu otwiera tę samą zakładkę.'),
      },
      {
        target: 'trainerathlete-content',
        title: t('Treść zakładki'),
        body: t('Przegląd pokazuje cele i pomiary. Pozostałe zakładki pokazują treningi, żywienie i nagrody podopiecznego.'),
      },
    ],
  },
  {
    id: 'workout-plans',
    version: 1,
    match: at('/athlete/workout-plans'),
    steps: [
      {
        target: 'workoutplans-tabs',
        title: t('Aktywne i archiwum'),
        body: t('Aktywne plany są na pierwszej zakładce, a zarchiwizowane na drugiej.'),
      },
      {
        target: 'workoutplans-coach',
        title: t('Plan szyty na miarę'),
        body: t('Trener przygotuje plan dopasowany do Ciebie. Znajdź trenera, jeśli chcesz indywidualnej współpracy.'),
      },
      {
        target: 'workoutplans-public',
        title: t('Plany publiczne'),
        body: t('Gotowe plany od trenerów. Dotknij planu, aby zobaczyć szczegóły i go rozpocząć.'),
      },
    ],
  },
  {
    id: 'shop',
    version: 1,
    match: at('/athlete/shop'),
    steps: [
      {
        target: 'shop-banner',
        title: t('Merch'),
        body: t('Bluzy i koszulki na trening i po nim.'),
      },
      {
        target: 'shop-filters',
        title: t('Kategorie'),
        body: t('Wybierz kategorię produktów.'),
      },
      {
        target: 'shop-products',
        title: t('Produkty'),
        body: t('Dotknij produktu, aby zobaczyć zdjęcia i kolory, a potem przejść do sklepu.'),
      },
    ],
  },
  {
    id: 'shopping-list',
    version: 1,
    match: at('/athlete/shopping-list'),
    steps: [
      {
        target: 'shopping-add',
        title: t('Dodaj pozycję'),
        body: t('Wpisz produkt ręcznie, np. 2 kg ziemniaków.'),
      },
      {
        target: 'shopping-tobuy',
        title: t('Do kupienia'),
        body: t('Produkty, których jeszcze nie masz. Zaznacz pozycję, gdy ją kupisz.'),
      },
      {
        target: 'shopping-bought',
        title: t('W koszyku'),
        body: t('Kupione produkty. Odznacz pozycję, aby wróciła do listy zakupów.'),
      },
    ],
  },
  {
    id: 'whats-new',
    version: 1,
    match: at('/athlete/whats-new'),
    steps: [
      {
        target: 'whatsnew-list',
        title: t('Nowości'),
        body: t('Zmiany w aplikacji, od najnowszych. Świeżo dodane wpisy są wyróżnione.'),
      },
    ],
  },
  {
    id: 'profile-edit',
    version: 1,
    match: at('/athlete/you/edit'),
    steps: [
      {
        target: 'profile-email',
        title: t('Adres e-mail'),
        body: t('Adres konta. Nowy adres wpiszesz w polu poniżej i zatwierdzisz przyciskiem.'),
      },
      {
        target: 'profile-personal',
        title: t('Dane osobowe'),
        body: t('Imię, płeć i data urodzenia. Te dane widzą znajomi i trener.'),
      },
      {
        target: 'profile-body',
        title: t('Ciało i trening'),
        body: t('Wzrost, waga i poziom zaawansowania.'),
      },
      {
        target: 'profile-city',
        title: t('Miasto'),
        body: t('Miasto, według którego znajdziesz trenerów w okolicy.'),
      },
      {
        target: 'profile-social',
        title: t('Media społecznościowe'),
        body: t('Linki do Twoich profili w mediach społecznościowych.'),
      },
      {
        target: 'profile-save',
        title: t('Zapisz'),
        body: t('Przycisk staje się aktywny, gdy coś zmienisz.'),
      },
    ],
  },
  {
    id: 'workout-create',
    version: 1,
    match: at('/athlete/workouts/create'),
    steps: [
      {
        target: 'editor-details',
        title: t('Szczegóły treningu'),
        body: t('Nazwa, poziom, opis i zdjęcie treningu.'),
      },
      {
        target: 'editor-exercises',
        title: t('Ćwiczenia'),
        body: t('Dodaj ćwiczenia z biblioteki i ustaw w każdym serie oraz powtórzenia.'),
      },
      {
        target: 'editor-save',
        title: t('Zapisz'),
        body: t('Zapisz trening, gdy wszystko jest gotowe.'),
      },
    ],
  },
  {
    id: 'workout-detail',
    version: 1,
    match: pathname => pathname !== '/athlete/workouts/create' && /^\/athlete\/workouts\/[^/]+$/.test(pathname),
    steps: [
      {
        target: 'workout-hero',
        title: t('Trening'),
        body: t('Nazwa treningu i najważniejsze informacje o nim.'),
      },
      {
        target: 'workout-actions',
        title: t('Działania'),
        body: t('Zaplanuj trening w kalendarzu albo go edytuj.'),
      },
      {
        target: 'workout-description',
        title: t('Opis'),
        body: t('Opis treningu.'),
      },
      {
        target: 'workout-plan',
        title: t('Plan'),
        body: t('Ćwiczenia w kolejności wykonywania, z seriami i powtórzeniami.'),
      },
    ],
  },
  {
    id: 'workout-edit',
    version: 1,
    match: pathname => /^\/athlete\/workouts\/[^/]+\/edit$/.test(pathname),
    steps: [
      {
        target: 'editor-details',
        title: t('Szczegóły treningu'),
        body: t('Nazwa, poziom, opis i zdjęcie treningu.'),
      },
      {
        target: 'editor-exercises',
        title: t('Ćwiczenia'),
        body: t('Dodaj ćwiczenia z biblioteki i ustaw w każdym serie oraz powtórzenia.'),
      },
      {
        target: 'editor-save',
        title: t('Zapisz'),
        body: t('Zapisz zmiany w treningu.'),
      },
    ],
  },
];

export function findTourForRoute(pathname: string, search: string): TourDef | undefined {
  const params = new URLSearchParams(search);
  return TOURS.find(tour => tour.match(pathname, params));
}
