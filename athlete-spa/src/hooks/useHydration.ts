import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import useSWR from 'swr';
import { toast } from '@/hooks/use-toast';
import { jsonFetcher, useCollection, useCreateDoc, useDeleteDoc, useDoc, useUpdateDoc, useUser } from '@/lib/db-hooks';
import { newObjectId } from '@/lib/object-id';
import {
  goalOfDay,
  mergeDays,
  ownGoalMl,
  portionsMl,
  suggestedGoalMl,
  sumMl,
  type HydrationDay,
  type HydrationDays,
} from '@/lib/hydration';
import { shiftISO, todayISO, weekOf } from '@/lib/iso-day';
import type { DrinkKind, HydrationSettings, UserProfile, WaterEntry } from '@/lib/types';
import { t } from '@/i18n';

/* ---------- What the server's answer does not show yet ---------- */

/**
 * A tap on "+250 ml" shows at once, on every screen, and the write follows.
 * An added drink stays here until a read from the server contains it.
 */
let local: { added: readonly WaterEntry[]; removed: ReadonlySet<string> } = { added: [], removed: new Set() };
const listeners = new Set<() => void>();
/** Creates still on their way: deleting one of them has to wait, or the server would save it after the delete. */
const creating = new Map<string, Promise<unknown>>();

function setLocal(next: Partial<typeof local>): void {
  local = { ...local, ...next };
  listeners.forEach(listener => listener());
}

const dropAdded = (ids: ReadonlySet<string>) => setLocal({ added: local.added.filter(entry => !ids.has(entry.id)) });

