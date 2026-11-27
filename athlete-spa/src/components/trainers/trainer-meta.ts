import type { TrainerCard } from '@/lib/types';
import { msg, t } from '@/i18n';

export type CooperationMode = NonNullable<TrainerCard['cooperationMode']>;
export type Availability = NonNullable<TrainerCard['availability']>;
export type ResponseTime = NonNullable<TrainerCard['responseTime']>;

export const MODE_LABEL: Record<CooperationMode, string> = {
  gym: t('Stacjonarnie'),
  online: t('Online'),
  both: t('Stacjonarnie i online'),
};

export const AVAILABILITY: Record<Availability, { label: string; short: string; dot: string; ping: boolean }> = {
  open: { label: t('Przyjmuje nowych podopiecznych'), short: t('Wolne miejsca'), dot: 'bg-volt', ping: true },
  limited: { label: t('Ostatnie wolne miejsca'), short: t('Ostatnie miejsca'), dot: 'bg-food', ping: true },
  closed: { label: t('Chwilowo brak miejsc'), short: t('Brak miejsc'), dot: 'bg-zinc-400', ping: false },
};

export const RESPONSE_LABEL: Record<ResponseTime, string> = {
  hour: t('do godziny'),
  day: t('do 24 h'),
  few_days: t('do 2–3 dni'),
};

// Stored with the inquiry (Polish values); shown translated through `tv()`.
export const INQUIRY_GOALS = [
  msg('Redukcja wagi'),
  msg('Budowa masy'),
  msg('Siła'),
  msg('Kondycja'),
  msg('Powrót po kontuzji'),
  msg('Inny cel'),
] as const;

/** A trainer's card, but only when they chose to publish it. */
export function publishedCard(trainer: { trainerCard?: TrainerCard }): TrainerCard | undefined {
  return trainer.trainerCard?.published ? trainer.trainerCard : undefined;
}
