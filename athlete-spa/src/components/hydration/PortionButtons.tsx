import { Plus } from '@/components/icons';
import { formatVolume, volumeParts } from '@/components/hydration/hydration-format';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

/** The athlete's portions as big taps, with "Inne" for any other drink. */
export function PortionButtons({ portions, onAdd, onOther, className }: { portions: number[]; onAdd: (ml: number) => void; onOther?: () => void; className?: string }) {
  const button = 'press flex h-16 min-w-0 flex-col items-center justify-center rounded-lg';
  return (
    <div className={cn('grid gap-2', onOther ? 'grid-cols-4' : 'grid-cols-3', className)} role="group" aria-label={t('Dodaj napój')}>
      {portions.map((ml, index) => {
        const { value, unit } = volumeParts(ml);
        return (
          <button
            // Two portions may be the same size.
            key={index}
            type="button"
            onClick={() => onAdd(ml)}
            aria-label={t('Dodaj {amount} wody', { amount: formatVolume(ml) })}
            className={cn(button, 'bg-primary text-primary-foreground')}
          >
            <span className="num text-[1.5rem]">+{value}</span>
            <span className="mt-0.5 text-[11px] font-semibold">{unit}</span>
          </button>
        );
      })}
      {onOther && (
        <button type="button" onClick={onOther} className={cn(button, 'bg-secondary')}>
          <Plus aria-hidden className="h-5 w-5" />
          <span className="mt-1 text-[11px] font-semibold">{t('Inne')}</span>
        </button>
      )}
    </div>
  );
}
