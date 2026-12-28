import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  color: string;
  angle: number;
  spin: number;
  /** Faza „koziołkowania” — papierek pokazuje raz przód, raz krawędź. */
  tumble: number;
  tumbleSpeed: number;
  round: boolean;
  delay: number;
  life: number;
}

const COLOR_TOKENS = ['--primary', '--food', '--social', '--run', '--foreground'];
const GRAVITY = 900;
const DRAG = 1.5;
const FADE_S = 0.7;

const between = (min: number, max: number) => min + Math.random() * (max - min);

function createParticles(width: number, height: number, colors: string[]): Particle[] {
  const make = (x: number, y: number, angle: number, speed: number, delay: number): Particle => ({
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    width: between(6, 11),
    height: between(8, 15),
    color: colors[Math.floor(Math.random() * colors.length)],
    angle: between(0, Math.PI * 2),
    spin: between(-6, 6),
    tumble: between(0, Math.PI * 2),
    tumbleSpeed: between(5, 12),
    round: Math.random() < 0.25,
    delay,
    life: between(2.2, 3.6),
  });

  // Wybuch zza medalu, a po chwili dwie armatki z dolnych rogów.
  const blast = Array.from({ length: 80 }, () => make(width / 2, height * 0.36, between(0, Math.PI * 2), between(200, 950), 0));
  const reach = Math.min(1700, height * 1.9);
  const cannons = Array.from({ length: 70 }, (_, index) => {
    const left = index % 2 === 0;
    const angle = left ? between(-1.4, -0.95) : between(-Math.PI + 0.95, -Math.PI + 1.4);
    return make(left ? -10 : width + 10, height * 0.95, angle, between(reach * 0.55, reach), between(0.25, 0.6));
  });
  return [...blast, ...cannons];
}

/** Jeden wystrzał konfetti na cały kontener; po opadnięciu ostatniego papierka pętla się zatrzymuje. */
export function ConfettiBurst({ delayMs = 0 }: { delayMs?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const { clientWidth: width, clientHeight: height } = canvas;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * scale;
    canvas.height = height * scale;
    context.scale(scale, scale);

    const styles = getComputedStyle(canvas);
    let particles = createParticles(width, height, COLOR_TOKENS.map(token => `hsl(${styles.getPropertyValue(token).trim()})`));

    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      // Po przycięciu klatek papierki zwalniają, zamiast przeskakiwać.
      const dt = Math.min((now - (last || now)) / 1000, 0.04);
      last = now;
      context.clearRect(0, 0, width, height);

      particles = particles.filter(p => p.life > 0 && p.y < height + 40);
      for (const p of particles) {
        if (p.delay > 0) {
          p.delay -= dt;
          continue;
        }
        const drag = Math.exp(-DRAG * dt);
        p.vx *= drag;
        p.vy = p.vy * drag + GRAVITY * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        p.tumble += p.tumbleSpeed * dt;
        p.life -= dt;

        context.save();
        context.globalAlpha = Math.max(0, Math.min(1, p.life / FADE_S));
        context.translate(p.x, p.y);
        context.rotate(p.angle);
        context.scale(1, Math.cos(p.tumble));
        context.fillStyle = p.color;
        if (p.round) {
          context.beginPath();
          context.arc(0, 0, p.width / 2, 0, Math.PI * 2);
          context.fill();
        } else {
          context.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
        }
        context.restore();
      }

      if (particles.length > 0) frame = requestAnimationFrame(draw);
    };

    const timer = window.setTimeout(() => {
      frame = requestAnimationFrame(draw);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [delayMs]);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
