import { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { RowChevron } from '@/components/ui/pill';
import { GroupHeader } from '@/components/ui/section';
import { tint } from '@/components/rewards/reward-meta';
import type { PetItem, PetItemCategory, PetState, PetView } from '@/models/types/pet';
import { cn } from '@/lib/utils';
import { formatNumber, t, tv } from '@/i18n';
import { CoinIcon } from './ItemArt';
import { ItemPicture } from './ItemPicture';
import { CATEGORY_META } from './pet-meta';
import { itemStatus, shelfGroups, type ShelfGroupId } from './pet-shelf';

const GROUP_TITLE: Record<ShelfGroupId, string> = {
  owned: t('Masz'),
  shop: t('Do kupienia'),
  backgrounds: t('Tła'),
  furniture: t('Meble'),
};

interface TileProps {
  item: PetItem;
  state: PetState;
  pet: PetView;
  selected: boolean;
  onSelect: () => void;
}

/** Tyle zasłania góra (scena z zakładkami) i dół (pasek akcji nad nawigacją), gdy kafel wjeżdża w pole widzenia. */
const CLEAR_OF_BARS = {
  scrollMarginTop: 'calc(var(--app-top) + var(--stage-h, 0px) + 3.75rem)',
  scrollMarginBottom: 'calc(var(--outlet-clearance) + 5.75rem)',
};

function Tile({ item, state, pet, selected, onSelect }: TileProps) {
  const { owned, qty, active } = itemStatus(item, state, pet);
  const affordable = state.balance >= item.price;
  const background = item.decor === 'background';
  const tile = useRef<HTMLButtonElement>(null);

  // Pasek akcji wyrasta na dole i zasłoniłby wybraną rzecz; po zakupie przenosi się ona wyżej, do „Masz”.
  useEffect(() => {
    if (selected) tile.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selected, owned]);

  return (
    <button
      ref={tile}
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      style={CLEAR_OF_BARS}
      className={cn(
        'press-card relative flex min-w-0 flex-col overflow-hidden rounded-lg bg-card text-left ring-2 ring-inset ring-transparent',
        selected && 'ring-primary'
      )}
    >
      <span
        className={cn('grid w-full place-items-center', background ? 'aspect-[16/9]' : 'h-[5.5rem] p-2')}
        style={background ? undefined : { background: `var(--surface-shade), ${tint(CATEGORY_META[item.category].color, 12)}` }}
      >
        <ItemPicture item={item} />
      </span>
      <span className="flex flex-1 flex-col gap-1.5 px-2.5 pb-2.5 pt-2">
        <span className="line-clamp-2 hyphens-auto text-[13px] font-semibold leading-tight">
          {tv(item.name)}
        </span>
        <span className="mt-auto flex items-center gap-1 text-xs font-semibold tabular-nums text-muted-foreground">
          {active ? (
            <span className="text-volt">{item.slot ? t('Na sobie') : t('W pokoju')}</span>
          ) : qty > 0 ? (
            t('W plecaku: {count}', { count: qty })
          ) : owned ? (
            t('Masz')
          ) : (
            <span className={cn('flex items-center gap-1', affordable && 'text-foreground')}>
              <CoinIcon size={15} className={affordable ? undefined : 'opacity-50'} />
              {formatNumber(item.price)}
            </span>
          )}
          {!selected && <RowChevron className="ml-auto h-3.5 w-3.5" />}
        </span>
      </span>
      {active && (
        <span aria-hidden className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-lime text-lime-foreground">
          <Check className="h-3 w-3" strokeWidth={3.5} />
        </span>
      )}
      {/* Zaznaczenie leży na rysunku, bo ten zasłania ramkę kafla. */}
      {selected && <span aria-hidden className="absolute inset-0 rounded-lg ring-2 ring-inset ring-primary" />}
    </button>
  );
}

interface PetShelfProps {
  category: PetItemCategory;
  state: PetState;
  pet: PetView;
  selectedKey: string | null;
  onSelect: (item: PetItem) => void;
}

/** Jedna półka: własne rzeczy i sklep obok siebie, żeby nie skakać między zakładkami. */
export function PetShelf({ category, state, pet, selectedKey, onSelect }: PetShelfProps) {
  return (
    // data-paused: kilkanaście animowanych miniatur kosztuje klatki, a rusza się i tak scena u góry (pet.css).
    <div data-paused className="space-y-5">
      {shelfGroups(category, state, pet).map(group => (
        <section key={group.id}>
          <GroupHeader title={GROUP_TITLE[group.id]} />
          <div className={cn('grid gap-2', group.id === 'backgrounds' ? 'grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))]')}>
            {group.items.map(item => (
              <Tile key={item.key} item={item} state={state} pet={pet} selected={item.key === selectedKey} onSelect={() => onSelect(item)} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