function setRemoved(id: string, isRemoved: boolean): void {
  const removed = new Set(local.removed);
  if (isRemoved) removed.add(id);
  else removed.delete(id);
  setLocal({ removed });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const useLocal = () => useSyncExternalStore(subscribe, () => local, () => local);

/* ---------- Reading ---------- */

/** Today's date, still right when the app comes back after midnight. */
export function useToday(): string {
  const [today, setToday] = useState(() => todayISO());
  useEffect(() => {
    const update = () => setToday(todayISO());
    const timer = setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return today;
}

export interface Hydration {
  today: string;
  /** Drinks of the shown day, newest first. */
  entries: WaterEntry[];
  totalMl: number;
  /** Goal of the shown day. */
  goalMl: number;
  /** The goal in force now, own or suggested. */
  currentGoalMl: number;
  ownGoalMl: number | null;
  suggestedMl: number;
  portions: number[];
  weight?: number;
  /** Days of the shown week; with `history` also the past year. */
  days: HydrationDays;
  isLoading: boolean;
  isHistoryLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

/** Drinks of one day (today by default) with its goal; `history` adds the totals of the past year. */
export function useHydration({ date, history = false, enabled = true }: { date?: string; history?: boolean; enabled?: boolean } = {}): Hydration {
  const { user } = useUser();
  const today = useToday();
  const shown = date ?? today;
  const week = useMemo(() => weekOf(shown), [shown]);
  const active = Boolean(user) && enabled;

  const { data: profile } = useDoc<UserProfile>(active ? 'users' : null, user?.uid ?? null);
  const { data, isLoading, error, refetch } = useCollection<WaterEntry>(
    active ? 'waterEntries' : null,
    { ownerId: user?.uid, date: { $gte: week[0], $lte: week[6] } },
    { sort: { at: -1 } }
  );
  const summary = useSWR<{ days: HydrationDay[] }>(
    active && history ? `/api/athlete/hydration/summary?from=${shiftISO(today, -365)}&to=${today}` : null,
    jsonFetcher
  );

  const { added, removed } = useLocal();

  useEffect(() => {
    if (!data || added.length === 0) return;
    const known = new Set(data.map(entry => entry.id));
    if (added.some(entry => known.has(entry.id))) dropAdded(known);
  }, [data, added]);

  // While another week loads, SWR still hands out the previous one.
  const loaded = Boolean(data) && !isLoading;

  const weekEntries = useMemo(() => {
    const known = new Set((data ?? []).map(entry => entry.id));
    const own = added.filter(entry => entry.ownerId === user?.uid && !known.has(entry.id));
    return [...own, ...(data ?? [])]
      .filter(entry => !removed.has(entry.id) && week.includes(entry.date))
      .sort((a, b) => b.at.localeCompare(a.at));
  }, [data, added, removed, week, user?.uid]);

  const days = useMemo(() => {
    const totals = summary.data?.days ?? [];
    // Until the week is in, the drinks at hand may be only the unsent ones, so they fill gaps but correct nothing.
    const dates = loaded ? week : weekEntries.map(entry => entry.date).filter(day => !totals.some(total => total.date === day));
    return mergeDays(totals, weekEntries, dates);
  }, [summary.data, weekEntries, loaded, week]);

  const suggestedMl = suggestedGoalMl({ weight: profile?.weight, gender: profile?.gender });
  const own = ownGoalMl(profile?.hydration);
  const currentGoalMl = own ?? suggestedMl;
  const entries = useMemo(() => weekEntries.filter(entry => entry.date === shown), [weekEntries, shown]);

  return {
    today,
    entries,
    totalMl: sumMl(entries),
    goalMl: goalOfDay(days, shown, today, currentGoalMl),
    currentGoalMl,
    ownGoalMl: own,
    suggestedMl,
    portions: portionsMl(profile?.hydration),
    weight: profile?.weight,
    days,
    isLoading: isLoading && entries.length === 0,
    isHistoryLoading: summary.isLoading && !summary.data,
    error: data ? null : error,
    refetch,
  };
}

/* ---------- Writing ---------- */

export interface DrinkInput {
  amountMl: number;
  drink: DrinkKind;
  date: string;
  at: Date;
  goalMl: number;
}

/** Changes to drinks and settings. Every one works without a network; a refused one says so and is taken back. */
export function useHydrationActions() {
  const { user } = useUser();
  const { createDoc } = useCreateDoc();
  const { updateDoc } = useUpdateDoc();
  const { deleteDoc } = useDeleteDoc();
  const uid = user?.uid;

  /** Returns the drink right away; it is already on the screen. */
  const add = (input: DrinkInput): WaterEntry | null => {
    if (!uid) return null;
    const entry: WaterEntry = { ...input, id: newObjectId(), ownerId: uid, at: input.at.toISOString() };
    setLocal({ added: [entry, ...local.added] });

    const { id, ...body } = entry;
    const saving = createDoc('waterEntries', { ...body, _id: id })
      .catch(() => {
        dropAdded(new Set([id]));
        toast({ id: 'hydration', title: t('Nie udało się zapisać napoju'), description: t('Spróbuj ponownie.'), variant: 'destructive' });
      })
      .finally(() => creating.delete(id));
    creating.set(id, saving);
    return entry;
  };

  const remove = async (id: string): Promise<boolean> => {
    setRemoved(id, true);
    await creating.get(id);
    try {
      await deleteDoc('waterEntries', id);
      dropAdded(new Set([id]));
      return true;
    } catch {
      setRemoved(id, false);
      toast({ title: t('Nie udało się usunąć wpisu'), variant: 'destructive' });
      return false;
    }
  };

  const update = async (id: string, patch: { amountMl: number; drink: DrinkKind; at: Date }): Promise<boolean> => {
    await creating.get(id);
    try {
      await updateDoc('waterEntries', id, { ...patch, at: patch.at.toISOString() });
      return true;
    } catch {
      toast({ title: t('Nie udało się zapisać zmian. Spróbuj ponownie.'), variant: 'destructive' });
      return false;
    }
  };

  const saveSettings = async (settings: HydrationSettings): Promise<boolean> => {
    if (!uid) return false;
    try {
      await updateDoc('users', uid, { hydration: settings });
      return true;
    } catch {
      toast({ title: t('Nie udało się zapisać zmian. Spróbuj ponownie.'), variant: 'destructive' });
      return false;
    }
  };

  return { add, remove, update, saveSettings };
}
