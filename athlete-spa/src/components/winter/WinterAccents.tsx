import { useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Purely decorative winter SVG accents rendered while the admin snow setting is on.
 * Every element uses `aria-hidden` and `pointer-events-none` so navigation, layout,
 * and screen readers remain unaffected.
 */

/** Six-point crystalline snowflake watermark; inherits colour from `currentColor`. */
export function SnowflakeMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden className={cn('pointer-events-none', className)}>
      <g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        {[0, 60, 120, 180, 240, 300].map(angle => (
          <g key={angle} transform={`rotate(${angle} 32 32)`}>
            <line x1="32" y1="32" x2="32" y2="6" />
            <polyline points="26,15 32,20 38,15" />
            <polyline points="27.5,9.5 32,13.5 36.5,9.5" />
          </g>
        ))}
        <polygon points="32,25 38,28.5 38,35.5 32,39 26,35.5 26,28.5" strokeWidth="1.8" />
      </g>
    </svg>
  );
}

/** Tiny four-point frost glint. */
export function FrostSparkle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={cn('pointer-events-none', className)}>
      <path d="M12 1.5 14.3 9.7 22.5 12 14.3 14.3 12 22.5 9.7 14.3 1.5 12 9.7 9.7Z" />
    </svg>
  );
}

/** Subtle arctic frost radial mist at the top of the athlete viewport. */
export function WinterAmbientGlow() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 z-0 h-60 bg-[radial-gradient(ellipse_85%_65%_at_50%_-10%,rgba(56,189,248,0.16),transparent_72%)] dark:bg-[radial-gradient(ellipse_85%_65%_at_50%_-10%,rgba(125,211,252,0.12),transparent_72%)]"
    />
  );
}

/** Soft icy top edge shimmer for hero cards and widgets. */
export function CardFrostHighlight({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-sky-300/75 to-transparent dark:via-sky-200/55',
        className
      )}
    />
  );
}

/*
 * Śnieg na krawędziach. Kształt liczy się w pikselach z prawdziwej szerokości
 * elementu, a nie z rozciąganego viewBoxa: zaspa ma te same garby na telefonie
 * i na tablecie, a czapa trzyma promień zaokrąglenia przycisku. Obrys idzie
 * tylko po wolnej krawędzi śniegu, więc nie dubluje linii, na której leży.
 */

const SNOW_FILL = 'fill-white/95 dark:fill-sky-50/85';
const SNOW_STROKE = 'fill-none stroke-sky-300/60 dark:stroke-sky-200/40';

/** Powtarzalny „los”: ten sam kształt przy każdym renderze i tej samej szerokości. */
function noise(i: number, seed: number): number {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Gładka linia przez punkty: łuki kwadratowe z wierzchołkami w punktach, węzłami w połowie. */
function smoothThrough(points: [number, number][]): string {
  let d = '';
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    d += ` Q${r1(x)} ${r1(y)} ${r1((x + nx) / 2)} ${r1((y + ny) / 2)}`;
  }
  const [lx, ly] = points[points.length - 1];
  return `${d} L${r1(lx)} ${r1(ly)}`;
}

/** Szerokość elementu w pikselach, na bieżąco (obrót ekranu, panel boczny). */
function useWidth<T extends Element>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(Math.round(el.getBoundingClientRect().width));
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Zaspa leżąca na górnej krawędzi (dolny pasek): niskie, nierówne garby. */
function driftPaths(width: number, height: number) {
  const points: [number, number][] = [[0, height - 1.5]];
  let x = 0;
  let i = 0;
  while (x < width) {
    x = Math.min(width, x + 26 + noise(i, 1) * 34);
    const rise = noise(i, 2) < 0.2 ? 1 : 2 + noise(i, 3) * (height - 3.5);
    points.push([x, height - rise]);
    i++;
  }
  points[points.length - 1] = [width, height - 1.5];
  const top = `M0 ${height - 1.5}${smoothThrough(points)}`;
  return { fill: `${top} L${width} ${height} L0 ${height} Z`, stroke: top };
}

/** Śnieg zwisający spod dolnej krawędzi (nagłówek): cienka warstwa i sople. */
function hangPaths(width: number) {
  let bottom = '';
  let x = width;
  let i = 0;
  const base = (k: number) => 2.2 + noise(k, 4) * 1.4;
  bottom += `L${width} ${r1(base(0))}`;
  while (x > 0) {
    const gap = 30 + noise(i, 5) * 46;
    const next = Math.max(0, x - gap);
    // Najpierw kawałek fali, potem (jeśli jest miejsce) sopel.
    const mid = (x + next) / 2;
    bottom += ` Q${r1(mid)} ${r1(base(i + 1) + 0.8)} ${r1(next + Math.min(8, gap / 3))} ${r1(base(i + 2))}`;
    if (next > 6) {
      const w = 3 + noise(i, 6) * 2.5;
      const len = 3.5 + noise(i, 7) * 5.5;
      const right = next + w / 2;
      const left = next - w / 2;
      const b = base(i + 2);
      bottom += ` L${r1(right)} ${r1(b)} Q${r1(right - w * 0.15)} ${r1(b + len * 0.6)} ${r1(next)} ${r1(b + len)} Q${r1(left + w * 0.15)} ${r1(b + len * 0.6)} ${r1(left)} ${r1(b)}`;
    }
    x = next;
    i++;
  }
  bottom += ` L0 ${r1(base(i + 3))}`;
  return { fill: `M0 0 L${width} 0 ${bottom} Z`, stroke: `M${width} 0 ${bottom} L0 0` };
}

