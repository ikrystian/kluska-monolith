import type { CSSProperties, ReactNode } from 'react';
import { Bell, Check, Dumbbell, House, LayoutGrid, MessageCircle, Plus, Settings, Users, UtensilsCrossed, type LucideIcon } from 'lucide-react';

export const vars = (v: Record<string, string | number>) => v as CSSProperties;

const TABS: [string, LucideIcon][] = [
  ['Dziś', House],
  ['Trening', Dumbbell],
  ['Dieta', UtensilsCrossed],
  ['', Plus],
  ['Ekipa', Users],
  ['Menu', LayoutGrid],
];

/* Sleek status bar with Dynamic Island, crisp signal, Wi-Fi and battery indicators. */
function PhoneStatusBar() {
  return (
    <div aria-hidden className="phone-statusbar">
      <span className="phone-time">9:41</span>
      <span className="phone-island">
        <span className="phone-speaker" />
        <span className="phone-camera" />
      </span>
      <span className="phone-indicators">
        <svg viewBox="0 0 16 11" className="phone-signal" fill="currentColor">
          <rect x="0.5" y="7" width="2.4" height="3.5" rx="0.8" />
          <rect x="4.3" y="5" width="2.4" height="5.5" rx="0.8" />
          <rect x="8.1" y="2.8" width="2.4" height="7.7" rx="0.8" />
          <rect x="11.9" y="0.5" width="2.4" height="10" rx="0.8" opacity="0.35" />
        </svg>
        <svg viewBox="0 0 15 11" className="phone-wifi" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <path d="M1.5 3.6a8.8 8.8 0 0 1 12 0" />
          <path d="M4 6.2a5.2 5.2 0 0 1 7 0" />
          <circle cx="7.5" cy="9.1" r="1.1" fill="currentColor" stroke="none" />
        </svg>
        <span className="phone-battery">
          <span className="phone-battery-fill" />
        </span>
      </span>
    </div>
  );
}

/* Precision anodized titanium smartphone chassis shared by HTML demos and screenshot devices. */
function PhoneChassis({
  children,
  className = '',
  role,
  'aria-label': ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  role?: 'img';
  'aria-label'?: string;
}) {
  return (
    <div role={role} aria-label={ariaLabel} className={`phone-chassis ${className}`}>
      <span aria-hidden className="phone-btn phone-btn-action" />
      <span aria-hidden className="phone-btn phone-btn-vol-up" />
      <span aria-hidden className="phone-btn phone-btn-vol-dn" />
      <span aria-hidden className="phone-btn phone-btn-power" />
      <div className="phone-oled">
        <PhoneStatusBar />
        <div className="phone-viewport">{children}</div>
        <div aria-hidden className="phone-home-area">
          <span className="phone-home-bar" />
        </div>
        <div aria-hidden className="phone-glass-sheen" />
      </div>
    </div>
  );
}

/* The app's bottom bar, as it sits under every screen. Decorative. */
function AppTabs({ active }: { active: string }) {
  return (
    <div aria-hidden data-tabs className="grid grid-cols-6 border-t border-white/[0.07] bg-paper/95 px-1 backdrop-blur-md">
      {TABS.map(([label, Icon]) =>
        label ? (
          <span key={label} className={`relative flex flex-col items-center gap-1 pb-2 pt-2.5 ${label === active ? 'text-ink' : 'text-ink-3'}`}>
            {label === active && <span className="absolute inset-x-3 top-0 h-[3px] rounded-b-full bg-volt shadow-[0_2px_10px_var(--color-volt)]" />}
            <Icon className="size-[18px]" strokeWidth={label === active ? 2.4 : 1.9} />
            <span className="text-[0.625rem] font-semibold leading-none">{label}</span>
          </span>
        ) : (
          <span key="add" className="grid place-items-center">
            <span className="grid size-10 -translate-y-2 place-items-center rounded-full bg-accent text-on-accent shadow-[0_6px_18px_-3px_color-mix(in_oklab,var(--color-accent)_68%,transparent),inset_0_1px_0_rgba(255,255,255,0.28)]">
              <Icon className="size-5" strokeWidth={2.6} />
            </span>
          </span>
        ),
      )}
    </div>
  );
}

/* One screen of the app: flagship phone hardware frame, #TITLE header, live content, and tab bar. */
export function Phone({
  title,
  tab,
  children,
  className = '',
  label,
}: {
  title: string;
  tab?: string;
  children: ReactNode;
  className?: string;
  label: string;
}) {
  return (
    <PhoneChassis role="img" aria-label={label} className={`screen-phone ${className}`}>
      <div aria-hidden className="flex flex-1 flex-col bg-screen">
        <div className="flex items-center justify-between px-4 pb-2.5 pt-2.5">
          <p className="hash font-display text-[1.375rem] font-extrabold uppercase leading-none tracking-[0.01em]">{title}</p>
          <div className="flex items-center gap-3 text-ink-2">
            <span className="relative">
              <Bell className="size-[16px]" strokeWidth={1.9} />
              <span className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-accent ring-2 ring-screen" />
            </span>
            <MessageCircle className="size-[16px]" strokeWidth={1.9} />
            <Settings className="size-[16px]" strokeWidth={1.9} />
          </div>
        </div>
        <div className="flex-1 space-y-2.5 px-3 pb-3">{children}</div>
        {tab && <AppTabs active={tab} />}
      </div>
    </PhoneChassis>
  );
}

export function Tick({ on, className = 'size-5' }: { on: boolean; className?: string }) {
  return on ? (
    <span key="on" className={`land grid shrink-0 place-items-center rounded-full bg-volt text-on-volt shadow-[0_2px_8px_-2px_color-mix(in_oklab,var(--color-volt)_60%,transparent)] ${className}`}>
      <Check className="size-[62%]" strokeWidth={3.5} />
    </span>
  ) : (
    <span className={`shrink-0 rounded-full border-[1.5px] border-rule-strong ${className}`} />
  );
}

export function Bar({ value, tone = 'var(--color-volt)', className = 'h-1.5' }: { value: number; tone?: string; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-full bg-paper-3 ${className}`}>
      <div className="bar-fill h-full rounded-full" style={{ background: tone, transform: `scaleX(${Math.max(0, Math.min(1, value))})` }} />
    </div>
  );
}

export function Ring({
  value,
  size = 44,
  stroke = 4,
  tone = 'var(--color-volt)',
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  tone?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-paper-3)" strokeWidth={stroke} />
        <circle
          className="ring-live"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tone}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={len}
          strokeDashoffset={len * (1 - Math.max(0, Math.min(1, value)))}
        />
      </svg>
      <span className="relative">{children}</span>
    </span>
  );
}

export const nf = (n: number, digits = 0) => n.toLocaleString('pl-PL', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/* A real screenshot of the app inside the flagship phone chassis. */
export function Device({ shot, alt, className = '', eager = false }: { shot: string; alt: string; className?: string; eager?: boolean }) {
  return (
    <figure className={`device ${className}`}>
      <PhoneChassis>
        <img src={`/screens/${shot}.webp`} alt={alt} width={540} height={960} loading={eager ? 'eager' : 'lazy'} decoding="async" />
      </PhoneChassis>
    </figure>
  );
}
