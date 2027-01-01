import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PRIVACY_POLICY_VERSION } from '@/lib/account';
import { BASE_OPEN_GRAPH } from '@/lib/site-metadata';

const TITLE = 'Polityka prywatności | Leniwa Kluska';
const DESCRIPTION = 'Polityka prywatności aplikacji Leniwa Kluska (Android i przeglądarka)';

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { ...BASE_OPEN_GRAPH, url: '/polityka-prywatnosci', title: TITLE, description: DESCRIPTION },
};

const CONTACT_EMAIL = 'hello@bpcoders.pl';

/**
 * Pełne dane administratora wymagane przez art. 13 RODO: firma, adres, NIP.
 * Puste pole nie jest wyświetlane.
 */
const CONTROLLER_DETAILS = '';

const link = 'text-primary underline-offset-4 hover:underline';

/** Data z wersji dokumentu, a nie z chwili budowania: zmienia się tylko razem z treścią. */
const UPDATED_AT = PRIVACY_POLICY_VERSION.split('-').reverse().join('.');

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8 space-y-4">
      <h2 className="text-xl font-semibold text-gray-900 dark:text-white mt-8 mb-4">{title}</h2>
      {children}
    </section>
  );
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc pl-5 mt-2 space-y-1">{children}</ul>;
}

