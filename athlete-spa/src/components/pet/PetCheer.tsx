import { Link } from 'react-router-dom';
import { Gift } from '@/components/icons';
import type { PetWorkoutGain } from '@/models/types/pet';
import { formatNumber, t, tx, plural } from '@/i18n';
import { PetAvatar } from './PetAvatar';
import { STAGE_LABEL } from './pet-meta';
import { RowChevron } from '@/components/ui/pill';

export interface PetCheerProps {
  pet: PetWorkoutGain | null;
  coins: number;
  multiplier?: number;
  weekStreak?: number;
  chest?: boolean;
  /** Co zasiliło konto: „12 400 kg” albo „8,2 km”. */
  effort?: string;
}

/**
 * Podsumowanie treningu oczami zwierzaka: skacze z radości i mówi, ile
 * FitCoins dla niego wpadło. Bez zwierzaka — zachęta do adopcji.
 */
export function PetCheer({ pet, coins, multiplier = 1, weekStreak = 0, chest, effort }: PetCheerProps) {
  if (coins <= 0 && !pet) return null;

  return (
    <Link to="/athlete/pet" className="row-tap flex items-center gap-3 rounded-2xl bg-primary/10 p-3 pr-4">
      <span className="grid h-[88px] w-[88px] shrink-0 place-items-end justify-center">
        <PetAvatar species={pet?.species ?? 'hamster'} stage={pet?.stageUp?.to ?? 'junior'} mood="energetic" action="cheer" size={88} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold leading-snug">
          {pet ? t('{name} się cieszy!', { name: pet.name }) : t('Te monety czekają na pupila')}
        </span>
        <span className="mt-0.5 block text-sm text-muted-foreground">
          {effort ? (
            tx('<b>+{coins} FitCoinów</b> za {effort}', {
              b: children => <span className="font-semibold tabular-nums text-foreground">{children}</span>,
              coins,
              effort,
            })
          ) : (
            <span className="font-semibold tabular-nums text-foreground">+{plural(coins, 'FitCoin', 'FitCoiny', 'FitCoinów')}</span>
          )}
          {multiplier > 1 ? ` · ${t('mnożnik ×{multiplier}', { multiplier: formatNumber(multiplier) })}` : ''}
        </span>
        {multiplier > 1 && weekStreak > 0 && (
          <span className="block text-xs text-muted-foreground">
            {t('{week}. tydzień z rzędu z 3 treningami', { week: weekStreak })}
          </span>
        )}
        {pet?.stageUp && (
          <span className="mt-1 block text-xs font-semibold text-primary">
            {t('Urósł — teraz to {stage}!', { stage: STAGE_LABEL[pet.stageUp.to] })}
          </span>
        )}
        {chest && (
          <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-food">
            <Gift className="h-3.5 w-3.5" /> {t('Skrzynia za rekord do otwarcia')}
          </span>
        )}
        {!pet && <span className="mt-1 block text-xs font-semibold text-primary">{t('Adoptuj zwierzaka')}</span>}
      </span>
      <RowChevron />
    </Link>
  );
}
