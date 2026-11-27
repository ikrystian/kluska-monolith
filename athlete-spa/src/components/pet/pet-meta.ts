import { CircleDot, Drumstick, Dumbbell, type LucideIcon } from 'lucide-react';
import type { PetItemCategory, PetMood, PetSlot, PetStage, PetThought, PetView } from '@/models/types/pet';
import { t, tc } from '@/i18n';

export const CATEGORY_META: Record<PetItemCategory, { label: string; color: string }> = {
  food: { label: tc('zwierzak', 'Jedzenie'), color: 'hsl(var(--food))' },
  toy: { label: t('Zabawki'), color: 'hsl(var(--run))' },
  clothes: { label: t('Ubranka'), color: 'hsl(var(--social))' },
  decor: { label: t('Wystrój'), color: 'hsl(var(--volt))' },
};

export const SLOT_LABEL: Record<PetSlot, string> = {
  head: t('Głowa'),
  eyes: t('Oczy'),
  back: t('Plecy'),
  wrists: t('Łapki'),
  feet: t('Stopy'),
};

export const STAGE_LABEL: Record<PetStage, string> = {
  baby: t('Maluch'),
  junior: t('Junior'),
  adult: t('Dorosły'),
  master: t('Mistrz'),
};

export const MOOD_LABEL: Record<PetMood, string> = {
  energetic: t('Pełen energii'),
  happy: t('Zadowolony'),
  hungry: t('Głodny'),
  sad: t('Smutny'),
  lazy: t('Rozleniwiony'),
  sleepy: t('Senny'),
};

/** Co zwierzak mówi w dymku — jego głosem, bez wyrzutów. */
export function petLine(pet: Pick<PetView, 'mood' | 'thought'>): string {
  if (pet.mood === 'sleepy') return t('Zzz… obudź mnie, jak pójdziemy poćwiczyć.');
  if (pet.thought === 'food') return t('Burczy mi w brzuszku. Masz coś dobrego?');
  if (pet.thought === 'workout') return pet.mood === 'lazy' ? t('Trochę się zasiedziałem. Ruszamy się?') : t('Idziemy potrenować?');
  if (pet.thought === 'play') return t('Pobawisz się ze mną?');
  return pet.mood === 'energetic' ? t('Ale mam dziś moc!') : t('Dobrze mi tu z Tobą.');
}

export const THOUGHT_ICON: Record<Exclude<PetThought, null>, LucideIcon> = {
  food: Drumstick,
  play: CircleDot,
  workout: Dumbbell,
};

/** Efekt przedmiotu jednym zdaniem, do wiersza w sklepie. */
export function itemEffect(item: { hunger?: number; joy?: number; holdHours?: number; shineHours?: number }): string {
  const parts: string[] = [];
  if (item.hunger) parts.push(t('+{n} sytości', { n: item.hunger }));
  if (item.joy) parts.push(t('+{n} radości', { n: item.joy }));
  if (item.holdHours) parts.push(t('syci {n} h', { n: item.holdHours }));
  if (item.shineHours) parts.push(t('połysk {n} h', { n: item.shineHours }));
  return parts.join(' · ');
}