/**
 * Śnieg na poziomej krawędzi paska. `edge="top"`: zaspa leży na górnej krawędzi
 * (dolny pasek nawigacji). `edge="bottom"`: śnieg z soplami zwisa spod dolnej
 * krawędzi (nagłówek). Rodzic musi mieć `position: relative`; śnieg przykrywa
 * jego obramowanie po tej stronie.
 */
export function SnowEdge({ edge, className }: { edge: 'top' | 'bottom'; className?: string }) {
  const [ref, width] = useWidth<SVGSVGElement>();
  const height = edge === 'top' ? 8 : 13;
  const paths = width > 0 ? (edge === 'top' ? driftPaths(width, height) : hangPaths(width)) : null;

  return (
    <svg
      ref={ref}
      aria-hidden
      width="100%"
      height={height}
      viewBox={`0 0 ${Math.max(width, 1)} ${height}`}
      className={cn(
        'pointer-events-none absolute inset-x-0 block overflow-visible',
        edge === 'top' ? 'bottom-full' : 'top-full',
        className
      )}
    >
      {paths && (
        <>
          <path d={paths.fill} className={SNOW_FILL} />
          <path d={paths.stroke} className={SNOW_STROKE} strokeWidth="0.8" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

/**
 * Czapa śniegu na górnej krawędzi zaokrąglonego prostokąta (przycisk, awatar).
 * Kładzie się w rodzicu z `position: relative`, obejmuje jego narożniki
 * promieniem `radius`, a od spodu ma nierówną krawędź z kilkoma kroplami.
 * `outset` poszerza czapę o obwódkę rysowaną poza elementem (ring).
 */
export function SnowCap({ radius = 8, outset = 0, seed = 1, className }: { radius?: number; outset?: number; seed?: number; className?: string }) {
  const [ref, width] = useWidth<SVGSVGElement>();
  const lift = 5; // wysokość śniegu nad krawędzią
  const r = radius + outset;
  const height = lift + r + 8;

  let d = '';
  if (width > 0) {
    const W = width;
    // Wierzch: narożnik, drobne garby, narożnik.
    // Garby na przemian wyżej i niżej, żeby wierzch był puszysty, a nie płaski.
    const side = lift + r * 0.5;
    const top: [number, number][] = [[0, side]];
    top.push([0, 1.6], [r * 0.9, 0.6]);
    let x = r * 0.9;
    let i = 0;
    while (x < W - r * 0.9) {
      x = Math.min(W - r * 0.9, x + 6 + noise(i, seed + 10) * 6);
      top.push([x, i % 2 ? 0.2 + noise(i, seed + 11) * 0.8 : 1.6 + noise(i, seed + 11) * 1]);
      i++;
    }
    top.push([W, 1.6], [W, side]);

    // Spód, od prawej do lewej: fala tuż pod krawędzią, przy bokach niżej (narożniki).
    const under: [number, number][] = [[W, side]];
    const drips = [0.3 + noise(1, seed + 12) * 0.15, 0.62 + noise(2, seed + 12) * 0.15];
    const steps = Math.max(4, Math.round(W / 7));
    for (let k = 1; k < steps; k++) {
      const px = W - (W * k) / steps;
      const fromEdge = Math.min(px, W - px);
      const corner = fromEdge < r ? (1 - fromEdge / r) * r * 0.3 : 0;
      const drip = drips.some(p => Math.abs(px / W - p) < 0.5 / steps) ? 3.5 + noise(k, seed + 13) * 2 : 0;
      under.push([px, lift + 2 + noise(k, seed + 14) * 2.2 + corner + drip]);
    }
    under.push([0, side]);

    d = `M${top[0][0]} ${r1(top[0][1])}${smoothThrough(top)}${smoothThrough([top[top.length - 1], ...under])} Z`;
  }

  return (
    <svg
      ref={ref}
      aria-hidden
      height={height}
      viewBox={`0 0 ${Math.max(width, 1)} ${height}`}
      className={cn('pointer-events-none absolute overflow-visible', className)}
      style={{ left: -outset - 1, top: -outset - lift, width: `calc(100% + ${2 * outset + 2}px)` }}
    >
      {d && <path d={d} className="fill-white stroke-sky-300/80 dark:fill-sky-50 dark:stroke-sky-200/60" strokeWidth="0.9" strokeLinejoin="round" />}
    </svg>
  );
}
