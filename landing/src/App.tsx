import { useEffect, useState } from 'react';
import { Stage } from './Stage';
import { APP, DAY, FAQ, LEGAL } from './content';

function Nav() {
  const [state, setState] = useState<'top' | 'shown' | 'hidden'>('top');
  useEffect(() => {
    let last = window.scrollY;
    const on = () => {
      const y = window.scrollY;
      if (y < 40) setState('top');
      else if (Math.abs(y - last) > 6) setState(y > last ? 'hidden' : 'shown');
      last = y;
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className="nav" data-state={state}>
      <a href="#top" className="brand">
        leniwakluska
      </a>
      <nav aria-label="Główna">
        <a href="#silownia">Siłownia</a>
        <a href="#bieg">Bieg</a>
        <a href="#jedzenie">Jedzenie</a>
        <a href="#ekipa">Ekipa</a>
        <a href="#trener">Trener</a>
      </nav>
      <a href={APP} className="nav-cta">
        Otwórz aplikację
      </a>
    </header>
  );
}

export default function App() {
  return (
    <>
      <Nav />
      <main>
        <Stage />

        <section className="day" aria-labelledby="day-title">
          <h2 id="day-title" className="display">
            Jeden dzień z aplikacją
          </h2>
          <ol className="day-strip" tabIndex={0} aria-label="Plan dnia, przewijany w bok">
            {DAY.map((d) => (
              <li key={d.time} data-night={!d.photo || undefined}>
                <div className="day-photo">
                  {d.photo && <img src={`/photos/${d.photo}.webp`} alt={d.alt} loading="lazy" />}
                  <p className="day-time">{d.time}</p>
                  <img className="day-card" src={`/cards/${d.card}.webp`} alt={d.cardAlt} loading="lazy" />
                </div>
                <p className="day-text">{d.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="price" id="cena" aria-labelledby="price-title">
          <div>
            <h2 id="price-title">0 zł</h2>
            <p className="lead">Cała aplikacja. Bez karty i bez wersji premium.</p>
          </div>
          <div className="faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="finish" aria-labelledby="finish-title">
          <img src="/photos/start-dark.webp" alt="Sportowiec klęczy w pozycji startowej na ciemnym parkiecie" width={1100} height={1650} loading="lazy" />
          <h2 id="finish-title">
            Jutro pobij <span>dzisiaj.</span>
          </h2>
          <a href={APP} className="btn">
            Zacznij trening
          </a>
        </section>
      </main>

      <footer className="foot">
        <p>© {new Date().getFullYear()} Leniwa Kluska. Osoby i liczby na ekranach aplikacji są przykładowe.</p>
        <p>
          <a href={`${LEGAL}/regulamin`}>Regulamin</a>
          <a href={`${LEGAL}/polityka-prywatnosci`}>Polityka prywatności</a>
        </p>
      </footer>
    </>
  );
}
