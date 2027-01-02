import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SceneApi } from './scene';
import { APP } from './content';

const SCHEMES = [
  { id: 'zar', name: 'Żar', color: '#f76833', bg: '#e9521f' },
  { id: 'zmierzch', name: 'Zmierzch', color: '#5c9aff', bg: '#5c9aff' },
  { id: 'zorza', name: 'Zorza', color: '#b780ff', bg: '#b780ff' },
  { id: 'malina', name: 'Malina', color: '#ff57a0', bg: '#ff57a0' },
  { id: 'cytrus', name: 'Cytrus', color: '#21ca86', bg: '#21ca86' },
  { id: 'kreda', name: 'Kreda', color: '#f5f2eb', bg: '#f5f2eb' },
];

/** One stop of the phone. The text holds still while the reader scrolls through `length` screens. */
function Panel({ id, side, shot, alt, children, className = '' }: { id?: string; side: 'left' | 'right' | 'top'; shot: string; alt: string; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`} id={id} data-side={side}>
      <div className="panel-pin">
        <div className="panel-copy">{children}</div>
        <img className="panel-shot" src={`/screens/${shot}.webp`} alt={alt} loading="lazy" />
      </div>
    </section>
  );
}

export function Stage() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<SceneApi | null>(null);
  const [flat, setFlat] = useState(false);
  const [scheme, setScheme] = useState(SCHEMES[0]);

  useEffect(() => {
    const el = root.current!;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const panels = [...el.querySelectorAll<HTMLElement>('.panel')];
    let raf = 0;
    let gone = false;
    let eased = -1;
    let last = 0;
    const pointer: [number, number] = [0, 0];
    const aim: [number, number] = [0, 0];

    const position = (): [number, number] => {
      const y = -el.getBoundingClientRect().top;
      const vh = window.innerHeight;
      for (let i = 0; i < panels.length; i++) {
        const start = panels[i].offsetTop;
        const end = start + panels[i].offsetHeight - vh;
        if (y <= end || i === panels.length - 1) return [i, Math.min(1, Math.max(0, (y - start) / Math.max(1, end - start)))];
        const next = panels[i + 1].offsetTop;
        if (y < next) return [i + (y - end) / (next - end), 1];
      }
      return [0, 0];
    };

    const frame = (ms: number) => {
      raf = requestAnimationFrame(frame);
      const [p, q] = position();
      const dt = Math.min(0.25, (ms - last) / 1000);
      last = ms;
      const aimBy = 1 - Math.exp(-4 * dt);
      // the phone follows the scroll with a little weight; once close, it locks on
      eased = eased < 0 || calm ? p : Math.abs(p - eased) < 0.002 ? p : eased + (p - eased) * (1 - Math.exp(-10 * dt));
      pointer[0] += (aim[0] - pointer[0]) * aimBy;
      pointer[1] += (aim[1] - pointer[1]) * aimBy;
      el.style.backgroundColor = api.current!.update(eased, eased === p ? q : p > eased ? 0 : 1, ms, pointer);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || calm) return;
      aim[0] = (e.clientX / window.innerWidth) * 2 - 1;
      aim[1] = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      if (e.isIntersecting && api.current) raf = requestAnimationFrame(frame);
    });
    const ro = new ResizeObserver(() => api.current?.resize());

    import('./scene')
      .then(({ createScene }) => {
        if (gone) return;
        api.current = createScene(canvas.current!, calm);
        el.dataset.live = '';
        io.observe(el);
        ro.observe(canvas.current!);
        window.addEventListener('pointermove', move, { passive: true });
      })
      // no WebGL: the same screens are shown as plain pictures next to each text
      .catch(() => !gone && setFlat(true));

    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('pointermove', move);
      api.current?.dispose();
      api.current = null;
    };
  }, []);

  return (
    <div className="stage" ref={root} data-flat={flat || undefined}>
      <div className="stage-view" aria-hidden="true">
        <canvas ref={canvas} />
      </div>

      <div className="stage-panels">
        <section className="panel hero" id="top">
          {/* the phone stands between these two layers */}
          <div className="hero-layer hero-back" aria-hidden="true">
            <span className="hero-word hero-a">Pobij</span>
          </div>
          <div className="hero-layer hero-front">
            <h1>
              <span className="sr-only">Pobij </span>
              <span className="hero-word hero-b">wczoraj.</span>
            </h1>
            <div className="hero-foot">
              <p>Siłownia, bieganie, jedzenie i trener w jednej aplikacji. Za darmo.</p>
              <a href={APP} className="btn">
                Zacznij trening
              </a>
            </div>
          </div>
        </section>

        <Panel id="silownia" side="left" shot="log" alt="Ekran treningu: propozycja 92,5 kg na 8 powtórzeń i lista serii z wynikami z ostatniego razu">
          <h2 className="display">Wiesz, ile dołożyć.</h2>
          <p className="lead">Przy każdej serii czeka wynik z ostatniego razu i propozycja ciężaru na dziś. Przerwa odlicza się sama.</p>
        </Panel>

        <Panel id="bieg" side="right" shot="rundet" alt="Ekran biegu: 6,90 km w 39 minut, tempo 5:27 na kilometr i pobite rekordy">
          <h2 className="display">Biegnij. Reszta się zapisze.</h2>
          <p className="lead">GPS działa przy zgaszonym ekranie, a głos w słuchawkach podaje tempo co kilometr. Starsze biegi pobierzesz ze Stravy.</p>
        </Panel>

        <Panel id="jedzenie" side="left" shot="nutri" alt="Dziennik jedzenia: zostało 520 kcal, pod spodem makro i posiłki dnia">
          <h2 className="display">Zeskanuj. Zjedz. Gotowe.</h2>
          <p className="lead">Kod z opakowania wystarczy, żeby kalorie i makro wpisały się same. Od razu widzisz, ile jeszcze zostało na dziś.</p>
        </Panel>

        <Panel id="ekipa" side="right" shot="chald" alt="Wyścig biegowy do 50 km: Ty 32,4 km, rywal 28,1 km">
          <h2 className="display">Kto pierwszy do 50 km?</h2>
          <p className="lead">Wyzwij znajomego na dystans. Kilometry liczą się same, wygrywa pierwszy na mecie.</p>
        </Panel>

        <Panel id="trener" side="left" shot="chat" alt="Czat z trenerem o ciężarach i planie na niedzielny bieg">
          <h2 className="display">Trener widzi każdą serię.</h2>
          <p className="lead">Układa plan i dietę, śledzi treningi i odpisuje na czacie. Sam prowadzisz ludzi? Panel trenera jest w tej samej aplikacji.</p>
        </Panel>

        <Panel side="left" shot="dash" alt="Ekran główny z planem na dziś" className="schemes">
          <h2 className="display">Ustaw ją po swojemu.</h2>
          <p className="lead">Sześć schematów barw. Wybierz swój, a zmieni się cała aplikacja.</p>
          <div className="swatches" role="group" aria-label="Schemat barw">
            {SCHEMES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={s.id === scheme.id}
                style={{ ['--c' as string]: s.color }}
                onClick={() => {
                  if (s.id === scheme.id) return;
                  setScheme(s);
                  api.current?.setScheme(s.id, s.bg);
                }}
              >
                {s.name}
              </button>
            ))}
          </div>
        </Panel>

        <Panel side="top" shot="health" alt="Ekran zdrowia: kroki, sen i tętno" className="wall">
          <h2 className="display">I cała reszta.</h2>
          <p className="lead">Sen i tętno z zegarka, waga i obwody, cele, odznaki, a nawet zwierzak, który rośnie, gdy trenujesz.</p>
        </Panel>
      </div>
    </div>
  );
}
