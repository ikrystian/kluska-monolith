import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Drumstick, Gift, Heart, Zap, type LucideIcon } from 'lucide-react';
import { SectionHeader } from '@/components/ui/section';
import { usePet } from '@/hooks/usePet';
import type { PetState } from '@/models/types/pet';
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
    <span className="absolute right-3 top-3 max-w-[58%] rounded-lg rounded-bl-[3px] bg-white/92 px-3 py-2 text-[13px] font-medium leading-snug text-neutral-900 shadow-md backdrop-blur-sm">
      {children}
    </span>
  );
}

function Stat({ icon: Icon, label, value, color }: { icon: LucideIcon; label: string; value: number; color: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="min-w-0 px-2 py-3 first:pl-0 last:pr-0">
      <p className="eyebrow flex items-center gap-1 truncate">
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
 * Pokój jako tło całej karty, treść leży na nim przy dolnej krawędzi. Scena
 * kończy się nad dołem karty, żeby zwierzak stał ponad tekstem, a podłoga
 * przechodzi w ciemne tło. Link przykrywa kartę i nie połyka jej treści
 * dla czytników ekranu.
 */
function PetScene({ room, avatar, bubble, label, children }: { room: PetState['room']; avatar: ReactNode; bubble: string; label: string; children: ReactNode }) {
  const sceneRef = useRef<HTMLDivElement>(null);

  // Kilkadziesiąt pętli SVG kosztuje klatki także wtedy, gdy karta jest poza
  // ekranem. Atrybut wprost na elemencie, bez renderowania sceny (pet.css).
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      scene.toggleAttribute('data-paused', !entry.isIntersecting);
    });
    observer.observe(scene);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={sceneRef} className="on-photo relative isolate overflow-hidden rounded-xl bg-[hsl(30_12%_7%)] has-[a:active]:opacity-90">
      <PetRoom background={room.background} furniture={room.furniture} className="absolute inset-x-0 top-0 h-[calc(100%-7.5rem)] w-full rounded-none">
        {avatar}
      </PetRoom>
      <span
        aria-hidden
        className="absolute inset-0 bg-linear-to-t from-[hsl(30_12%_7%)] from-[7.5rem] via-[hsl(30_12%_7%/0.72)] via-[11rem] to-transparent to-[15rem]"
      />
      <Bubble>{bubble}</Bubble>
      <div className="relative px-4 pb-3 pt-56">{children}</div>
      <Link to="/athlete/pet" className="absolute inset-0 z-10" aria-label={label} />
    </div>
  );
}

/**
 * Zwierzak na ekranie „Dziś”: jego własny pokój jako tło sekcji, dymek
 * z myślą, a na nim imię, etap i trzy wskaźniki opieki.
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
        <PetScene
          room={state.room}
          avatar={<PetAvatar species="hamster" stage="baby" mood="happy" {...PET_IN_ROOM} />}
          bubble={t('Weźmiesz mnie do siebie?')}
          label={t('Adoptuj towarzysza treningów')}
        >
          <div className="flex items-end justify-between gap-4 pb-1">
            <div className="min-w-0">
              <p className="font-display text-[1.75rem] font-extrabold uppercase leading-[0.95]">{t('Adoptuj towarzysza treningów')}</p>
              <p className="font-deck mt-1 text-[1rem] leading-snug text-muted-foreground">{t('Karmisz go FitCoinami z treningów, a on rośnie razem z Tobą.')}</p>
            </div>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
              <ArrowRight className="h-5 w-5" />
            </span>
          </div>
        </PetScene>
      </section>
    );
  }

  const { progress } = pet;

  return (
    <section>
      <SectionHeader title={title} href="/athlete/pet" linkLabel={t('Pokój')} />
      <PetScene
        room={state.room}
        avatar={
          <PetAvatar
            species={pet.species}
            stage={progress.stage}
            build={progress.build}
            mood={pet.mood}
            equipped={pet.equipped}
            shiny={pet.shiny}
            {...PET_IN_ROOM}
          />
        }
        bubble={petLine(pet)}
        label={t('Pokój: {name}', { name: pet.name })}
      >
        {state.chests.length > 0 && (
          <span className="font-label mb-2 inline-flex items-center gap-1.5 rounded-sm bg-food px-1.5 py-1 text-[10px] font-bold text-background">
            <Gift className="h-3 w-3" /> {t('Skrzynia czeka na otwarcie')}
          </span>
        )}
        <div className="flex items-end justify-between gap-4">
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

        <div className={cn('grid grid-cols-3 divide-x divide-border border-t border-border', progress.nextStage ? 'mt-3' : 'mt-4')}>
          <Stat icon={Drumstick} label={t('Sytość')} value={pet.hunger} color="hsl(var(--chart-4))" />
          <Stat icon={Heart} label={t('Radość')} value={pet.joy} color="hsl(var(--primary))" />
          <Stat icon={Zap} label={tc('zwierzak', 'Forma')} value={pet.form} color="hsl(var(--chart-2))" />
        </div>
      </PetScene>
    </section>
  );
}
