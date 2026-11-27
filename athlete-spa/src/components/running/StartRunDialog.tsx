import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Footprints, Route, Timer, ChevronRight, Music, Target } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { RunningProgram } from '@/lib/types';
import { ADVANCED_GOAL_PARAM, clearActiveGoal, encodeAdvancedGoal, type AdvancedGoal } from '@/lib/advanced-goal';
import { AdvancedGoalBuilder } from './AdvancedGoalBuilder';
import { plural, t } from '@/i18n';

type GoalType = 'distance' | 'time';
type Step = 'choose' | 'goal' | 'advanced';

interface StartRunDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Trainer-prepared trainings the athlete can jump straight into. Omit (or
   *  pass an empty list) to skip the picker and go straight to the quick-run
   *  goal step — used on the Running page, which already lists programs
   *  inline, so the dialog there is only for the "quick run" shortcut. */
  programs?: RunningProgram[] | null;
}

/** Opens the advanced-goal builder; shown on both the picker and the simple goal step. */
function AdvancedGoalEntry({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3.5 rounded-2xl bg-card p-3.5 text-left transition-all hover:border-primary/30 active:scale-[0.99]"
    >
      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
        <Target className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{t('Zaawansowany cel')}</p>
        <p className="text-sm text-muted-foreground">{t('Np. 10 km w 50 min, z trenerem głosowym AI')}</p>
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
    </button>
  );
}

/**
 * Shared "start a run" entry point for both /athlete/running and
 * /athlete/log: pick one of the trainer's programs (starts immediately, the
 * program already carries its own target distance), or start a quick run —
 * which first asks for an optional goal (distance or time) so the recorder
 * can show progress toward it — or compose an advanced goal, which also turns
 * on the per-kilometre AI voice coach.
 */
export function StartRunDialog({ open, onOpenChange, programs }: StartRunDialogProps) {
  const navigate = useNavigate();
  const hasPrograms = !!programs && programs.length > 0;

  const [step, setStep] = useState<Step>('goal');
  const [goalType, setGoalType] = useState<GoalType | null>(null);
  const [goalValueStr, setGoalValueStr] = useState('');

  useEffect(() => {
    if (!open) return;
    setStep(hasPrograms ? 'choose' : 'goal');
    setGoalType(null);
    setGoalValueStr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const startRun = (query?: string) => {
    // A goal kept from an earlier, unfinished run must not leak into this one.
    clearActiveGoal();
    onOpenChange(false);
    navigate(query ? `/athlete/running/record?${query}` : '/athlete/running/record');
  };

  const handleStartProgram = (programId: string) => {
    startRun(`programId=${encodeURIComponent(programId)}`);
  };

  const handleStartWithoutGoal = () => {
    startRun();
  };

  const handleStartAdvanced = (goal: AdvancedGoal) => {
    startRun(`${ADVANCED_GOAL_PARAM}=${encodeAdvancedGoal(goal)}`);
  };

  const handleConfirmGoal = () => {
    const value = Number(goalValueStr);
    if (!goalType || !goalValueStr || !Number.isFinite(value) || value <= 0) return;
    startRun(`goalType=${goalType}&goalValue=${value}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent id="choose-your-run">
        {step === 'choose' ? (
          <>
            <DialogHeader>
              <DialogTitle className="font-headline">{t('Rozpocznij bieg')}</DialogTitle>
              <DialogDescription>{t('Wybierz trening przygotowany przez trenera albo zacznij biec bez planu.')}</DialogDescription>
            </DialogHeader>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setStep('goal')}
                className="flex w-full items-center gap-3.5 rounded-2xl bg-card p-3.5 text-left transition-all hover:border-primary/30 active:scale-[0.99]"
              >
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-run/15 text-run">
                  <Footprints className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{t('Szybki bieg')}</p>
                  <p className="text-sm text-muted-foreground">{t('Bez zaplanowanego treningu')}</p>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
              </button>
              <AdvancedGoalEntry onClick={() => setStep('advanced')} />
              {programs?.map((program) => (
                <button
                  key={program.id}
                  type="button"
                  onClick={() => handleStartProgram(program.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl bg-card p-3.5 text-left transition-all hover:border-primary/30 active:scale-[0.99]"
                >
                  <div className="min-w-0">
                    <p className="line-clamp-2 font-semibold">{program.name}</p>
                    <p className="text-sm text-muted-foreground">{program.targetDistanceKm} km</p>
                    {program.cues.length > 0 && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                        <Music className="h-3 w-3" />
                        {plural(program.cues.length, 'sygnał', 'sygnały', 'sygnałów')}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                </button>
              ))}
            </div>
          </>
        ) : step === 'advanced' ? (
          <>
            <DialogHeader>
              <DialogTitle className="font-headline">{t('Zaawansowany cel')}</DialogTitle>
              <DialogDescription>{t('Złóż cel z gotowych opcji. Trener AI co kilometr powie, jak Ci idzie.')}</DialogDescription>
            </DialogHeader>
            <AdvancedGoalBuilder onStart={handleStartAdvanced} />
            <Button
              variant="ghost"
              className="w-full rounded-xl"
              onClick={() => setStep(hasPrograms ? 'choose' : 'goal')}
            >
              {t('Wróć')}
            </Button>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="font-headline">{t('Ustaw cel')}</DialogTitle>
              <DialogDescription>{t('Opcjonalnie — wybierz, czym chcesz mierzyć ten bieg.')}</DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setGoalType('distance')}
                className={cn(
                  'flex flex-col items-center gap-2 rounded-2xl border p-4 transition-colors',
                  goalType === 'distance' ? 'border-primary bg-primary/5' : 'border-border/60 hover:border-primary/30'
                )}
              >
                <Route className={cn('h-6 w-6', goalType === 'distance' ? 'text-primary' : 'text-muted-foreground')} />
                <span className="font-semibold">{t('Dystans')}</span>
              </button>
              <button
                type="button"
                onClick={() => setGoalType('time')}
                className={cn(
                  'flex flex-col items-center gap-2 rounded-2xl border p-4 transition-colors',
                  goalType === 'time' ? 'border-primary bg-primary/5' : 'border-border/60 hover:border-primary/30'
                )}
              >
                <Timer className={cn('h-6 w-6', goalType === 'time' ? 'text-primary' : 'text-muted-foreground')} />
                <span className="font-semibold">{t('Czas')}</span>
              </button>
            </div>
            {!hasPrograms && <AdvancedGoalEntry onClick={() => setStep('advanced')} />}
            {goalType && (
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={goalType === 'distance' ? '0.1' : '1'}
                  value={goalValueStr}
                  onChange={(e) => setGoalValueStr(e.target.value)}
                  placeholder={goalType === 'distance' ? t('np. 5') : t('np. 30')}
                  autoFocus
                />
                <span className="shrink-0 text-sm font-semibold text-muted-foreground">
                  {goalType === 'distance' ? 'km' : 'min'}
                </span>
              </div>
            )}
            <DialogFooter className="flex-col gap-2">
              <Button
                className="w-full rounded-xl"
                onClick={handleConfirmGoal}
                disabled={!goalType || !goalValueStr || Number(goalValueStr) <= 0}
              >
                {t('Rozpocznij bieg')}
              </Button>
              <Button variant="ghost" className="w-full rounded-xl" onClick={handleStartWithoutGoal}>
                {t('Rozpocznij bez celu')}
              </Button>
              {hasPrograms && (
                <Button variant="ghost" className="w-full rounded-xl" onClick={() => setStep('choose')}>
                  {t('Wróć do wyboru treningu')}
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
