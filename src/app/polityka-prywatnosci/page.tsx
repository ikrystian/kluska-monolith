import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BASE_OPEN_GRAPH } from '@/lib/site-metadata';

export const metadata = {
  title: 'Polityka Prywatności | Kluska',
  description: 'Polityka prywatności aplikacji Kluska',
  openGraph: { ...BASE_OPEN_GRAPH, url: '/polityka-prywatnosci', title: 'Polityka Prywatności | Kluska', description: 'Polityka prywatności aplikacji Kluska' },
};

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
        
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-8">Polityka Prywatności</h1>
        
        <div className="prose dark:prose-invert max-w-none text-gray-600 dark:text-gray-300 space-y-6">
          <section>
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mt-8 mb-4">1. Informacje ogólne</h2>
            <p>
              Niniejsza Polityka Prywatności określa zasady przetwarzania i ochrony danych osobowych przekazanych przez Użytkowników w związku z korzystaniem przez nich z serwisu.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mt-8 mb-4">2. Administrator Danych</h2>
            <p>
              Administratorem danych osobowych zawartych w serwisie jest operator platformy. W sprawach związanych z danymi osobowymi można kontaktować się poprzez formularz kontaktowy dostępny w serwisie.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mt-8 mb-4">3. Zbieranie danych</h2>
            <p>
              Serwis zbiera informacje dobrowolnie podane przez użytkownika podczas rejestracji, edycji profilu, czy korzystania z funkcji aplikacji. Mogą one obejmować m.in.: imię i nazwisko, adres e-mail, wizerunek (zdjęcie profilowe) oraz inne dane podane w ramach profilu.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mt-8 mb-4">4. Cel przetwarzania danych</h2>
            <p>
              Dane osobowe przetwarzane są w celu:
            </p>
            <ul className="list-disc pl-5 mt-2 space-y-1">
              <li>świadczenia usług drogą elektroniczną,</li>
              <li>zakładania i zarządzania kontem Użytkownika,</li>
              <li>kontaktowania się z Użytkownikiem,</li>
              <li>zapewnienia bezpieczeństwa i prawidłowego funkcjonowania serwisu.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mt-8 mb-4">5. Pliki Cookies (Ciasteczka)</h2>
            <p>
              Serwis korzysta z plików cookies. Są to pliki tekstowe zapisywane na urządzeniu końcowym Użytkownika, używane w celu ułatwienia korzystania z serwisu, utrzymania sesji po zalogowaniu oraz w celach statystycznych.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mt-8 mb-4">6. Prawa Użytkownika</h2>
            <p>
              Użytkownik ma prawo do:
            </p>
            <ul className="list-disc pl-5 mt-2 space-y-1">
              <li>dostępu do swoich danych,</li>
              <li>ich sprostowania lub usunięcia,</li>
              <li>ograniczenia przetwarzania,</li>
              <li>przenoszenia danych,</li>
              <li>wniesienia sprzeciwu wobec przetwarzania.</li>
            </ul>
          </section>

          <section id="dane-zdrowotne" className="scroll-mt-8">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mt-8 mb-4">7. Dane o zdrowiu z Google Health i Health Connect</h2>
            <p>
              Użytkownik może dobrowolnie połączyć aplikację z kontem Google Health albo z usługą Health Connect na telefonie z Androidem. Bez takiego połączenia aplikacja nie pobiera żadnych danych z tych źródeł.
            </p>
            <p className="mt-4">Po połączeniu aplikacja odczytuje wyłącznie:</p>
            <ul className="list-disc pl-5 mt-2 space-y-1">
              <li>aktywność dzienną: kroki, dystans, spalone kalorie i minuty aktywności,</li>
              <li>sen: czas snu i łączny czas poszczególnych faz,</li>
              <li>tętno spoczynkowe i zmienność tętna (HRV),</li>
              <li>wagę i zawartość tkanki tłuszczowej,</li>
              <li>treningi: rodzaj, czas trwania, dystans, kalorie i średnie tętno, bez tras GPS.</li>
            </ul>
            <p className="mt-4">
              Aplikacja niczego nie zapisuje w Google Health ani w Health Connect. Dane te służą jednemu celowi: pokazaniu ich Użytkownikowi w aplikacji obok jego treningów i pomiarów. Podstawą przetwarzania jest wyraźna zgoda Użytkownika (art. 9 ust. 2 lit. a RODO), wyrażana w aplikacji przed połączeniem źródła. Zgodę można wycofać w każdej chwili, odłączając źródło w ustawieniach.
            </p>
            <p className="mt-4">
              Dane o zdrowiu nie są wykorzystywane do wyświetlania reklam, nie są przekazywane do funkcji opartych na sztucznej inteligencji, nie są sprzedawane ani udostępniane innym użytkownikom. Trener przypisany do Użytkownika widzi je wyłącznie wtedy, gdy Użytkownik sam włączy przełącznik „Udostępniaj trenerowi”; przełącznik jest domyślnie wyłączony, a zmiana trenera wyłącza udostępnianie. Poza trenerem dostęp do danych ma tylko dostawca hostingu jako podmiot przetwarzający.
            </p>
            <p className="mt-4">
              Korzystanie przez aplikację z informacji otrzymanych z interfejsów API Google jest zgodne z Zasadami dotyczącymi danych użytkownika w usługach API Google (Google API Services User Data Policy), w tym z wymaganiami dotyczącymi ograniczonego wykorzystania (Limited Use).
            </p>
            <p className="mt-4">Jak długo przechowujemy dane o zdrowiu:</p>
            <ul className="list-disc pl-5 mt-2 space-y-1">
              <li>odłączenie źródła usuwa od razu wszystko, co z niego pobrano, i odwołuje dostęp aplikacji do konta Google,</li>
              <li>jeżeli dostęp do Google Health wygaśnie lub zostanie cofnięty po stronie Google, pobrane wcześniej dane są usuwane po 30 dniach,</li>
              <li>usunięcie konta usuwa wszystkie dane o zdrowiu,</li>
              <li>dane o zdrowiu nie są dołączane do standardowych kopii zapasowych bazy.</li>
            </ul>
            <p className="mt-4">
              Dostępem do tych danych Użytkownik zarządza w aplikacji, w ustawieniach, w grupie „Dane o zdrowiu”: może tam odłączyć źródło, pobrać swoje dane i usunąć je wszystkie. Dostęp można też cofnąć poza aplikacją: na koncie Google (Bezpieczeństwo → Połączenia z aplikacjami i usługami innych firm) oraz w ustawieniach Health Connect na telefonie.
            </p>
            <p className="mt-4">
              Dane o zdrowiu są szyfrowane w trakcie przesyłania, a klucz dostępu do konta Google jest przechowywany w postaci zaszyfrowanej.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mt-8 mb-4">8. Zmiany w Polityce Prywatności</h2>
            <p>
              Zastrzegamy sobie prawo do wprowadzania zmian w niniejszej Polityce Prywatności. O wszelkich zmianach Użytkownicy zostaną poinformowani.
            </p>
          </section>
          
          <p className="text-sm text-gray-500 mt-12 pt-8 border-t border-gray-200 dark:border-gray-700">
            Ostatnia aktualizacja: {new Date().toLocaleDateString('pl-PL')}
          </p>
        </div>
      </div>
    </div>
  );
}
