import { useEffect, useRef } from 'react';

const TAU = Math.PI * 2;

interface Vec {
  x: number;
  y: number;
}

/** Offsets (ox/oy) are nudged away from the pointer and ease back to zero. */
interface Snowflake {
  x: number;
  y: number;
  baseX: number;
  ox: number;
  oy: number;
  radius: number;
  speed: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  alpha: number;
  angle: number;
  spin: number;
  crystal: boolean;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Full-viewport falling snow overlay drawn on a canvas. Purely decorative:
 * pointer-events are disabled, and reduced-motion users get a single static frame.
 */
export function SnowScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointer: Vec = { x: -1e4, y: -1e4 };
    let isDark = document.documentElement.classList.contains('dark');
    let width = 0;
    let height = 0;
    let unit = 1;
    let time = 0;
    let flakes: Snowflake[] = [];

    const populate = () => {
      const area = width * height;
      unit = clamp(Math.min(width, height) / 640, 0.6, 1.35);
      const count = clamp(Math.round(area / 14000), 42, 110);

      flakes = Array.from({ length: count }, (_, index) => {
        const depth = rand(0.35, 1);
        const baseX = rand(0, width);
        const crystal = index % 7 === 0 && depth > 0.65;
        return {
          x: baseX,
          y: rand(0, height),
          baseX,
          ox: 0,
          oy: 0,
          radius: (crystal ? rand(4.5, 7.5) : rand(1.6, 4.2)) * depth,
          speed: rand(26, 68) * (0.45 + 0.65 * depth),
          driftAmp: rand(10, 32) * depth,
          driftFreq: rand(0.45, 1.05),
          phase: rand(0, TAU),
          alpha: (crystal ? rand(0.45, 0.78) : rand(0.32, 0.85)) * (0.5 + 0.5 * depth),
          angle: rand(0, TAU),
          spin: rand(-0.7, 0.7),
          crystal,
        };
      });
    };

    const repel = (flake: Snowflake, dt: number) => {
      const radius = 110 * unit;
      const dx = flake.x + flake.ox - pointer.x;
      const dy = flake.y + flake.oy - pointer.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0 && d2 < radius * radius) {
        const d = Math.sqrt(d2);
        const push = (1 - d / radius) * 200 * unit * dt;
        flake.ox += (dx / d) * push;
        flake.oy += (dy / d) * push;
      }
      const decay = Math.exp(-dt * 2.8);
      flake.ox *= decay;
      flake.oy *= decay;
    };

    const update = (dt: number) => {
      time += dt;
      const wind = Math.sin(time * 0.25) * 14 * unit;

      for (const flake of flakes) {
        flake.y += flake.speed * unit * dt;
        flake.baseX += wind * (flake.radius / 4) * dt;
        flake.angle += flake.spin * dt;

        if (flake.baseX > width + 40) flake.baseX -= width + 80;
        else if (flake.baseX < -40) flake.baseX += width + 80;

        if (flake.y > height + 24 * unit) {
          flake.y = -24 * unit;
          flake.baseX = rand(0, width);
          flake.ox = 0;
          flake.oy = 0;
        }

        flake.x = flake.baseX + Math.sin(time * flake.driftFreq + flake.phase) * flake.driftAmp * unit;
        repel(flake, dt);
      }
    };

    const drawCrystalArms = (r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const ex = cos * r;
        const ey = sin * r;
        ctx.moveTo(0, 0);
        ctx.lineTo(ex, ey);

        // Small side branches near the tip of each arm
        const bx = cos * r * 0.58;
        const by = sin * r * 0.58;
        const branchLen = r * 0.32;
        for (const side of [-0.65, 0.65]) {
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a + side) * branchLen, by + Math.sin(a + side) * branchLen);
        }
      }
      ctx.stroke();
    };

    const drawCrystal = (x: number, y: number, r: number, angle: number, alpha: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.lineCap = 'round';

      if (!isDark) {
        ctx.strokeStyle = `rgba(56, 114, 172, ${alpha * 0.45})`;
        ctx.lineWidth = Math.max(1.8, r * 0.28);
        drawCrystalArms(r);
      }

      ctx.strokeStyle = isDark
        ? `rgba(228, 242, 255, ${alpha})`
        : `rgba(147, 197, 253, ${Math.min(1, alpha * 1.15)})`;
      ctx.lineWidth = Math.max(1, r * 0.16);
      drawCrystalArms(r);
      ctx.restore();
    };

    const drawPuff = (x: number, y: number, r: number, alpha: number) => {
      // Soft outer halo (cheaper than shadowBlur across dozens of particles)
      ctx.fillStyle = isDark
        ? `rgba(219, 234, 254, ${alpha * 0.24})`
        : `rgba(96, 165, 250, ${alpha * 0.25})`;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.85, 0, TAU);
      ctx.fill();

      ctx.fillStyle = isDark
        ? `rgba(255, 255, 255, ${alpha})`
        : `rgba(147, 197, 253, ${Math.min(1, alpha * 1.05)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();

      if (!isDark) {
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.75})`;
        ctx.beginPath();
        ctx.arc(x - r * 0.18, y - r * 0.18, r * 0.45, 0, TAU);
        ctx.fill();
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      for (const flake of flakes) {
        const x = flake.x + flake.ox;
        const y = flake.y + flake.oy;
        const r = flake.radius * unit;
        if (flake.crystal) {
          drawCrystal(x, y, r, flake.angle, flake.alpha);
        } else {
          drawPuff(x, y, r, flake.alpha);
        }
      }
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      populate();
    };

    const onPointerMove = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    };

    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.classList.contains('dark');
      if (reduceMotion) draw();
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    let last = performance.now();
    let frameId = 0;
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      update(dt);
      draw();
      frameId = requestAnimationFrame(tick);
    };

    resize();
    if (reduceMotion) {
      draw();
    } else {
      frameId = requestAnimationFrame(tick);
    }

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    return () => {
      cancelAnimationFrame(frameId);
      themeObserver.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-30 h-full w-full" />;
}
