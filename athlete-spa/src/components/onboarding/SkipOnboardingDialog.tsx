import { Bot, Dumbbell, Flame } from '@/components/icons';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { plural } from '@/lib/plural';
import { t } from '@/i18n';

interface SkipOnboardingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmSkip: () => void;
  remainingSteps: number;
}

const losses = [
  { icon: Flame, text: t('Nie policzymy Twojego zapotrzebowania kalorycznego ani makro') },
  { icon: Dumbbell, text: t('Plany i obciążenia nie będą dopasowane do Twojego poziomu') },
  { icon: Bot, text: t('Trener AI i statystyki (BMI, siła względna) będą niedokładne') },
];

/** Speed bump before skipping: explains what the athlete loses, but lets them go. */
export function SkipOnboardingDialog({ open, onOpenChange, onConfirmSkip, remainingSteps }: SkipOnboardingDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('Pominąć pytania?')}
      description={t('Te dane są dość potrzebne — bez nich aplikacja działa trochę na ślepo:')}
      destructive={false}
      confirmLabel={t('Dokończę teraz')}
      onConfirm={() => onOpenChange(false)}
      extra={{ label: t('Pomiń mimo to'), onClick: onConfirmSkip }}
      cancelLabel={null}
    >
      <div className="space-y-4">
        <ul className="stagger-rise space-y-2.5">
          {losses.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3 rounded-xl bg-secondary/60 p-3">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="text-sm leading-snug">{text}</span>
            </li>
          ))}
        </ul>

        {remainingSteps > 0 && (
          <p className="text-sm font-medium">
            {t('Zostało tylko {questions} — to mniej niż minuta.', {
              questions: plural(remainingSteps, 'pytanie', 'pytania', 'pytań'),
            })}
          </p>
        )}
        <p className="text-xs text-muted-foreground">{t('Profil uzupełnisz później z ekranu głównego.')}</p>
      </div>
    </ConfirmDialog>
  );
}
