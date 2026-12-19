import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ChefHat, Plus, ShoppingCart, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import { RECIPES_HREF } from '@/components/diet/RecipeShelf';
import { formatShoppingEntry, parseShoppingInput, useShoppingList } from '@/lib/shopping';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import type { ShoppingItem } from '@/lib/types';
import { photos } from '@/lib/photos';

const failed = () => toast.error(t('Nie udało się zapisać zmian. Spróbuj ponownie.'));

function ItemRow({
  item,
  onToggle,
  onRemove,
}: {
  item: ShoppingItem;
  onToggle: (item: ShoppingItem) => void;
  onRemove: (item: ShoppingItem) => void;
}) {
  return (
    <li className="flex items-center gap-3 bg-card pl-3.5 pr-1.5">
      <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
        <Checkbox checked={item.checked} onCheckedChange={() => onToggle(item)} aria-label={item.name} className="h-6 w-6 rounded-full" />
        <span className="min-w-0 flex-1">
          <span className={cn('block text-[15px] font-semibold leading-snug', item.checked && 'text-muted-foreground line-through')}>
            {formatShoppingEntry(item)}
          </span>
          {item.articleTitle && (
            <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
              <ChefHat className="h-3 w-3 shrink-0" />
              <span className="truncate">{item.articleTitle}</span>
            </span>
          )}
        </span>
      </label>
      <button
        type="button"
        onClick={() => onRemove(item)}
        aria-label={t('Usuń z listy: {name}', { name: item.name })}
        className="press grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-secondary"
      >
        <X className="h-4 w-4" />
      </button>
    </li>
  );
}

/** Shopping list: ingredients added from recipes (Strefa wiedzy) plus the athlete's own items. */
export default function ShoppingListPage() {
  const { toBuy, bought, isLoading, addItems, setChecked, remove } = useShoppingList();
  const [text, setText] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const entry = parseShoppingInput(text);
    if (!entry) return;
    haptic('tap');
    setText('');
    try {
      await addItems([entry]);
    } catch {
      setText(text);
      failed();
    }
  };

  const toggle = async (item: ShoppingItem) => {
    haptic('tap');
    try {
      await setChecked(item, !item.checked);
    } catch {
      failed();
    }
  };

  const removeItems = async (items: ShoppingItem[]) => {
    haptic('tap');
    try {
      await remove(items);
    } catch {
      failed();
    }
  };

  return (
    <div className="page space-y-6 pb-8">
      <form onSubmit={submit} className="flex items-center gap-2">
        <input
          value={text}
          onChange={event => setText(event.target.value)}
          placeholder={t('Dodaj pozycję, np. 2 kg ziemniaków')}
          aria-label={t('Nowa pozycja na liście zakupów')}
          enterKeyHint="done"
          maxLength={120}
          className="h-12 min-w-0 flex-1 rounded-2xl border border-transparent bg-card px-4 text-[15px] outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60"
        />
        <Button type="submit" size="icon" className="h-12 w-12 shrink-0 rounded-2xl" disabled={!text.trim()} aria-label={t('Dodaj')}>
          <Plus className="h-5 w-5" />
        </Button>
      </form>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-14 w-full rounded-2xl" />
          ))}
        </div>
      ) : toBuy.length === 0 && bought.length === 0 ? (
        <EmptyState photo={photos.mealPrep}
          icon={ShoppingCart}
          title={t('Lista zakupów jest pusta')}
          description={t('Dodaj własne pozycje albo składniki z przepisu w Strefie wiedzy.')}
          action={
            <Button asChild variant="secondary">
              <Link to={RECIPES_HREF}>
                <ChefHat className="mr-2 h-4 w-4" />
                {t('Przeglądaj przepisy')}
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          {toBuy.length > 0 && (
            <section aria-label={t('Do kupienia')}>
              <SectionHeader title={t('Do kupienia ({count})', { count: toBuy.length })} />
              <ul className="grid gap-px overflow-hidden rounded-2xl bg-border/70">
                {toBuy.map(item => (
                  <ItemRow key={item.id} item={item} onToggle={toggle} onRemove={item => removeItems([item])} />
                ))}
              </ul>
            </section>
          )}

          {bought.length > 0 && (
            <section aria-label={t('W koszyku')}>
              <SectionHeader
                title={t('W koszyku ({count})', { count: bought.length })}
                action={
                  <button
                    type="button"
                    onClick={() => removeItems(bought)}
                    className="press -my-2 flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-primary active:opacity-70"
                  >
                    <Trash2 className="h-4 w-4" /> {t('Usuń kupione')}
                  </button>
                }
              />
              <ul className="grid gap-px overflow-hidden rounded-2xl bg-border/70">
                {bought.map(item => (
                  <ItemRow key={item.id} item={item} onToggle={toggle} onRemove={item => removeItems([item])} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
