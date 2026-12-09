import { Link } from 'react-router-dom';
import { ChevronRight, Gift } from 'lucide-react';
import { SectionHeader } from '@/components/ui/section';
import { usePet } from '@/hooks/usePet';
import { t } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { cn } from '@/lib/utils';
import { CardFrostHighlight, SnowflakeMark } from '@/components/winter/WinterAccents';
import { PetAvatar } from './PetAvatar';
import { MOOD_LABEL, petLine, THOUGHT_ICON } from './pet-meta';

/** Zwierzak na ekranie „Dziś”: nastrój, dymek z myślą i wejście do pokoju. */
export function PetCard() {
  const { state, pet, isLoading } = usePet();
  const snow = useSnow();
  if (isLoading || !state) return null;

  if (!pet) {
    return (
      <section>
        <SectionHeader title={t('Zwierzak')} />
        <Link
          to="/athlete/pet"
          className={cn(
            'row-tap relative flex items-center gap-3 overflow-hidden rounded-2xl border border-border/50 bg-card p-3 pr-4 shadow-[inset_0_1px_0_0_hsl(0_0%_100%/0.04)]',
            snow && 'ring-1 ring-inset ring-sky-300/25 dark:ring-sky-200/15'
          )}
        >
          {snow && (
            <>
              <CardFrostHighlight />
              <SnowflakeMark className="absolute -bottom-4 -right-3 h-16 w-16 text-sky-500/10 dark:text-sky-200/10" />
            </>
          )}
          <PetAvatar species="hamster" stage="baby" mood="happy" size={72} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{t('Adoptuj towarzysza treningów')}</span>
            <span className="block text-sm text-muted-foreground">{t('Karmisz go FitCoinami z treningów, a on rośnie razem z Tobą.')}</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Link>
      </section>
    );
  }

  const ThoughtIcon = pet.thought ? THOUGHT_ICON[pet.thought] : null;

  return (
    <section>
      <SectionHeader title={t('Zwierzak')} href="/athlete/pet" linkLabel={t('Pokój')} />
      <Link
        to="/athlete/pet"
        className={cn(
          'row-tap relative flex items-center gap-3 overflow-hidden rounded-2xl border border-border/50 bg-card p-3 pr-4 shadow-[inset_0_1px_0_0_hsl(0_0%_100%/0.04)]',
          snow && 'ring-1 ring-inset ring-sky-300/25 dark:ring-sky-200/15'
        )}
      >
        {snow && (
          <>
            <CardFrostHighlight />
            <SnowflakeMark className="absolute -bottom-4 -right-3 h-16 w-16 text-sky-500/10 dark:text-sky-200/10" />
          </>
        )}
        <span className="relative shrink-0">
          <PetAvatar species={pet.species} stage={pet.progress.stage} build={pet.progress.build} mood={pet.mood} equipped={pet.equipped} shiny={pet.shiny} size={84} />
          {ThoughtIcon && (
            <span className="absolute -right-1 -top-1 grid h-7 w-7 place-items-center rounded-full bg-background text-primary shadow-sm ring-1 ring-border">
              <ThoughtIcon className="h-3.5 w-3.5" />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="truncate text-[15px] font-semibold">{pet.name}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{MOOD_LABEL[pet.mood]}</span>
          </span>
          <span className="mt-0.5 block text-sm text-muted-foreground">{t('„{line}”', { line: petLine(pet) })}</span>
          {state.chests.length > 0 && (
            <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-food">
              <Gift className="h-3.5 w-3.5" /> {t('Skrzynia czeka na otwarcie')}
            </span>
          )}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </Link>
    </section>
  );
}
