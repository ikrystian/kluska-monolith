import type { PetItem, PetItemCategory, PetSlot, PetState, PetView } from '@/models/types/pet';

/**
 * Półki zwierzaka: co na nich leży, co z tego jest w użyciu i jak wygląda
 * pupil z przymierzaną rzeczą. Czyste funkcje, bez Reacta i bez tłumaczeń.
 */

export interface ItemStatus {
  /** Jedzenie: jest w plecaku. Reszta: kupione na zawsze. */
  owned: boolean;
  /** Sztuki w plecaku, tylko dla jedzenia. */
  qty: number;
  /** Ma to na sobie albo stoi w pokoju. */
  active: boolean;
}

export function itemStatus(item: PetItem, state: PetState, pet: PetView): ItemStatus {
  if (item.category === 'food') {
    const qty = state.inventory.find(entry => entry.itemKey === item.key)?.qty ?? 0;
    return { owned: qty > 0, qty, active: false };
  }
  const active =
    item.decor === 'background'
      ? state.room.background === item.key
      : item.decor === 'furniture'
        ? state.room.furniture.includes(item.key)
        : Boolean(item.slot && pet.equipped[item.slot] === item.key);
  return { owned: state.ownedItems.includes(item.key), qty: 0, active };
}

export type ShelfGroupId = 'owned' | 'shop' | 'backgrounds' | 'furniture';

export interface ShelfGroup {
  id: ShelfGroupId;
  items: PetItem[];
}

/** Rzeczy z jednej półki: najpierw to, co już jest, potem sklep od najtańszego. */
export function shelfGroups(category: PetItemCategory, state: PetState, pet: PetView): ShelfGroup[] {
  const owned = (item: PetItem) => itemStatus(item, state, pet).owned;
  const items = state.catalog
    .filter(item => item.category === category && (item.price > 0 || owned(item)))
    .sort((a, b) => a.price - b.price);
  const ownedFirst = (list: PetItem[]) => [...list.filter(owned), ...list.filter(item => !owned(item))];

  const groups: ShelfGroup[] =
    category === 'decor'
      ? [
          { id: 'backgrounds', items: ownedFirst(items.filter(item => item.decor === 'background')) },
          { id: 'furniture', items: ownedFirst(items.filter(item => item.decor === 'furniture')) },
        ]
      : [
          { id: 'owned', items: items.filter(owned) },
          { id: 'shop', items: items.filter(item => !owned(item)) },
        ];
  return groups.filter(group => group.items.length > 0);
}

export interface PetLook {
  equipped: Partial<Record<PetSlot, string>>;
  background: string;
  furniture: string[];
}

/** Pupil i pokój z przymierzaną rzeczą; bez niej — tak, jak jest naprawdę. */
export function lookWith(item: PetItem | null, state: PetState, pet: PetView): PetLook {
  const look: PetLook = { equipped: pet.equipped, background: state.room.background, furniture: state.room.furniture };
  if (item?.slot) return { ...look, equipped: { ...look.equipped, [item.slot]: item.key } };
  if (item?.decor === 'background') return { ...look, background: item.key };
  if (item?.decor === 'furniture' && !look.furniture.includes(item.key)) return { ...look, furniture: [...look.furniture, item.key] };
  return look;
}

/** Serwer odmawia najedzonemu, chyba że posiłek daje też radość albo połysk. */
export function canEat(pet: Pick<PetView, 'hunger'>, item: PetItem): boolean {
  return pet.hunger < 99 || Boolean(item.joy || item.shineHours);
}

/** Posiłek najbliższy temu, ile brakuje do syta: z plecaka, a z pustego — taki, na który starczy monet. */
export function suggestFood(state: PetState, pet: PetView): PetItem | null {
  const food = state.catalog.filter(item => item.category === 'food');
  const owned = food.filter(item => itemStatus(item, state, pet).owned);
  const choice = owned.length > 0 ? owned : food.filter(item => item.price <= state.balance);
  const missing = 100 - pet.hunger;
  const distance = (item: PetItem) => Math.abs((item.hunger ?? 0) - missing);
  return [...choice].sort((a, b) => distance(a) - distance(b) || a.price - b.price)[0] ?? null;
}

/** Ulubiona zabawka: ta, która daje najwięcej radości. */
export function suggestToy(state: PetState): PetItem | null {
  const toys = state.catalog.filter(item => item.category === 'toy' && state.ownedItems.includes(item.key));
  return toys.sort((a, b) => (b.joy ?? 0) - (a.joy ?? 0))[0] ?? null;
}
