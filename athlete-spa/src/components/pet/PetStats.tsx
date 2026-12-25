import { Drumstick, Heart, Zap, type LucideIcon } from 'lucide-react';
import type { PetView } from '@/models/types/pet';
import { t, tc } from '@/i18n';
import { Progress } from '@/components/ui/progress';

function Bar({ icon: Icon, label, value, color }: { icon: LucideIcon; label: string; value: number; color: string }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="eyebrow stat-label stat-label-sm flex min-w-0 items-center gap-1">
          <Icon className="h-3.5 w-3.5 shrink-0" style={{ color }} />
          <span className="truncate">{label}</span>
        </span>
        <span className="text-xs font-semibold tabular-nums">{value}</span>
      </div>
      <Progress aria-label={label} color={color} value={value} />
    </div>
  );
}

/** Trzy wskaźniki: sytość i radość to opieka, forma to treningi właściciela. */
export function PetStats({ pet }: { pet: PetView }) {
  return (
    <div className="flex gap-4 rounded-2xl bg-card p-4">
      <Bar icon={Drumstick} label={t('Sytość')} value={pet.hunger} color="hsl(var(--food))" />
      <Bar icon={Heart} label={t('Radość')} value={pet.joy} color="hsl(var(--primary))" />
      <Bar icon={Zap} label={tc('zwierzak', 'Forma')} value={pet.form} color="hsl(var(--volt))" />
    </div>
  );
}
