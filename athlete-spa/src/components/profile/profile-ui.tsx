import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { type LucideIcon } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { sectionTitleClass } from '@/components/ui/section';
import { RowChevron } from '@/components/ui/pill';
import { cn } from '@/lib/utils';

export const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

/** Anchor id for a settings section, from its title ("Powiadomienia" → "s-powiadomienia"). */
export const sectionId = (title: string) =>
  `s-${title
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`;

/** iOS-style grouped list: small caps heading above a rounded card of rows. */
export function SettingsGroup({
  title,
  footer,
  tour,
  children,
}: {
  title: string;
  footer?: ReactNode;
  /** `data-tour` name for the first-run tour (see `lib/tours/tours.ts`). */
  tour?: string;
  children: ReactNode;
}) {
  return (
    <section id={sectionId(title)} data-settings-title={title} data-tour={tour} className="settings-group scroll-mt-[calc(var(--app-top)+3.5rem)]">
      <h2 className={cn(sectionTitleClass, 'mb-3 flex items-baseline gap-2.5')}>{title}</h2>
      <div className="divide-y divide-border border-y border-border">
        {children}
      </div>
      {footer && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{footer}</p>}
    </section>
  );
}

function RowIcon({ icon: Icon, color }: { icon: LucideIcon; color: string }) {
  return (
    <span className="grid w-6 shrink-0 place-items-center" style={{ color }}>
      <Icon className="h-[19px] w-[19px]" strokeWidth={1.9} />
    </span>
  );
}

interface RowBaseProps {
  icon: LucideIcon;
  color: string;
  title: string;
  description?: ReactNode;
}

/** Row with a trailing control (switch, button, status). */
export function SettingsRow({
  icon,
  color,
  title,
  description,
  htmlFor,
  control,
  disabled,
}: RowBaseProps & { htmlFor?: string; control: ReactNode; disabled?: boolean }) {
  return (
    <div className={cn('flex items-center gap-3.5 py-3.5', disabled && 'opacity-60')}>
      <RowIcon icon={icon} color={color} />
      <div className="min-w-0 flex-1">
        <Label htmlFor={htmlFor} className="block cursor-pointer text-sm font-semibold leading-snug">
          {title}
        </Label>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

/** Tappable row that navigates (`to`) or opens something (`onClick`). */
export function SettingsLinkRow({
  icon,
  color,
  title,
  description,
  value,
  to,
  onClick,
}: RowBaseProps & { value?: ReactNode; to?: string; onClick?: () => void }) {
  const content = (
    <>
      <RowIcon icon={icon} color={color} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-snug">{title}</p>
        {description && <p className="mt-0.5 truncate text-xs text-muted-foreground">{description}</p>}
      </div>
      {value !== undefined && <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{value}</span>}
      <RowChevron />
    </>
  );
  const className =
    'flex w-full items-center gap-3.5 py-3.5 text-left transition-colors hover:bg-secondary/50 active:bg-secondary';

  return to ? (
    <Link to={to} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}
