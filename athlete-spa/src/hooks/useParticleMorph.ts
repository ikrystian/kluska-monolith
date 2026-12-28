import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * "Particle Gather" tab switch: the previously active tab icon bursts into
 * particles that fly over the bar and assemble into the newly active icon.
 *
 * Tab icons are marked with `[data-tab-icon]` inside links carrying
 * `aria-current="page"` when active. Particles are drawn on `canvasRef`, which
 * must be positioned inside `containerRef` (it may extend above it).
 */

type Pt = { x: number; y: number };

const PARTICLES = 90;
const DURATION = 760; // ms
const BURST_END = 0.22; // fraction of DURATION spent bursting out
const SETTLE_START = 0.86; // particles fade into the real icon after this

const cache = new Map<string, Pt[]>();

function reduceMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** Points (relative to the icon's centre, CSS px) covering the icon's ink. */
async function sampleIcon(el: HTMLElement): Promise<Pt[]> {
  const rect = el.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  const svg = el.querySelector('svg');
  // Avatar (or anything that is not a line icon): a ring, like its outline.
  if (!svg || el.querySelector('img, [data-slot="avatar"], .rounded-full')) {
    return ring(w, h);
  }

  const key = `${svg.getAttribute('class') ?? ''}|${svg.innerHTML}|${svg.getAttribute('stroke-width')}|${w}x${h}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  clone.setAttribute('stroke', '#000');
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;

  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  await img.decode();

  const scale = 2;
  const c = document.createElement('canvas');
  c.width = w * scale;
  c.height = h * scale;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return ring(w, h);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const { data } = ctx.getImageData(0, 0, c.width, c.height);

  const pts: Pt[] = [];
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (data[(y * c.width + x) * 4 + 3] > 140) pts.push({ x: x / scale - w / 2, y: y / scale - h / 2 });
    }
  }
  const out = pts.length ? pts : ring(w, h);
  cache.set(key, out);
  return out;
}

function ring(w: number, h: number): Pt[] {
  const r = Math.min(w, h) / 2 - 1;
  return Array.from({ length: 120 }, (_, i) => {
    const a = (i / 120) * Math.PI * 2;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  });
}

/** Pick `n` points spread evenly over the shape. */
function pick(pts: Pt[], n: number): Pt[] {
  const shuffled = [...pts];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return Array.from({ length: n }, (_, i) => shuffled[i % shuffled.length]);
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function centerIn(el: HTMLElement, box: DOMRect): Pt {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top };
}

export function useParticleMorph(
  containerRef: RefObject<HTMLElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  activeKey: string | null
) {
  const prevKey = useRef<string | null>(null);
  const cleanup = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    const from = prevKey.current;
    prevKey.current = activeKey;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!from || !activeKey || from === activeKey || !container || !canvas || reduceMotion()) return;

    const fromIcon = container.querySelector<HTMLElement>(`[data-tab-key="${from}"] [data-tab-icon]`);
    const toLink = container.querySelector<HTMLElement>(`[data-tab-key="${activeKey}"]`);
    const toIcon = toLink?.querySelector<HTMLElement>('[data-tab-icon]');
    if (!fromIcon || !toLink || !toIcon) return;

    cleanup.current?.();
    let cancelled = false;
    let raf = 0;

    // Hide both real icons right away so nothing flashes while we sample.
    fromIcon.style.transition = 'none';
    toIcon.style.transition = 'none';
    fromIcon.style.opacity = '0';
    toIcon.style.opacity = '0';

    const restore = () => {
      for (const el of [fromIcon, toIcon]) {
        el.style.transition = 'opacity 180ms ease-out';
        el.style.opacity = '';
      }
    };

    const clear = () => {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    };

    cleanup.current = () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clear();
      restore();
      cleanup.current = null;
    };

    void (async () => {
      let fromPts: Pt[];
      let toPts: Pt[];
      try {
        [fromPts, toPts] = await Promise.all([sampleIcon(fromIcon), sampleIcon(toIcon)]);
      } catch {
        if (!cancelled) cleanup.current?.();
        return;
      }
      if (cancelled) return;

      const dpr = window.devicePixelRatio || 1;
      const box = canvas.getBoundingClientRect();
      canvas.width = Math.round(box.width * dpr);
      canvas.height = Math.round(box.height * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return cleanup.current?.();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const a = centerIn(fromIcon, box);
      const b = centerIn(toIcon, box);
      const indicator = container.querySelector<HTMLElement>('[data-tab-indicator]');
      const accent = indicator ? getComputedStyle(indicator).backgroundColor : getComputedStyle(toLink).color;
      const ink = getComputedStyle(toLink).color;
      const dist = Math.abs(b.x - a.x);
      const lift = Math.min(46, 14 + dist * 0.18);

      const src = pick(fromPts, PARTICLES);
      const dst = pick(toPts, PARTICLES).sort(() => Math.random() - 0.5);
      const parts = src.map((s, i) => {
        const angle = Math.atan2(s.y, s.x) + (Math.random() - 0.5) * 0.9;
        const burst = 6 + Math.random() * 14;
        const sx = a.x + s.x;
        const sy = a.y + s.y;
        return {
          sx,
          sy,
          bx: sx + Math.cos(angle) * burst,
          by: sy + Math.sin(angle) * burst,
          tx: b.x + dst[i].x,
          ty: b.y + dst[i].y,
          lift: lift * (0.6 + Math.random() * 0.8),
          delay: Math.random() * 0.18,
          size: 0.9 + Math.random() * 0.9,
        };
      });

      const start = performance.now();
      let oldShown = false;
      const frame = (now: number) => {
        if (cancelled) return;
        const t = Math.min(1, (now - start) / DURATION);
        ctx.clearRect(0, 0, box.width, box.height);

        if (!oldShown && t > 0.45) {
          oldShown = true;
          fromIcon.style.transition = 'opacity 260ms ease-out';
          fromIcon.style.opacity = '';
        }
        if (t >= SETTLE_START && toIcon.style.opacity === '0') {
          toIcon.style.transition = `opacity ${Math.round(DURATION * (1 - SETTLE_START))}ms ease-out`;
          toIcon.style.opacity = '';
        }

        const fade = t < SETTLE_START ? 1 : 1 - (t - SETTLE_START) / (1 - SETTLE_START);
        for (const p of parts) {
          let x: number;
          let y: number;
          let travel = 0;
          if (t < BURST_END) {
            const k = easeOut(t / BURST_END);
            x = p.sx + (p.bx - p.sx) * k;
            y = p.sy + (p.by - p.sy) * k;
          } else {
            const span = 1 - BURST_END - p.delay - 0.06;
            const raw = Math.min(1, Math.max(0, (t - BURST_END - p.delay) / span));
            travel = easeInOut(raw);
            // Quadratic arc over the bar from the burst point to the target.
            const cx = (p.bx + p.tx) / 2;
            const cy = Math.min(p.by, p.ty) - p.lift;
            const u = 1 - travel;
            x = u * u * p.bx + 2 * u * travel * cx + travel * travel * p.tx;
            y = u * u * p.by + 2 * u * travel * cy + travel * travel * p.ty;
          }
          // Mid-flight particles glow in the accent; they land in the icon colour.
          const flying = travel > 0 && travel < 0.92;
          ctx.globalAlpha = fade;
          ctx.fillStyle = flying ? accent : ink;
          const s = flying ? p.size * 1.25 : p.size;
          ctx.fillRect(x - s / 2, y - s / 2, s, s);
        }
        ctx.globalAlpha = 1;

        if (t < 1) {
          raf = requestAnimationFrame(frame);
        } else {
          clear();
          restore();
          cleanup.current = null;
        }
      };
      raf = requestAnimationFrame(frame);
    })();
  }, [activeKey, containerRef, canvasRef]);

  useEffect(() => () => cleanup.current?.(), []);
}
