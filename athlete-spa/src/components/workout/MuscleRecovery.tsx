import { useState, useMemo } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { PersonStanding, LayoutGrid, X, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { WorkoutLog } from '@/lib/types';
import { areaReadiness, MUSCLE_AREAS, RECOVERY_HOURS, type MuscleAreaId } from '@/lib/muscle-areas';
import { BodyAnatomySvg, MuscleAreaIcon, getReadinessColor } from './BodyPartsSvg';
import { haptic } from '@/lib/haptics';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { dateLocale, formatDate, inSentence, t, tc, tv } from '@/i18n';

const VIEW_STORAGE_KEY = 'athlete-spa:muscle-recovery-view';

/**
 * Which muscles are ready, calculated from the athlete's recent sessions.
 * Displays muscle groups dynamically on an interactive SVG anatomical body
 * or focused SVG part tiles.
 */
export function MuscleRecovery({ logs }: { logs: WorkoutLog[] }) {
  const { userProfile } = useUserProfile();
  const body = userProfile?.gender === 'female' ? 'female' : 'male';
  const [viewMode, setViewMode] = useState<'body' | 'parts'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
      if (saved === 'body' || saved === 'parts') return saved;
    }
    return 'body';
  });

  const [selectedId, setSelectedId] = useState<MuscleAreaId | null>(null);

  const areas = useMemo(() => areaReadiness(logs), [logs]);

  if (logs.length === 0) return null;

  const fresh = areas
    .filter(area => area.ready >= 1)
    .map(area => inSentence(area.label));
  const selectedArea = areas.find(a => a.id === selectedId) ?? null;
  const areaDef = MUSCLE_AREAS.find(a => a.id === selectedId);

  const handleToggleView = (next: 'body' | 'parts') => {
    setViewMode(next);
    haptic('tap');
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // Ignore private browsing storage errors
    }
  };

  const handleSelectArea = (id: MuscleAreaId) => {
    haptic('tap');
    setSelectedId(prev => (prev === id ? null : id));
  };

  return (
    <section>
      <div className="rule flex items-end justify-between gap-3 pt-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-display text-[1.375rem] font-extrabold uppercase leading-none">
            {t('Regeneracja')}
            {fresh.length === areas.length && (
              <span className="font-label inline-flex items-center gap-0.5 rounded-sm bg-volt px-1 py-0.5 text-[9px] font-bold text-background">
                <Sparkles className="h-2.5 w-2.5" />
                100%
              </span>
            )}
          </h2>
          <p className="font-deck mt-1 truncate text-[1rem] text-muted-foreground">
            {fresh.length > 0
              ? t('Gotowe: {areas}', { areas: `${fresh.slice(0, 3).join(', ')}${fresh.length > 3 ? ` +${fresh.length - 3}` : ''}` })
              : t('Wszystko jeszcze odpoczywa')}
          </p>
        </div>

        <div className="segmented flex shrink-0 items-center rounded-md border border-border p-0.5 text-muted-foreground">
          <button
            type="button"
            onClick={() => handleToggleView('body')}
            aria-label={t('Widok sylwetki SVG')}
            aria-pressed={viewMode === 'body'}
            title={t('Widok sylwetki')}
            className="grid h-7 w-8 place-items-center transition-colors hover:text-foreground"
          >
            <PersonStanding className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleToggleView('parts')}
            aria-label={t('Widok partii SVG')}
            aria-pressed={viewMode === 'parts'}
            title={t('Widok partii')}
            className="grid h-7 w-8 place-items-center transition-colors hover:text-foreground"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {viewMode === 'body' && (
        <div className="mt-4">
          <div className="relative">
            {/* Height scale behind the figures, like a lab measuring board. */}
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between">
              {[0, 1, 2, 3, 4].map(i => (
                <span key={i} className="border-t border-dashed border-border/60" />
              ))}
            </div>
            <BodyAnatomySvg
              areas={areas}
              body={body}
              selectedArea={selectedId}
              onSelectArea={handleSelectArea}
              className="relative h-[300px]"
            />
          </div>

          <div className="mt-3 flex items-center justify-center gap-4">
            {[
              { cls: 'bg-primary', label: t('Zmęczone') },
              { cls: 'bg-food', label: tc('status mięśnia', 'Regeneracja') },
              { cls: 'bg-volt/45', label: tc('gotowość mięśnia', 'Gotowe') },
            ].map(item => (
              <span key={item.label} className="font-label flex items-center gap-1.5 text-[9px] font-bold text-muted-foreground">
                <span className={cn('h-2.5 w-2.5 rounded-[2px]', item.cls)} />
                {item.label}
              </span>
            ))}
          </div>
        </div>
      )}

      {viewMode === 'parts' && (
        <ul className="mt-4 grid grid-cols-6 gap-px overflow-hidden rounded-lg border border-border bg-border">
          {areas.map(area => {
            const isSelected = selectedId === area.id;
            return (
              <li key={area.id} className="min-w-0 bg-background">
                <button
                  type="button"
                  onClick={() => handleSelectArea(area.id)}
                  aria-label={t('{area}: {percent}% regeneracji', { area: area.label, percent: Math.round(area.ready * 100) })}
                  aria-pressed={isSelected}
                  className={cn('flex w-full flex-col items-center px-1 pb-2 pt-2.5 transition-colors active:bg-secondary', isSelected && 'bg-secondary')}
                >
                  <MuscleAreaIcon id={area.id} ready={area.ready} className="h-10 w-10" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Every area as a ledger cell: name, the number, and a hairline gauge. */}
      <ul className="mt-4 grid grid-cols-3 border-t border-border">
        {areas.map((area, index) => {
          const { fill, twText, statusLabel } = getReadinessColor(area.ready);
          const isSelected = selectedId === area.id;
          return (
            <li key={area.id} className={cn('min-w-0 border-b border-border', index % 3 !== 2 && 'border-r')}>
              <button
                type="button"
                onClick={() => handleSelectArea(area.id)}
                aria-label={`${area.label} (${statusLabel}, ${Math.round(area.ready * 100)}%)`}
                aria-pressed={isSelected}
                className={cn('relative block w-full px-3 pb-3 pt-2.5 text-left transition-colors active:bg-secondary', isSelected && 'bg-secondary')}
              >
                <span className={cn('eyebrow block truncate', isSelected && '!text-foreground')}>{area.label}</span>
                <span className={cn('num mt-1 block text-[1.75rem]', area.ready >= 1 ? 'text-foreground' : twText)}>
                  {Math.round(area.ready * 100)}
                  <span className="text-[0.5em] text-muted-foreground">%</span>
                </span>
                <span aria-hidden className="mt-1.5 block h-[3px] w-full bg-border">
                  <span className="block h-full transition-[width] duration-300" style={{ width: `${Math.max(4, area.ready * 100)}%`, backgroundColor: fill }} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {selectedArea && (
        <div className="mt-4 border-l-[3px] pl-4 animate-in fade-in-50 duration-200" style={{ borderColor: getReadinessColor(selectedArea.ready).fill }}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className={cn('eyebrow', getReadinessColor(selectedArea.ready).twText)}>
                {getReadinessColor(selectedArea.ready).statusLabel} · {Math.round(selectedArea.ready * 100)}%
              </p>
              <h3 className="mt-1 font-display text-[1.5rem] font-extrabold uppercase leading-none">{selectedArea.label}</h3>
              {areaDef?.muscles && (
                <p className="font-deck mt-1 text-[0.9375rem] text-muted-foreground">
                  {t('Partia obejmuje: {muscles}', { muscles: areaDef.muscles.map(muscle => tv(muscle)).join(', ') })}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                haptic('tap');
                setSelectedId(null);
              }}
              aria-label={t('Zamknij podgląd partii')}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="eyebrow">{t('Ostatnio')}</dt>
              <dd className="mt-0.5 font-medium">
                {selectedArea.lastDate
                  ? `${formatDistanceToNow(selectedArea.lastDate, { addSuffix: true, locale: dateLocale() })} · ${formatDate(selectedArea.lastDate, 'd MMM, HH:mm')}`
                  : t('Brak treningu w ostatnich 72h')}
              </dd>
            </div>
            <div>
              <dt className="eyebrow">{t('Gotowa')}</dt>
              <dd className="mt-0.5 font-medium">
                {selectedArea.ready >= 1
                  ? t('W pełni gotowa do mocnego wysiłku')
                  : t('Pozostało ok. {hours}h regeneracji', { hours: Math.max(1, Math.round(RECOVERY_HOURS - selectedArea.hours)) })}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  );
}
