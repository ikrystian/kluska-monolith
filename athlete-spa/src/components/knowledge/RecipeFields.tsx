import { useFormContext } from 'react-hook-form';
import { Chip, ChipRow } from '@/components/ui/filter-chips';
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { SectionHeader } from '@/components/ui/section';
import { Textarea } from '@/components/ui/textarea';
import { haptic } from '@/lib/haptics';
import { MEAL_TYPES, MEAL_TYPE_LABELS } from '@/lib/nutrition';
import { t } from '@/i18n';
import type { ArticleFormValues } from './article-form';

type NumberField = 'calories' | 'protein' | 'carbs' | 'fat' | 'servings' | 'prepMinutes';

const MACROS: { name: NumberField; label: string }[] = [
  { name: 'calories', label: t('Kalorie (kcal)') },
  { name: 'protein', label: t('Białko (g)') },
  { name: 'carbs', label: t('Węglowodany (g)') },
  { name: 'fat', label: t('Tłuszcz (g)') },
];
const COOKING: { name: NumberField; label: string }[] = [
  { name: 'servings', label: t('Liczba porcji') },
  { name: 'prepMinutes', label: t('Czas (min)') },
];

/** What makes an article a recipe: nutrition for the food diary and ingredients for the shopping list. */
export function RecipeFields() {
  const form = useFormContext<ArticleFormValues>();

  const numbers = (fields: typeof MACROS) => (
    <div className="grid grid-cols-2 items-start gap-3">
      {fields.map(({ name, label }) => (
        <FormField
          key={name}
          control={form.control}
          name={name}
          render={({ field }) => (
            <FormItem>
              <FormLabel>{label}</FormLabel>
              <FormControl><Input {...field} inputMode="decimal" autoComplete="off" /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      ))}
    </div>
  );

  return (
    <section data-tour="kze-recipe" className="space-y-4">
      <SectionHeader title={t('Przepis')} note={t('Kalorie i makro podaj na jedną porcję. Dzięki nim danie trafi do dzienniczka jednym dotknięciem.')} />
      {numbers(MACROS)}
      {numbers(COOKING)}

      <FormField
        control={form.control}
        name="mealType"
        render={({ field }) => (
          <FormItem>
            <p className="text-sm font-medium">{t('Najlepiej pasuje na')}</p>
            <ChipRow label={t('Najlepiej pasuje na')} wrap>
              {MEAL_TYPES.map(type => (
                <Chip
                  key={type}
                  active={field.value === type}
                  onClick={() => {
                    haptic('tap');
                    field.onChange(field.value === type ? '' : type);
                  }}
                >
                  {MEAL_TYPE_LABELS[type]}
                </Chip>
              ))}
            </ChipRow>
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="ingredients"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('Składniki')}</FormLabel>
            <FormControl>
              <Textarea {...field} rows={6} className="[field-sizing:content] min-h-[9rem]" placeholder={t('300 g piersi z kurczaka\n2 jajka\nsól')} />
            </FormControl>
            <FormDescription className="text-xs">{t('Każdy w nowej linii, ilości na cały przepis. Czytelnik doda je do listy zakupów.')}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="dishName"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('Nazwa dania w dzienniczku')}</FormLabel>
            <FormControl><Input {...field} placeholder={form.watch('title') || t('Taka jak tytuł artykułu')} /></FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </section>
  );
}
