import { Link } from 'react-router-dom';
import { ArrowRight, Drumstick, Gift, Heart, Zap, type LucideIcon } from 'lucide-react';
import { SectionHeader } from '@/components/ui/section';
import { usePet } from '@/hooks/usePet';
import { t, tc, tv } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { cn } from '@/lib/utils';
import { SnowflakeMark } from '@/components/winter/WinterAccents';
import { PetAvatar } from './PetAvatar';
import { PET_IN_ROOM, PetRoom } from './PetRoom';
import { MOOD_LABEL, petLine, STAGE_LABEL } from './pet-meta';

/** Dymek z myślą zwierzaka, przyklejony do rogu pokoju. */
function Bubble({ children }: { children: string }) {
  return (
    <span className="absolute right-3 top-3 max-w-[58%] rounded-lg rounded-bl-[3px] bg-background/92 px-3 py-2 text-[13px] font-medium leading-snug text-foreground shadow-md backdrop-blur-sm">
      {children}
    </span>
  );
}

function Stat({ icon: Icon, label, value, color }: { icon: LucideIcon; label: string; value: number; color: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="min-w-0 px-3 py-3 first:pl-0 last:pr-0">
      <p className="eyebrow flex items-center gap-1.5 truncate">
        <Icon className="h-3 w-3 shrink-0" style={{ color }} />
        {label}
      </p>
      <p className="num mt-1 text-[1.75rem]">
        {clamped}
        <span className="text-[0.5em] text-muted-foreground">%</span>
      </p>
      <div className="mt-1.5 h-[3px] bg-border" role="progressbar" aria-label={label} aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full transition-[width] duration-300" style={{ width: `${clamped}%`, background: color }} />
      </div>
    </div>
  );
}

/**
 * Zwierzak na ekranie „Dziś”: jego własny pokój jako okładka sekcji, dymek
 * z myślą, a pod spodem imię, etap i trzy wskaźniki opieki.
 */
export function PetCard() {
  const { state, pet, isLoading } = usePet();
  const snow = useSnow();
  if (isLoading || !state) return null;

  const title = (
    <span className="inline-flex items-center gap-1.5">
      {t('Zwierzak')}
      {snow && <SnowflakeMark className="h-3.5 w-3.5 text-sky-400/80 dark:text-sky-300/80" />}
    </span>
  );

  if (!pet) {
    return (
      <section>
        <SectionHeader title={title} />
        <Link to="/athlete/pet" className="group block active:opacity-90">
          <PetRoom
            background={state.room.background}
            furniture={state.room.furniture}
            className="rounded-xl"
            overlay={<Bubble>{t('Weźmiesz mnie do siebie?')}</Bubble>}
          >
            <PetAvatar species="hamster" stage="baby" mood="happy" {...PET_IN_ROOM} />
          </PetRoom>
          <div className="mt-3 flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="font-display text-[1.75rem] font-extrabold uppercase leading-[0.95]">{t('Adoptuj towarzysza treningów')}</p>
              <p className="font-deck mt-1 text-[1rem] leading-snug text-muted-foreground">{t('Karmisz go FitCoinami z treningów, a on rośnie razem z Tobą.')}</p>
            </div>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground transition-transform group-active:scale-[0.96]">
              <ArrowRight className="h-5 w-5" />
            </span>
          </div>
        </Link>
      </section>
    );
  }

  const { progress } = pet;

  return (
    <section>
      <SectionHeader title={title} href="/athlete/pet" linkLabel={t('Pokój')} />
      <Link to="/athlete/pet" className="block active:opacity-90" aria-label={t('Pokój: {name}', { name: pet.name })}>
        <PetRoom
          background={state.room.background}
          furniture={state.room.furniture}
          className="rounded-xl"
          overlay={
            <>
              <Bubble>{petLine(pet)}</Bubble>
              {state.chests.length > 0 && (
                <span className="font-label absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-sm bg-food px-1.5 py-1 text-[10px] font-bold text-background">
                  <Gift className="h-3 w-3" /> {t('Skrzynia czeka na otwarcie')}
                </span>
              )}
            </>
          }
        >
          <PetAvatar
            species={pet.species}
            stage={progress.stage}
            build={progress.build}
            mood={pet.mood}
            equipped={pet.equipped}
            shiny={pet.shiny}
            {...PET_IN_ROOM}
          />
        </PetRoom>
      </Link>

      <div className="mt-3 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow truncate">
            {tv(pet.speciesName)} · {MOOD_LABEL[pet.mood]}
          </p>
          <h3 className="mt-1 truncate font-display text-[2rem] font-extrabold uppercase leading-none">{pet.name}</h3>
        </div>
        <div className="shrink-0 text-right">
          <p className="eyebrow">{STAGE_LABEL[progress.stage]}</p>
          <p className="num mt-1 text-[2rem]">
            <span className="text-[0.5em] text-muted-foreground">{t('Poz.')} </span>
            {progress.level}
          </p>
        </div>
      </div>

      {progress.nextStage && (
        <div className="mt-2">
          <div className="h-[3px] bg-border">
            <div className="h-full bg-primary transition-[width] duration-300" style={{ width: `${Math.round(progress.stageProgress * 100)}%` }} />
          </div>
          <p className="mt-1.5 text-[12px] tabular-nums text-muted-foreground">
            {t('{xp} XP do etapu {stage}', { xp: progress.xpToNextStage, stage: STAGE_LABEL[progress.nextStage] })}
          </p>
        </div>
      )}

      <div className={cn('grid grid-cols-3 divide-x divide-border border-y border-border', progress.nextStage ? 'mt-3' : 'mt-4')}>
        <Stat icon={Drumstick} label={t('Sytość')} value={pet.hunger} color="hsl(var(--food))" />
        <Stat icon={Heart} label={t('Radość')} value={pet.joy} color="hsl(var(--primary))" />
        <Stat icon={Zap} label={tc('zwierzak', 'Forma')} value={pet.form} color="hsl(var(--volt))" />
      </div>
    </section>
  );
}
