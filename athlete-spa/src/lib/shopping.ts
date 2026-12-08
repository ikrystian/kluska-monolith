import { useCallback, useMemo } from 'react';
import useSWR from 'swr';
import { swrFetcher, useCreateDoc, useDeleteDoc, useUpdateDoc, useUser } from '@/lib/db-hooks';
import { formatNumber } from '@/i18n';
import type { RecipeIngredient, ShoppingItem } from '@/lib/types';

const COLLECTION = 'shoppingItems';

/** Where a batch of items comes from — shown under the item so it is clear what to cook. */
export interface ShoppingSource {
  articleId: string;
  articleTitle: string;
}

const UNIT_PATTERN =
  'kg|dag|g|ml|l|szt\\.?|sztuk[ai]?|łyżk(?:a|i|ę)|łyżeczk(?:a|i|ę)|szklank(?:a|i|ę)|ząbek|ząbki|ząbków|plaster(?:ek|ki|ków)?|puszk(?:a|i|ę)|opakowanie|garść|szczypta';
const ITEM_LINE = new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*(${UNIT_PATTERN})?\\s+(.+)$`, 'iu');

/** "2 kg ziemniaków" → { name, amount: 2, unit: 'kg' }. Keep in sync with parseIngredientLine in src/lib/article-recipe.ts. */
export function parseShoppingInput(text: string): RecipeIngredient | null {
  const value = text.trim();
  if (!value) return null;
  const match = ITEM_LINE.exec(value);
  if (match) {
    const amount = Number(match[1].replace(',', '.'));
    if (Number.isFinite(amount) && amount > 0) {
      return { name: match[3].trim().slice(0, 120), amount, ...(match[2] ? { unit: match[2].toLowerCase() } : {}) };
    }
  }
  return { name: value.slice(0, 120) };
}

const normalize = (text: string | undefined) => (text ?? '').trim().toLocaleLowerCase().replace(/\s+/g, ' ');

/** Two entries are the same purchase when name and unit match. */
const sameProduct = (a: RecipeIngredient, b: RecipeIngredient) =>
  normalize(a.name) === normalize(b.name) && normalize(a.unit) === normalize(b.unit);

/** "200 g kurczaka" as shown to people. */
export function formatShoppingEntry({ name, amount, unit }: RecipeIngredient): string {
  return [amount ? formatNumber(amount) : null, unit, name].filter(Boolean).join(' ');
}

export interface AddResult {
  /** New list entries. */
  added: number;
  /** Entries whose amount was added to one already on the list. */
  merged: number;
  /** Entries already on the list that carry nothing more to add. */
  skipped: number;
}

/** One entry per product: repeats inside a batch add their amounts up. */
function combine(entries: RecipeIngredient[]): RecipeIngredient[] {
  const result: RecipeIngredient[] = [];
  for (const entry of entries) {
    const same = result.find(other => sameProduct(other, entry));
    if (same) same.amount = same.amount || entry.amount ? (same.amount ?? 0) + (entry.amount ?? 0) : undefined;
    else result.push({ ...entry });
  }
  return result;
}

/**
 * The shopping list of the signed-in athlete. Changes show up at once and are
 * written behind: the list never waits on the network while shopping.
 */
export function useShoppingList() {
  const { user } = useUser();
  const { createDoc } = useCreateDoc();
  const { updateDoc } = useUpdateDoc();
  const { deleteDoc } = useDeleteDoc();

  const key = useMemo(() => {
    if (!user) return null;
    const params = new URLSearchParams({
      query: JSON.stringify({ ownerId: user.uid }),
      sort: JSON.stringify({ createdAt: 1 }),
    });
    return `/api/db/${COLLECTION}?${params.toString()}`;
  }, [user]);

  const { data, isLoading, mutate } = useSWR<ShoppingItem[]>(key, swrFetcher);
  const items = useMemo(() => data ?? [], [data]);
  const toBuy = useMemo(() => items.filter(item => !item.checked), [items]);
  const bought = useMemo(() => items.filter(item => item.checked), [items]);

  const isOnList = useCallback((entry: RecipeIngredient) => toBuy.some(item => sameProduct(item, entry)), [toBuy]);

  /** Adds entries to the list; one already on it gets the amount added instead of a second line. */
  const addItems = useCallback(
    async (entries: RecipeIngredient[], source?: ShoppingSource): Promise<AddResult> => {
      const result: AddResult = { added: 0, merged: 0, skipped: 0 };
      if (!user) return result;

      const working = items.map(item => ({ ...item }));
      const writes: Promise<unknown>[] = [];

      for (const entry of combine(entries)) {
        const existing = working.find(item => !item.checked && sameProduct(item, entry));
        if (existing) {
          if (!entry.amount) {
            result.skipped += 1;
            continue;
          }
          const fromElsewhere = source?.articleId !== existing.articleId;
          const patch = {
            amount: (existing.amount ?? 0) + entry.amount,
            ...(fromElsewhere ? { articleId: null, articleTitle: null } : {}),
          };
          Object.assign(existing, patch);
          writes.push(updateDoc(COLLECTION, existing.id, patch));
          result.merged += 1;
          continue;
        }

        const body = {
          ownerId: user.uid,
          name: entry.name,
          ...(entry.amount ? { amount: entry.amount, ...(entry.unit ? { unit: entry.unit } : {}) } : {}),
          checked: false,
          ...(source ? { articleId: source.articleId, articleTitle: source.articleTitle } : {}),
        };
        working.push({ ...body, id: `pending-${working.length}`, createdAt: new Date().toISOString() });
        writes.push(createDoc(COLLECTION, body));
        result.added += 1;
      }

      await mutate(working, { revalidate: false });
      try {
        await Promise.all(writes);
      } finally {
        await mutate();
      }
      return result;
    },
    [user, items, mutate, createDoc, updateDoc]
  );

  const setChecked = useCallback(
    async (item: ShoppingItem, checked: boolean) => {
      await mutate(items.map(other => (other.id === item.id ? { ...other, checked } : other)), { revalidate: false });
      try {
        await updateDoc(COLLECTION, item.id, { checked });
      } finally {
        await mutate();
      }
    },
    [items, mutate, updateDoc]
  );

  const remove = useCallback(
    async (targets: ShoppingItem[]) => {
      if (targets.length === 0) return;
      const ids = new Set(targets.map(item => item.id));
      await mutate(items.filter(item => !ids.has(item.id)), { revalidate: false });
      try {
        await Promise.all(targets.map(item => deleteDoc(COLLECTION, item.id)));
      } finally {
        await mutate();
      }
    },
    [items, mutate, deleteDoc]
  );

  return { items, toBuy, bought, isLoading: isLoading && !data, isOnList, addItems, setChecked, remove };
}
