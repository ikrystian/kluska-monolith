import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { formatDate, formatDecimal, t } from '@/i18n';
import { fatigueStateOf } from '@/lib/opengym-stats/recovery';

const pct = (f: number) =>
  `${(Math.max(0, Math.min(1, Number(f) || 0)) * 100).toFixed(2).replace(/\.?0+$/, '')}%`;

export interface LegendItem {
  key?: string | number;
  mark?: 'fill' | 'band' | 'tick';
  color?: string;
  opacity?: number;
  label: string;
  value?: string;
  muted?: boolean;
}

export function ChartLegend({ items, className = '' }: { items: LegendItem[]; className?: string }) {
  return (
    <ul className={cn('og-slegend', className)}>
      {items.map((it) => (
        <li key={String(it.key ?? it.label)} className={it.muted ? 'muted' : undefined}>
          <span
            className={cn('og-slegend-m', it.mark || 'fill')}
            style={
              it.color || it.opacity != null
                ? ({ '--m': it.color, opacity: it.opacity } as React.CSSProperties)
                : undefined
            }
            aria-hidden="true"
          />
          <span>{it.label}</span>
          {it.value != null && <span className="og-slegend-v">{it.value}</span>}
        </li>
      ))}
    </ul>
  );
}

export function BarRow({
  label,
  value,
  fill = 0,
  band = null,
  tick = null,
  tone = 'neutral',
  ariaLabel,
  className = '',
}: {
  label: ReactNode;
  value: ReactNode;
  fill?: number;
  band?: [number, number] | null;
  tick?: number | null;
  tone?: 'neutral' | 'acc' | 'below' | 'in' | 'above';
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div className={cn('og-sbar-row', tone, className)} role="group" aria-label={ariaLabel}>
      <span className="og-sbar-n">{label}</span>
      <span className="og-sbar-t" aria-hidden="true">
        {band && (
          <span
            className="og-sbar-band"
            style={{
              insetInlineStart: pct(band[0]),
              width: pct(Math.max(0, band[1] - band[0])),
            }}
          />
        )}
        <span className="og-sbar-f" style={{ width: pct(fill) }} />
        {tick != null && (
          <span className="og-sbar-tick" style={{ insetInlineStart: `calc(${pct(tick)} - 1px)` }} />
        )}
      </span>
      <span className="og-sbar-v">{value}</span>
    </div>
  );
}

export interface StackPart {
  key: string | number;
  label: string;
  n: number;
  share: number;
  color: string;
  opacity?: number;
}

export function StackBar({
  parts,
  ariaLabel,
  fmtValue = (p) => String(p.n),
}: {
  parts: StackPart[];
  ariaLabel: string;
  fmtValue?: (p: StackPart) => string;
}) {
  const shown = parts.filter((p) => p.share > 0);
  return (
    <div>
      <div
        className="og-sstack-bar"
        role="img"
        aria-label={`${ariaLabel}: ${parts.map((p) => `${p.label} ${fmtValue(p)}`).join(', ')}`}
      >
        {shown.map((p) => (
          <span
            key={p.key}
            style={{ flexGrow: p.share, background: p.color, opacity: p.opacity }}
          />
        ))}
      </div>
      <ChartLegend
        className="og-sstack-legend"
        items={parts.map((p) => ({
          key: p.key,
          mark: 'fill',
          color: p.color,
          opacity: p.opacity,
          label: p.label,
          value: fmtValue(p),
          muted: !(p.share > 0),
        }))}
      />
    </div>
  );
}

export function FatigueBar({ value }: { value: number }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  const at = `clamp(0px, calc(${percent}% - 1.5px), calc(100% - 3px))`;
  const atValue = `clamp(16px, ${percent}%, calc(100% - 16px))`;
  const state = fatigueStateOf(value);
  const stateLabel =
    state === 'ready' ? t('Gotowe') : state === 'recovering' ? t('Regeneruje się') : t('Zmęczone');

  return (
    <div>
      <div className="og-fbarwrap">
        <div className="og-fbar" role="img" aria-label={`${t('Zmęczenie')}: ${percent}% · ${stateLabel}`}>
          <span className="zone ready" />
          <span className="zone recovering" />
          <span className="zone fatigued" />
        </div>
        <span className="knob" style={{ insetInlineStart: at }} />
        <span className="fval" style={{ insetInlineStart: atValue }}>
          {percent}%
        </span>
      </div>
      <div className="og-fends">
        <span>0%</span>
        <span>100%</span>
      </div>
      <div className="og-fzones">
        <span className="z ready">{t('Gotowe')}</span>
        <span className="z recovering">{t('Regeneruje się')}</span>
        <span className="z fatigued">{t('Zmęczone')}</span>
      </div>
    </div>
  );
}

