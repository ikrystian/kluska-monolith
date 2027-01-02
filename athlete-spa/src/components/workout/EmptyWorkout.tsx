import { Plus } from '@/components/icons';
import { AddExerciseSheet, type AddExerciseSheetProps } from '@/components/workout/AddExerciseSheet';
import { Button } from '@/components/ui/button';
import { t } from '@/i18n';
import { cn } from '@/lib/utils';

/** Sztanga na stojaku: lewa strona załadowana, prawa (przerywana) czeka na talerze. */
function HalfLoadedBarbell({ className }: { className?: string }) {
  const slot = {
    fill: 'none',
    stroke: 'hsl(var(--muted-foreground))',
    strokeWidth: 2,
    strokeDasharray: '5 5',
    strokeLinecap: 'round' as const,
  };

  return (
    <svg viewBox="0 0 320 176" className={className} aria-hidden="true">
      {/* Stojak i podłoga */}
      <path d="M16 166 H304" stroke="hsl(var(--border))" strokeWidth="2" strokeLinecap="round" />
      <g fill="hsl(var(--secondary))">
        <rect x="116" y="34" width="12" height="128" rx="3" />
        <rect x="192" y="34" width="12" height="128" rx="3" />
        <rect x="128" y="126" width="64" height="8" />
        <rect x="100" y="158" width="44" height="8" rx="3" />
        <rect x="176" y="158" width="44" height="8" rx="3" />
      </g>

      {/* Gryf */}
      <rect x="18" y="77" width="284" height="6" rx="3" fill="hsl(var(--muted-foreground))" />
      <path d="M134 80 H186" stroke="hsl(var(--background))" strokeOpacity="0.45" strokeWidth="6" strokeDasharray="1.5 2.5" />

      {/* Haki stojaka przed gryfem */}
      <g fill="none" stroke="hsl(var(--foreground))" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M122 88 H110 V76" />
        <path d="M198 88 H210 V76" />
      </g>

      {/* Talerze założone */}
      <rect x="78" y="22" width="18" height="116" rx="5" fill="hsl(var(--primary))" />
      <rect x="82" y="32" width="3" height="96" rx="1.5" fill="hsl(var(--primary-foreground))" fillOpacity="0.28" />
      <rect x="58" y="38" width="16" height="84" rx="5" fill="hsl(var(--lime))" />
      <rect x="42" y="54" width="12" height="52" rx="4" fill="hsl(var(--foreground))" />
      <rect x="32" y="70" width="6" height="20" rx="2" fill="hsl(var(--muted-foreground))" />

      {/* Miejsca na kolejne */}
      <rect x="224" y="22" width="18" height="116" rx="5" {...slot} stroke="hsl(var(--primary))" />
      <rect x="246" y="38" width="16" height="84" rx="5" {...slot} />
      <rect x="266" y="54" width="12" height="52" rx="4" {...slot} />
    </svg>
  );
}

/** Trening bez ćwiczeń: ilustracja i od razu wejście do bazy ćwiczeń. */
export function EmptyWorkout({ onAddExercise, className }: {
  onAddExercise?: AddExerciseSheetProps['onAddExercise'];
  className?: string;
}) {
  return (
    // my-auto w kolumnie flex: wyśrodkowane, a na niskim ekranie nadal da się przewinąć do góry.
    <div className={cn('flex min-h-full flex-col px-4 py-6', className)}>
      <div className="my-auto flex flex-col items-center text-center">
        <HalfLoadedBarbell className="w-full max-w-[17.5rem]" />
        <h2 className="font-poster mt-6 text-[2.25rem]">{t('Od czego zaczynasz?')}</h2>
        <p className="font-deck mt-2 max-w-[18rem] text-[1.0625rem] leading-snug text-muted-foreground">
          {t('Wybierz pierwsze ćwiczenie, a kolejne dołożysz w dowolnej chwili.')}
        </p>
        {onAddExercise && (
          <AddExerciseSheet
            onAddExercise={onAddExercise}
            trigger={
              <Button type="button" size="lg" className="mt-6 w-full max-w-[20rem]">
                <Plus /> {t('Dodaj ćwiczenia z bazy')}
              </Button>
            }
          />
        )}
      </div>
    </div>
  );
}
