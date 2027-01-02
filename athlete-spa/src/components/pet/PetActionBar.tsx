import { Plus, X } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import type { PetItem, PetState, PetView } from '@/models/types/pet';
import { formatNumber, t, tv } from '@/i18n';
import { CoinIcon } from './ItemArt';
import { itemEffect } from './pet-meta';
import { canEat, itemStatus } from './pet-shelf';

/** Co się stanie po dotknięciu przycisku; `buy` to zakup razem z użyciem. */
function labels(item: PetItem, active: boolean, fits: boolean): { use: string; buy: string } {
  if (item.category === 'food') return { use: t('Nakarm'), buy: fits ? t('Kup i nakarm') : t('Do plecaka') };
  if (item.category === 'toy') return { use: t('Baw się'), buy: t('Kup i baw się') };
  if (item.slot) return { use: active ? t('Zdejmij') : t('Załóż'), buy: t('Kup i załóż') };
  if (item.decor === 'background') return { use: t('Ustaw'), buy: t('Kup i ustaw') };
  return { use: active ? t('Schowaj') : t('Postaw'), buy: t('Kup i postaw') };
}

interface PetActionBarProps {
  item: PetItem;
  state: PetState;
  pet: PetView;
  busy: boolean;
  onUse: () => void;
  onBuy: () => void;
  /** Dokupienie jedzenia do plecaka, bez karmienia. */
  onRestock: () => void;
  onClose: () => void;
}

/** Pasek wybranej rzeczy nad dolną nawigacją: jedna akcja pod kciukiem, pupil widoczny u góry. */
export function PetActionBar({ item, state, pet, busy, onUse, onBuy, onRestock, onClose }: PetActionBarProps) {
  const { owned, active } = itemStatus(item, state, pet);
  const missing = item.price - state.balance;
  const fits = item.category !== 'food' || canEat(pet, item);
  const label = labels(item, active, fits);
  const currentBackground = item.decor === 'background' && active;

  let note = itemEffect(item) || tv(item.description);
  if (!owned && missing > 0) note = t('Brakuje {amount} FitCoinów', { amount: formatNumber(missing) });
  else if (owned && !fits) note = t('{name} ma już pełny brzuszek', { name: pet.name });
  else if (currentBackground) note = t('To tło jest teraz w pokoju');

  return (
    <div className="flex items-center gap-1 rounded-lg border border-border bg-popover p-2 shadow-lg" role="region" aria-label={t('Wybrana rzecz')}>
      <button type="button" onClick={onClose} aria-label={t('Odłóż')} className="press grid h-11 w-9 shrink-0 place-items-center text-muted-foreground">
        <X className="h-4 w-4" />
      </button>
      <div className="min-w-0 flex-1 pr-2" aria-live="polite">
        <p className="truncate text-[15px] font-bold leading-tight">{tv(item.name)}</p>
        <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted-foreground">{note}</p>
        {!owned && missing > 0 && <Progress aria-hidden size="sm" className="mt-1.5" value={(state.balance / item.price) * 100} />}
      </div>

      {owned ? (
        <>
          {item.category === 'food' && (
            <Button
              variant="secondary"
              className="shrink-0 gap-1 px-3 text-sm tabular-nums"
              disabled={busy || missing > 0}
              onClick={onRestock}
              aria-label={t('Dokup: {name} za {price} FitCoinów', { name: tv(item.name), price: item.price })}
            >
              <Plus /> {formatNumber(item.price)}
            </Button>
          )}
          {!currentBackground && (
            <Button variant={active ? 'secondary' : 'default'} className="shrink-0 px-4" disabled={busy || !fits} onClick={onUse}>
              {label.use}
            </Button>
          )}
        </>
      ) : (
        <Button
          className="shrink-0 flex-col gap-0.5 px-4"
          disabled={busy || missing > 0}
          onClick={onBuy}
          aria-label={t('{action}: {name} za {price} FitCoinów', { action: label.buy, name: tv(item.name), price: item.price })}
        >
          <span className="text-[11px] font-semibold leading-none">{label.buy}</span>
          <span className="flex items-center gap-1 text-[15px] font-bold leading-none tabular-nums">
            <CoinIcon size={16} /> {formatNumber(item.price)}
          </span>
        </Button>
      )}
    </div>
  );
}
