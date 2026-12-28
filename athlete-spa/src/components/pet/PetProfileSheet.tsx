import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { SectionHeader } from '@/components/ui/section';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { PetBuild, PetStage, PetState, PetView } from '@/models/types/pet';
import { cn } from '@/lib/utils';
import { formatDate, formatNumber, t, tv } from '@/i18n';
import { PetAvatar } from './PetAvatar';
import { STAGE_LABEL } from './pet-meta';

const STAGES: PetStage[] = ['baby', 'junior', 'adult', 'master'];

const BUILD_NOTE: Record<PetBuild, string> = {
  runner: t('Najwięcej biegasz, więc sylwetka jest smukła.'),
  strong: t('Najwięcej dźwigasz, więc przybywa mięśni.'),
  balanced: t('Bieganie wysmukla sylwetkę, a siłownia dodaje mięśni.'),
};

/** Droga od malucha do Mistrza: ten sam pupil w czterech wydaniach. */
function GrowthPath({ pet }: { pet: PetView }) {
  const { stage, stageProgress, nextStage, xpToNextStage, build } = pet.progress;
  const current = STAGES.indexOf(stage);

  return (
    <section>
      <SectionHeader title={t('Dorastanie')} />
      <ol className="grid grid-cols-4 gap-1">
        {STAGES.map((entry, index) => (
          <li key={entry} aria-current={index === current ? 'step' : undefined} className="flex min-w-0 flex-col items-center">
            <span className={cn('grid h-20 place-items-end', index > current && 'opacity-30 grayscale')}>
              <PetAvatar species={pet.species} stage={entry} build={build} mood="happy" size={80} still />
            </span>
            <span className={cn('mt-1 text-xs font-semibold', index === current ? 'text-foreground' : 'text-muted-foreground')}>{STAGE_LABEL[entry]}</span>
            <Progress aria-hidden size="sm" className="mt-1.5" value={index < current ? 100 : index === current ? stageProgress * 100 : 0} />
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm leading-snug text-muted-foreground">
        {nextStage
          ? t('Jeszcze {xp} XP do etapu {stage}. Doświadczenie rośnie z każdym kilometrem i każdą toną.', {
              xp: formatNumber(xpToNextStage),
              stage: STAGE_LABEL[nextStage],
            })
          : t('To już najwyższy etap. Mistrz zostaje z Tobą na zawsze.')}{' '}
        {BUILD_NOTE[build]}
      </p>
    </section>
  );
}

interface PetProfileSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: PetState;
  pet: PetView;
  busy: boolean;
  /** `true`, gdy serwer przyjął nowe imię. */
  onRename: (name: string) => Promise<boolean>;
  onSwitch: (petId: string) => void;
  onAdopt: () => void;
}

/** Karta pupila: imię, dorastanie i reszta drużyny. */
export function PetProfileSheet({ open, onOpenChange, state, pet, busy, onRename, onSwitch, onAdopt }: PetProfileSheetProps) {
  const [draft, setDraft] = useState<string | null>(null);

  const change = (next: boolean) => {
    if (!next) setDraft(null);
    onOpenChange(next);
  };

  return (
    <Sheet open={open} onOpenChange={change}>
      <SheetContent className="space-y-6">
        <SheetHeader>
          {draft === null ? (
            <div className="flex items-center gap-1">
              <SheetTitle className="font-poster min-w-0 truncate pt-1 text-[2.25rem] leading-none">{pet.name}</SheetTitle>
              <Button size="icon" variant="ghost" className="shrink-0" aria-label={t('Zmień imię')} onClick={() => setDraft(pet.name)}>
                <Pencil />
              </Button>
            </div>
          ) : (
            <>
              <SheetTitle className="sr-only">{pet.name}</SheetTitle>
              <form
                className="flex gap-2"
                onSubmit={async event => {
                  event.preventDefault();
                  if (draft.trim() && (await onRename(draft.trim()))) setDraft(null);
                }}
              >
                <Input value={draft} maxLength={20} autoFocus aria-label={t('Imię zwierzaka')} onChange={event => setDraft(event.target.value)} />
                <Button type="submit" disabled={busy || !draft.trim()}>
                  {t('Zapisz')}
                </Button>
              </form>
            </>
          )}
          <SheetDescription>
            {t('{species}, razem od {date}', { species: tv(pet.speciesName), date: formatDate(pet.adoptedAt, 'd MMMM yyyy') })}
          </SheetDescription>
        </SheetHeader>

        <GrowthPath pet={pet} />

        <section>
          <SectionHeader title={t('Drużyna')} />
          {state.pets.length > 1 && (
            <ul className="mb-3 divide-y divide-border border-b border-border">
              {state.pets.map(member => (
                <li key={member.id} className="flex items-center gap-3 py-2.5">
                  <PetAvatar
                    species={member.species}
                    stage={member.progress.stage}
                    build={member.progress.build}
                    mood={member.mood}
                    equipped={member.equipped}
                    size={56}
                    still
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{member.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {t('{species} · {stage} · poz. {level}', {
                        species: tv(member.speciesName),
                        stage: STAGE_LABEL[member.progress.stage],
                        level: member.progress.level,
                      })}
                    </p>
                  </div>
                  {member.id === pet.id ? (
                    <span className="shrink-0 text-xs font-semibold text-volt">{t('W pokoju')}</span>
                  ) : (
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => onSwitch(member.id)}>
                      {t('Wybierz')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {state.adoptableSpecies.length > 0 ? (
            <>
              <div aria-hidden className={cn('flex gap-1', !state.canAdopt && 'opacity-40 grayscale')}>
                {state.adoptableSpecies.map(entry => (
                  <PetAvatar key={entry.key} species={entry.key} stage="baby" size={60} still />
                ))}
              </div>
              <p className="mt-2 text-sm leading-snug text-muted-foreground">
                {state.canAdopt
                  ? t('Możesz adoptować kolejnego zwierzaka. Do wyboru: {species}.', { species: state.adoptableSpecies.map(entry => tv(entry.name)).join(', ') })
                  : t('Kolejnego zwierzaka adoptujesz, gdy {name} zostanie Mistrzem. Do wyboru: {species}.', {
                      name: pet.name,
                      species: state.adoptableSpecies.map(entry => tv(entry.name)).join(', '),
                    })}
              </p>
              {state.canAdopt && (
                <Button className="mt-3 w-full" onClick={onAdopt}>
                  <Plus /> {t('Adoptuj kolejnego')}
                </Button>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{t('Masz już całą drużynę.')}</p>
          )}
        </section>
      </SheetContent>
    </Sheet>
  );
}