function ContactLink() {
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className={link}>
      {CONTACT_EMAIL}
    </a>
  );
}

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-8 sm:p-12">
        <Link
          href="/"
          className="inline-flex items-center text-sm text-primary hover:text-primary/80 mb-8 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Powrót do strony głównej
        </Link>

        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">Polityka prywatności</h1>
        <p className="text-sm text-gray-500 mb-8">Aplikacja Leniwa Kluska. Obowiązuje od {UPDATED_AT}</p>

        <div className="prose dark:prose-invert max-w-none text-gray-600 dark:text-gray-300 space-y-6">
          <Section title="1. Informacje ogólne">
            <p>
              Ta polityka wyjaśnia, jakie dane zbiera aplikacja Leniwa Kluska (#leniwakluska), po co to robi, komu je przekazuje, jak długo je przechowuje i jak można je usunąć. Dotyczy aplikacji na Androida, wersji w przeglądarce oraz naszych stron internetowych.
            </p>
          </Section>

          <Section title="2. Administrator danych i kontakt">
            <p>
              Administratorem danych osobowych i wydawcą aplikacji jest BPCoders (
              <a href="https://bpcoders.pl" className={link}>bpcoders.pl</a>).
              {CONTROLLER_DETAILS && ` ${CONTROLLER_DETAILS}.`}
            </p>
            <p>
              W każdej sprawie dotyczącej prywatności i danych osobowych napisz na adres <ContactLink />.
            </p>
          </Section>

          <Section title="3. Jakie dane zbieramy">
            <List>
              <li><strong>Konto:</strong> imię lub nazwa, adres e-mail i hasło (zapisane wyłącznie jako skrót kryptograficzny). Przy logowaniu przez Google otrzymujemy identyfikator konta Google, imię, adres e-mail i zdjęcie profilowe, jeśli konto je udostępnia.</li>
              <li><strong>Tryb gościa:</strong> identyfikator urządzenia, z którym powiązane są zapisane dane. Imię i e-mail nie są wtedy potrzebne.</li>
              <li><strong>Profil:</strong> płeć, data urodzenia, wzrost, waga, poziom zaawansowania, a opcjonalnie miejscowość, opis, pseudonim, zdjęcie, ulubione siłownie i odnośniki do mediów społecznościowych.</li>
              <li><strong>Aktywność i sprawność fizyczna:</strong> treningi, serie i ciężary, biegi, jazda na rowerze, pompki, rekordy, cele, nawyki i plany.</li>
              <li><strong>Ciało i odżywianie:</strong> pomiary, zdjęcia sylwetki, dziennik posiłków, nawodnienie, cele kaloryczne i diety.</li>
              <li><strong>Dokładna lokalizacja:</strong> trasa biegu i położenie przy wyszukiwaniu siłowni (punkt 4).</li>
              <li><strong>Dane o zdrowiu</strong> z Google Health i Health Connect, tylko po ich połączeniu (punkt 7).</li>
              <li><strong>Treści i kontakty w aplikacji:</strong> wiadomości i załączniki na czacie, posty, zdjęcia i filmy, polubienia, lista znajomych, wyzwania, opinie i odpowiedzi w ankietach.</li>
              <li><strong>Połączone usługi</strong>, jeśli je włączysz. Strava: identyfikator konta, biegi wraz z trasą i tętnem. Spotify: informacja o odtwarzanym utworze i sterowanie odtwarzaniem. Przechowujemy też klucze dostępu do tych usług.</li>
              <li><strong>Dane techniczne:</strong> adres IP, model urządzenia, wersja systemu, przeglądarki i aplikacji, język, strefa czasowa oraz token powiadomień push. Przy rejestracji zapisujemy część z nich razem z datą i wersją zaakceptowanych dokumentów, aby móc wykazać złożone oświadczenie.</li>
            </List>
            <p>
              Podanie danych jest dobrowolne. Imię, e-mail i hasło są konieczne do założenia konta, a pozostałe dane do działania funkcji, które z nich korzystają.
            </p>
          </Section>

          <Section title="4. Uprawnienia urządzenia, w tym lokalizacja" id="lokalizacja">
            <p>
              <strong>Lokalizacja, także w tle.</strong> Gdy rozpoczniesz nagrywanie biegu, aplikacja zbiera dokładną lokalizację GPS, aby zapisać trasę, dystans i tempo. Robi to do zakończenia nagrywania, również gdy jest zminimalizowana lub ekran jest wygaszony; widać wtedy stałe powiadomienie. Poza nagrywaniem biegu lokalizacja nie jest zbierana w tle.
            </p>
            <p>
              Zapisana trasa trafia na nasz serwer. Po zapisaniu biegu jej współrzędne są też wysyłane do firmy Mapbox, która dopasowuje ślad do ścieżek na mapie. Jednorazowo odczytujemy też położenie, aby pokazać siłownie w pobliżu i rozpoznać siłownię przy zapisie treningu. To porównanie odbywa się na telefonie, a z treningiem zapisujemy tylko rozpoznaną siłownię. Lokalizacja nie służy do reklam.
            </p>
            <p>Pozostałe uprawnienia:</p>
            <List>
              <li><strong>Aparat i zdjęcia:</strong> skanowanie kodów kreskowych oraz dodawanie zdjęć, które sam wybierzesz lub zrobisz. Obraz ze skanera kodów nie jest zapisywany.</li>
              <li><strong>Powiadomienia:</strong> przypomnienia, wiadomości i informacje o trwającym treningu.</li>
              <li><strong>Czujnik zbliżeniowy:</strong> liczenie pompek na telefonie.</li>
              <li><strong>Health Connect:</strong> tylko odczyt danych opisanych w punkcie 7.</li>
            </List>
            <p>
              Każdą zgodę możesz cofnąć w ustawieniach telefonu. Nie będzie wtedy działać tylko funkcja, która jej wymaga.
            </p>
          </Section>

          <Section title="5. Cele i podstawy przetwarzania">
            <List>
              <li><strong>Prowadzenie konta i działanie aplikacji</strong>, w tym zapis treningów, statystyki, czat i funkcje społecznościowe: wykonanie umowy (art. 6 ust. 1 lit. b RODO).</li>
              <li><strong>Dane o zdrowiu:</strong> wyraźna zgoda (art. 9 ust. 2 lit. a RODO).</li>
              <li><strong>Lokalizacja, aparat i powiadomienia push:</strong> zgoda udzielana w systemie telefonu (art. 6 ust. 1 lit. a RODO).</li>
              <li><strong>Statystyki Google Analytics:</strong> zgoda (art. 6 ust. 1 lit. a RODO).</li>
              <li><strong>Bezpieczeństwo, zapobieganie nadużyciom, wykazanie złożonych oświadczeń i obrona przed roszczeniami:</strong> nasz prawnie uzasadniony interes (art. 6 ust. 1 lit. f RODO).</li>
              <li><strong>Informacje o nowościach w aplikacji i reklamy w aplikacji:</strong> nasz prawnie uzasadniony interes (art. 6 ust. 1 lit. f RODO). E-maile o nowościach wyłączysz w ustawieniach lub linkiem w wiadomości.</li>
            </List>
            <p>
              Reklamy wyświetlamy sami, bez zewnętrznych sieci reklamowych i bez identyfikatora reklamowego. Mogą być dobierane według rodzaju konta oraz płci i poziomu zaawansowania z profilu. Nie używamy do tego lokalizacji, pomiarów ani danych o zdrowiu. Liczymy wyświetlenia i kliknięcia zbiorczo, bez przypisywania ich do osób.
            </p>
            <p>
              Nie sprzedajemy danych osobowych. Nie podejmujemy zautomatyzowanych decyzji, które wywoływałyby wobec Ciebie skutki prawne lub w podobny sposób istotnie na Ciebie wpływały.
            </p>
          </Section>

          <Section title="6. Komu przekazujemy dane">
            <p><strong>Inni użytkownicy.</strong></p>
            <List>
              <li>Pseudonim, zdjęcie i posty widzą inni użytkownicy.</li>
              <li>Profil z treningami i statystykami jest domyślnie widoczny dla wszystkich, także osób bez konta. Możesz go ograniczyć do znajomych albo ukryć: Ustawienia → Prywatność.</li>
              <li>Przypisany trener widzi Twoje treningi, trasy, pomiary i zdjęcia sylwetki oraz odżywianie. Dane z Google Health i Health Connect widzi tylko po osobnym włączeniu udostępniania.</li>
            </List>
            <p><strong>Dostawcy usług</strong>, w zakresie potrzebnym do działania danej funkcji:</p>
            <List>
              <li><strong>Dostawcy hostingu i poczty e-mail:</strong> przechowywanie danych i wysyłka wiadomości.</li>
              <li><strong>Google:</strong> logowanie, powiadomienia push (Firebase Cloud Messaging), czcionki na stronach internetowych i, po wyrażeniu zgody, Google Analytics w przeglądarce. Powiadomienia w przeglądarce dostarcza jej producent.</li>
              <li><strong>Mapbox i OpenStreetMap:</strong> mapy i dopasowanie tras. Otrzymują adres IP i oglądany obszar mapy, a Mapbox także współrzędne zapisanego biegu.</li>
              <li><strong>OpenRouter</strong> wraz z dostawcami modeli sztucznej inteligencji (m.in. Google, OpenAI, DeepSeek): podsumowania treningów i biegów, głosowy trener biegowy, rozpoznawanie posiłków ze zdjęć oraz wyszukiwanie produktów. Otrzymują tylko dane potrzebne do odpowiedzi: przebieg treningu z nazwą siłowni, wyniki biegu z Twoją notatką, zdjęcie posiłku albo wyszukiwaną frazę lub kod. Nie wysyłamy im imienia, adresu e-mail ani trasy GPS. Nie umieszczaj w notatkach i na zdjęciach posiłków danych, których nie chcesz przekazać.</li>
              <li><strong>ElevenLabs:</strong> zamiana tekstu trenera głosowego na mowę; otrzymuje treść wypowiedzi z wynikami biegu.</li>
              <li><strong>FatSecret i Open Food Facts:</strong> wyszukiwanie produktów; otrzymują frazę lub kod kreskowy.</li>
              <li><strong>Strava i Spotify:</strong> tylko jeśli połączysz z nimi konto.</li>
            </List>
            <p>
              Dane możemy też udostępnić organom publicznym, jeśli wymaga tego prawo.
            </p>
            <p>
              Część dostawców działa poza Europejskim Obszarem Gospodarczym, między innymi w Stanach Zjednoczonych. Przekazanie danych odbywa się wtedy na zasadach z rozdziału V RODO, w szczególności na podstawie decyzji Komisji Europejskiej o odpowiednim stopniu ochrony lub standardowych klauzul umownych. Informacje o zabezpieczeniach uzyskasz, pisząc na <ContactLink />.
            </p>
          </Section>

          <Section title="7. Dane o zdrowiu z Google Health i Health Connect" id="dane-zdrowotne">
            <p>
              Możesz dobrowolnie połączyć aplikację z kontem Google Health albo z usługą Health Connect na telefonie z Androidem. Bez takiego połączenia aplikacja nie pobiera żadnych danych z tych źródeł.
            </p>
            <p>Po połączeniu aplikacja odczytuje wyłącznie:</p>
            <List>
              <li>aktywność dzienną: kroki, dystans, spalone kalorie i minuty aktywności,</li>
              <li>sen: czas snu i łączny czas poszczególnych faz,</li>
              <li>tętno spoczynkowe i zmienność tętna (HRV),</li>
              <li>wagę i zawartość tkanki tłuszczowej,</li>
              <li>treningi: rodzaj, czas trwania, dystans, kalorie i średnie tętno, bez tras GPS.</li>
            </List>
            <p>
              Aplikacja niczego nie zapisuje w Google Health ani w Health Connect. Dane wykorzystujemy tylko do dwóch celów: aby pokazać je w aplikacji obok Twoich treningów i pomiarów oraz aby na podstawie wagi zaproponować Ci dzienny cel kaloryczny. Propozycja jest wyliczana na bieżąco i nie jest zapisywana. Podstawą przetwarzania jest wyraźna zgoda (art. 9 ust. 2 lit. a RODO), wyrażana w aplikacji przed połączeniem źródła. Możesz ją wycofać w każdej chwili, odłączając źródło w ustawieniach.
            </p>
            <p>
              Danych o zdrowiu nie wykorzystujemy do reklam, nie przekazujemy do funkcji opartych na sztucznej inteligencji, nie sprzedajemy i nie udostępniamy innym użytkownikom. Nie służą też do oceny zdolności kredytowej, ubezpieczeniowej ani do decyzji o zatrudnieniu. Przypisany trener widzi je wyłącznie wtedy, gdy sam włączysz przełącznik „Udostępniaj trenerowi”. Jest on domyślnie wyłączony, a zmiana trenera wyłącza udostępnianie. Poza tym dane te są przechowywane na serwerach naszego dostawcy hostingu jako podmiotu przetwarzającego.
            </p>
            <p>
              Korzystanie przez aplikację z informacji otrzymanych z interfejsów API Google i z Health Connect oraz ich przekazywanie jest zgodne z{' '}
              <a href="https://developers.google.com/terms/api-services-user-data-policy" className={link}>
                Zasadami dotyczącymi danych użytkownika w usługach API Google
              </a>{' '}
              oraz zasadami Google Play dotyczącymi uprawnień Health Connect, w tym z wymaganiami ograniczonego wykorzystania (Limited Use).
            </p>
            <p>Jak długo przechowujemy dane o zdrowiu:</p>
            <List>
              <li>odłączenie źródła usuwa od razu wszystko, co z niego pobrano, a w przypadku Google Health także odwołuje dostęp aplikacji do konta Google,</li>
              <li>jeżeli dostęp do Google Health wygaśnie lub zostanie cofnięty po stronie Google, pobrane wcześniej dane są usuwane po 30 dniach,</li>
              <li>usunięcie konta usuwa wszystkie dane o zdrowiu,</li>
              <li>dane o zdrowiu nie są dołączane do standardowych kopii zapasowych bazy.</li>
            </List>
            <p>
              Tymi danymi zarządzasz w aplikacji: Ustawienia → Dane o zdrowiu. Możesz tam odłączyć źródło, pobrać swoje dane i usunąć je wszystkie. Dostęp cofniesz też poza aplikacją: w ustawieniach konta Google oraz w ustawieniach Health Connect na telefonie.
            </p>
          </Section>

          <Section title="8. Jak długo przechowujemy dane">
            <List>
              <li><strong>Dane konta i treści:</strong> do usunięcia ich przez Ciebie lub do usunięcia konta.</li>
              <li><strong>Dane o zdrowiu:</strong> zgodnie z punktem 7.</li>
              <li><strong>Zdjęcia posiłków do analizy:</strong> nie zapisujemy ich na naszym serwerze.</li>
              <li><strong>Strava i Spotify:</strong> odłączenie usuwa klucze dostępu. Biegi pobrane wcześniej ze Stravy zostają do usunięcia konta; wcześniej usuniemy je na Twoją prośbę.</li>
              <li><strong>Tryb gościa:</strong> do usunięcia konta gościa w ustawieniach. Samo odinstalowanie aplikacji nie usuwa danych z serwera.</li>
            </List>
          </Section>

          <Section title="9. Usunięcie konta i danych" id="usuniecie-konta">
            <p>Konto wraz z danymi możesz usunąć w każdej chwili:</p>
            <List>
              <li>w aplikacji: Ustawienia → Konto → Usuń konto,</li>
              <li>
                bez aplikacji, na stronie{' '}
                <Link href="/usun-konto" className={link}>Usuń konto</Link>,
              </li>
              <li>pisząc na <ContactLink /> z adresu przypisanego do konta.</li>
            </List>
            <p>
              Usunięcie jest trwałe. Obejmuje profil, treningi, biegi z trasami, pomiary, zdjęcia, dziennik posiłków, dane o zdrowiu, posty, rozmowy, znajomych i zapis oświadczeń z rejestracji. Na koncie trenera usuwane są też plany i diety przygotowane dla podopiecznych.
            </p>
            <p>Po usunięciu konta mogą pozostać:</p>
            <List>
              <li>opublikowane artykuły, bez nazwy autora,</li>
              <li>zaszyfrowany skrót identyfikatora konta Google Health, bez powiązania z kontem w aplikacji, potrzebny do liczenia połączeń w limicie Google,</li>
              <li>wpisy w dzienniku działań administratorów, jeśli konto było przez nich zmieniane, przechowywane ze względów bezpieczeństwa,</li>
              <li>dane w kopiach zapasowych, do czasu usunięcia danej kopii.</li>
            </List>
          </Section>

          <Section title="10. Bezpieczeństwo">
            <p>
              Połączenie z aplikacją jest szyfrowane (HTTPS). Hasła przechowujemy jako skróty, a klucz dostępu do Google Health w postaci zaszyfrowanej. Dostęp do danych jest ograniczony do właściciela, osób, którym je udostępnia, i upoważnionych administratorów. Z publikowanych zdjęć usuwamy ukryte informacje o miejscu i czasie wykonania. Danych aplikacji nie dołączamy do kopii zapasowej Androida w chmurze.
            </p>
          </Section>

          <Section title="11. Pliki cookies i pamięć urządzenia">
            <p>
              Niezbędne pliki cookies i pamięć urządzenia utrzymują sesję po zalogowaniu, zapamiętują ustawienia i przechowują treningi, które czekają na wysłanie. Google Analytics działa tylko w wersji przeglądarkowej i dopiero po wyrażeniu zgody. Zgodę zmienisz w ustawieniach w grupie „Prywatność”. Aplikacja na Androida nie korzysta z Google Analytics.
            </p>
          </Section>

          <Section title="12. Twoje prawa">
            <p>Masz prawo do:</p>
            <List>
              <li>dostępu do swoich danych i otrzymania ich kopii,</li>
              <li>sprostowania i usunięcia danych,</li>
              <li>ograniczenia przetwarzania,</li>
              <li>przenoszenia danych,</li>
              <li>sprzeciwu wobec przetwarzania opartego na prawnie uzasadnionym interesie,</li>
              <li>wycofania zgody w dowolnym momencie, bez wpływu na zgodność z prawem wcześniejszego przetwarzania,</li>
              <li>
                skargi do Prezesa Urzędu Ochrony Danych Osobowych (<a href="https://uodo.gov.pl" className={link}>uodo.gov.pl</a>).
              </li>
            </List>
            <p>
              Aby skorzystać z tych praw, napisz na <ContactLink />. Odpowiemy najpóźniej w ciągu miesiąca. Historię treningów i dane o zdrowiu pobierzesz też samodzielnie w ustawieniach aplikacji.
            </p>
          </Section>

          <Section title="13. Dzieci i młodzież">
            <p>
              Aplikacja nie jest przeznaczona dla dzieci poniżej 13 lat i nie zbieramy świadomie ich danych. Osoby, które nie ukończyły 16 lat, potrzebują zgody rodzica lub opiekuna prawnego tam, gdzie przetwarzanie opiera się na zgodzie. Jeśli dziecko przekazało nam dane bez takiej zgody, napisz na <ContactLink />, a je usuniemy.
            </p>
          </Section>

          <Section title="14. Zmiany polityki prywatności">
            <p>
              O istotnych zmianach poinformujemy w aplikacji lub e-mailem. Aktualna wersja jest zawsze dostępna na tej stronie.
            </p>
          </Section>

          <p className="text-sm text-gray-500 mt-12 pt-8 border-t border-gray-200 dark:border-gray-700">
            Ostatnia aktualizacja: {UPDATED_AT}
          </p>
        </div>
      </div>
    </div>
  );
}
