import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Drumstick, Heart, Zap, type AppIcon } from '@/components/icons';
import { RowChevron } from '@/components/ui/pill';
import type { PetView } from '@/models/types/pet';
import { Progress } from '@/components/ui/progress';
import { t, tc } from '@/i18n';

/** One colour for each need, on the dashboard and on the pet's screen. */
export const NEED_COLOR = { hunger: 'hsl(var(--food))', joy: 'hsl(var(--primary))', form: 'hsl(var(--volt))' } as const;

function Need({ icon: Icon, label, value, color }: { icon: AppIcon; label: string; value: number; color: string }) {
  return (
    <>
      <span className="eyebrow stat-label flex items-center gap-1">
        <Icon aria-hidden className="h-3.5 w-3.5 shrink-0" style={{ color }} />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <RowChevron className="-ml-1 -mr-1.5 h-3.5 w-3.5" />
      </span>
      <span className="num mt-1.5 block text-[1.625rem]">
        {value}
        <span className="text-[0.5em] text-muted-foreground">%</span>
      </span>
      <Progress aria-hidden className="mt-1.5" color={color} value={value} />
    </>
  );
}

/**
 * Trzy potrzeby i zarazem trzy skróty: sytość otwiera jedzenie, radość zabawki,
 * a forma prowadzi do treningów, bo tylko one ją podnoszą.
 */
export function PetNeeds({ pet, onFeed, onPlay }: { pet: PetView; onFeed: () => void; onPlay: () => void }) {
  const cell = 'row-tap block min-w-0 px-3 py-3 text-left first:pl-0 last:pr-0';
  const button = (onClick: () => void, label: string, children: ReactNode) => (
    <button type="button" className={cell} onClick={onClick} aria-label={label}>
      {children}
    </button>
  );

  return (
    <div className="grid grid-cols-3 divide-x divide-border border-y border-border">
      {button(
        onFeed,
        t('Sytość {value}%. Otwórz jedzenie', { value: pet.hunger }),
        <Need icon={Drumstick} label={t('Sytość')} value={pet.hunger} color={NEED_COLOR.hunger} />
      )}
      {button(
        onPlay,
        t('Radość {value}%. Otwórz zabawki', { value: pet.joy }),
        <Need icon={Heart} label={t('Radość')} value={pet.joy} color={NEED_COLOR.joy} />
      )}
      <Link to="/athlete/workouts" className={cell} aria-label={t('Forma {value}%. Przejdź do treningów', { value: pet.form })}>
        <Need icon={Zap} label={tc('zwierzak', 'Forma')} value={pet.form} color={NEED_COLOR.form} />
      </Link>
    </div>
  );
}
