import { Link2, Unlink2 } from '@/components/icons';
import { cn } from '@/lib/utils';
import { haptic } from '@/lib/haptics';
import { t } from '@/i18n';

/** „A1”: the exercise's place in its superset. */
export function SupersetBadge({ label, className }: { label: string | null | undefined; className?: string }) {
  if (!label) return null;
  return (
    <span
      title={t('Superseria {label}', { label })}
      className={cn(
        'inline-flex h-5 shrink-0 items-center rounded-md border border-primary/50 bg-primary/10 px-1.5 text-[11px] font-bold leading-none tabular-nums text-foreground',
        className
      )}
    >
      <span className="sr-only">{t('Superseria')} </span>
      {label}
    </span>
  );
}

/** Sits between two exercises: joins them into a superset or splits them. */
export function SupersetLinkButton({ linked, onToggle, className }: { linked: boolean; onToggle: () => void; className?: string }) {
  const Icon = linked ? Unlink2 : Link2;
  return (
    <button
      type="button"
      onClick={() => {
        haptic('tap');
        onToggle();
      }}
      className={cn(
        'press mx-auto flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold',
        linked ? 'border-primary/50 text-primary' : 'border-dashed border-border text-muted-foreground',
        className
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {linked ? t('Rozłącz superserię') : t('Połącz z następnym')}
    </button>
  );
}