export interface LinePoint {
  t: number;
  y: number;
  note?: string;
}

const W = 340;

export function EffortLineChart({
  points,
  h = 140,
  unit = 'RIR',
  color = 'var(--og-gold-ink)',
  invert = true,
  yHint,
  tickPrefix = 'RIR ',
  ariaLabel,
}: {
  points: LinePoint[];
  h?: number;
  unit?: string;
  color?: string;
  invert?: boolean;
  yHint?: string;
  tickPrefix?: string;
  ariaLabel: string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{
    x: number;
    y: number;
    t: number;
    v: number;
    note?: string;
  } | null>(null);

  useLayoutEffect(() => {
    setHover(null);
  }, [points]);

  useLayoutEffect(() => {
    const tip = tipRef.current;
    const wrap = wrapRef.current;
    if (!hover || !tip || !wrap) return;
    const cw = wrap.clientWidth;
    const ch = wrap.clientHeight;
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    const M = 4;
    const cx = (hover.x / W) * cw;
    const cy = (hover.y / h) * ch;
    tip.style.left = `${Math.max(M, Math.min(cw - tw - M, cx - tw / 2))}px`;
    tip.style.top = `${cy < th + 14 ? Math.min(ch - th - M, cy + 14) : M}px`;
  });

  if (!points.length) return null;

  const H = h;
  const P = { l: tickPrefix ? 46 : 34, r: 12, t: yHint ? 24 : 10, b: 22 };
  const single = points.length === 1;
  const pts = single ? [points[0], points[0]] : points;

  let ymin = Math.min(...pts.map((p) => p.y));
  let ymax = Math.max(...pts.map((p) => p.y));
  if (ymin === ymax) {
    ymin -= 1;
    ymax += 1;
  }
  const pad = (ymax - ymin) * 0.12;
  ymin -= pad;
  ymax += pad;

  const t0 = pts[0].t;
  const t1 = pts[pts.length - 1].t || t0 + 1;
  const X = (ts: number) =>
    t1 === t0 ? (P.l + W - P.r) / 2 : P.l + ((ts - t0) / (t1 - t0)) * (W - P.l - P.r);
  const Y = (val: number) => {
    const f = (val - ymin) / (ymax - ymin);
    return P.t + (invert ? f : 1 - f) * (H - P.t - P.b);
  };

  // Y gridlines
  const range = ymax - ymin;
  const raw = range / 3;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  let step = 10 * pow;
  for (const m of [1, 2, 2.5, 5, 10]) {
    if (raw <= m * pow) {
      step = m * pow;
      break;
    }
  }
  const yTicks: number[] = [];
  for (let v0 = Math.ceil(ymin / step) * step; v0 <= ymax + 1e-9; v0 += step) {
    yTicks.push(Math.round(v0 / step) * step || 0);
  }

  // X ticks
  const d0 = new Date(t0);
  const d1 = new Date(t1);
  const xTicks: Array<{ t: number; txt: string; anchor?: 'start' | 'middle' | 'end' }> = [];
  let m = new Date(d0.getFullYear(), d0.getMonth() + 1, 1);
  while (m <= d1) {
    xTicks.push({ t: +m, txt: formatDate(m, 'LLL') });
    m = new Date(m.getFullYear(), m.getMonth() + 1, 1);
  }
  if (xTicks.length === 0 && !single) {
    const spanTicks: Array<{ t: number; txt: string; anchor: 'start' | 'middle' | 'end' }> = [];
    for (let i = 0; i <= 2; i += 1) {
      const tv = t0 + ((t1 - t0) * i) / 2;
      const anchor = i === 0 ? 'start' : i === 2 ? 'end' : 'middle';
      const txt = formatDate(new Date(tv), 'd MMM');
      if (spanTicks.length && spanTicks[spanTicks.length - 1].txt === txt) {
        if (i === 2) spanTicks[spanTicks.length - 1] = { t: tv, txt, anchor };
        continue;
      }
      spanTicks.push({ t: tv, txt, anchor });
    }
    if (spanTicks.length === 1) {
      spanTicks[0] = { ...spanTicks[0], t: (t0 + t1) / 2, anchor: 'middle' };
    }
    xTicks.push(...spanTicks);
  } else if (xTicks.length >= 13) {
    for (const tk of xTicks) {
      tk.txt += ` '${String(new Date(tk.t).getFullYear()).slice(2)}`;
    }
  }
  const every = Math.max(1, Math.ceil(xTicks.length / 7));

  const poly = pts.map((p) => `${X(p.t).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  const gid = `og-effort-${Math.round(t0 % 1e7)}-${H}`;

  const hoverPts = (single ? [points[0]] : points).map((p) => ({
    x: X(p.t),
    y: Y(p.y),
    t: p.t,
    v: p.y,
    note: p.note,
  }));

  const onMove = (clientX: number | undefined) => {
    if (clientX === undefined || !svgRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    const w = r.width || W;
    const vx = ((clientX - r.left) / w) * W;
    let best = hoverPts[0];
    for (const p of hoverPts) {
      if (Math.abs(p.x - vx) < Math.abs(best.x - vx)) best = p;
    }
    setHover(best);
  };

  return (
    <div
      className="og-chart-i"
      ref={wrapRef}
      onMouseMove={(e) => onMove(e.clientX)}
      onMouseDown={(e) => onMove(e.clientX)}
      onMouseLeave={() => setHover(null)}
      onTouchStart={(e) => onMove(e.touches[0]?.clientX)}
      onTouchMove={(e) => onMove(e.touches[0]?.clientX)}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={ariaLabel}
        style={{ aspectRatio: `${W}/${H}` }}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.22" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {yTicks.map((v) => {
          const y = Y(v);
          return (
            <g key={`y-${v}`}>
              <line x1={P.l} y1={y} x2={W - P.r} y2={y} stroke="var(--og-sep)" strokeWidth="0.75" />
              <text
                x={P.l - 5}
                y={y + 3.5}
                textAnchor="end"
                fontSize="9.5"
                fill="var(--og-label-2)"
              >
                {tickPrefix}
                {formatDecimal(v, Number.isInteger(v) ? 0 : 1)}
              </text>
            </g>
          );
        })}

        {xTicks.map((tk, i) => {
          if (i % every !== 0) return null;
          const x = X(tk.t);
          return (
            <g key={`x-${i}`}>
              <line x1={x} y1={P.t} x2={x} y2={H - P.b} stroke="var(--og-sep)" strokeWidth="0.75" />
              <text
                x={x}
                y={H - 7}
                textAnchor={tk.anchor || 'middle'}
                fontSize="9.5"
                fill="var(--og-label-2)"
              >
                {tk.txt}
              </text>
            </g>
          );
        })}

        {yHint && (
          <text x="2" y="11" fontSize="9.5" fill="var(--og-label-2)">
            ↑ {yHint}
          </text>
        )}

        <polygon
          points={`${P.l},${H - P.b} ${poly} ${X(last.t).toFixed(1)},${H - P.b}`}
          fill={`url(#${gid})`}
        />
        <polyline
          points={poly}
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <circle cx={X(last.t)} cy={Y(last.y)} r="4" fill={color} />

        {hover && (
          <g>
            <line
              x1={hover.x}
              y1={P.t}
              x2={hover.x}
              y2={H - P.b}
              stroke="var(--og-label-3)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <line
              x1={P.l}
              y1={hover.y}
              x2={W - P.r}
              y2={hover.y}
              stroke="var(--og-label-3)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle
              cx={hover.x}
              cy={hover.y}
              r="5"
              fill={color}
              stroke="var(--og-surface)"
              strokeWidth="2"
            />
          </g>
        )}
      </svg>

      {hover && (
        <div className="og-ctip" ref={tipRef}>
          {format(new Date(hover.t), 'dd.MM.yyyy')} · {formatDecimal(hover.v, 1)} {unit}
          {hover.note ? ` · ${hover.note}` : ''}
        </div>
      )}
    </div>
  );
}
