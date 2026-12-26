import type { PetItem } from '@/models/types/pet';
import { ItemArt } from './ItemArt';
import { FurnitureThumb, RoomThumb } from './PetRoom';

/** Rysunek przedmiotu wypełniający rodzica; tła i meble pokazują to, co stanie w pokoju. */
export function ItemPicture({ item }: { item: Pick<PetItem, 'key' | 'decor'> }) {
  if (item.decor === 'background') return <RoomThumb id={item.key} className="h-full w-full" />;
  if (item.decor === 'furniture') return <FurnitureThumb id={item.key} className="h-full w-full" />;
  return <ItemArt itemKey={item.key} size={72} />;
}
