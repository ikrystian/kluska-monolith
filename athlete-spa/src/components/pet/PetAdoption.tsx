import { useState } from 'react';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { haptic } from '@/lib/haptics';
import type { PetSpecies, PetState } from '@/models/types/pet';
import { cn } from '@/lib/utils';
import { t, tv } from '@/i18n';
import { PetAvatar } from './PetAvatar';
import { PET_IN_ROOM, PetRoom } from './PetRoom';
import { STAGE_ROOM, StageBubble, StageFrame } from './PetStage';
import { Label } from '@/components/ui/label';
import { choiceClass } from '@/components/ui/choice-card';

interface PetAdoptionProps {
  state: PetState;
  /** Pierwszy zwierzak; przy kolejnym jest dokąd wrócić. */
  first: boolean;
  onAdopt: (species: PetSpecies, name: string) => Promise<unknown>;
  onCancel: () => void;
}

/** Adopcja w tym samym pokoju, w którym pupil potem zamieszka. */
export function PetAdoption({ state, first, onAdopt, onCancel }: PetAdoptionProps) {
  const [species, setSpecies] = useState<PetSpecies>(state.adoptableSpecies[0]?.key ?? 'hamster');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const chosen = state.adoptableSpecies.find(entry => entry.key === species);

  const submit = async () => {
    setBusy(true);
    try {
      await onAdopt(species, name.trim());
      haptic('celebrate');
    } catch (error) {
      haptic('warning');
      toast({ title: error instanceof Error ? error.message : t('Nie udało się adoptować'), variant: 'destructive' });
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <StageFrame>
        <PetRoom
          anchor="floor"
          background={state.room.background}
          furniture={state.room.furniture}
          className={STAGE_ROOM}
          overlay={<StageBubble>{t('Weźmiesz mnie do siebie?')}</StageBubble>}
        >
          <PetAvatar key={species} species={species} stage="baby" mood="energetic" {...PET_IN_ROOM} />
        </PetRoom>
      </StageFrame>

      <form
        className="space-y-5 pt-4"
        onSubmit={event => {
          event.preventDefault();
          if (name.trim() && !busy) void submit();
        }}
      >
        <div>
          <p className="eyebrow">{first ? t('Wybierz towarzysza treningów') : t('Adoptuj kolejnego zwierzaka')}</p>
          <h1 className="font-poster mt-2 text-[2.75rem]">{chosen && tv(chosen.name)}</h1>
          <p className="font-deck mt-1.5 min-h-[2.75em] text-[1.0625rem] leading-snug text-foreground/85">{chosen && tv(chosen.description)}</p>
        </div>

        <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label={t('Gatunek')}>
          {state.adoptableSpecies.map(entry => {
            const active = entry.key === species;
            return (
              <button
                key={entry.key}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={tv(entry.name)}
                onClick={() => {
                  setSpecies(entry.key);
                  haptic('tap');
                }}
                className={cn('press-card grid place-items-center overflow-hidden pb-1.5', choiceClass(active))}
              >
                <PetAvatar species={entry.key} stage="baby" size={62} still />
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <Label htmlFor="pet-name">
            {t('Jak ma na imię?')}
          </Label>
          <Input id="pet-name" value={name} maxLength={20} autoComplete="off" placeholder={t('np. Kluska')} onChange={event => setName(event.target.value)} />
        </div>

        <div className="space-y-2">
          <Button type="submit" size="lg" className="w-full" disabled={busy || !name.trim()}>
            {t('Adoptuj')}
          </Button>
          {!first && (
            <Button type="button" variant="ghost" className="w-full" onClick={onCancel}>
              {t('Wróć')}
            </Button>
          )}
        </div>

        <p className="text-sm leading-snug text-muted-foreground">
          {first
            ? t('Za każdy trening i bieg dostajesz FitCoiny. Karmisz nimi pupila, a on rośnie razem z Twoją formą.')
            : t('Twój Mistrz zostaje w drużynie. Nowy maluch zaczyna od zera.')}
        </p>
      </form>
    </div>
  );
}
