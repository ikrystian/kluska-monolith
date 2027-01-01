import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ArrowDownRight, ArrowUpRight, Camera, Eye, Trash2 } from 'lucide-react';
import { ZoomMark } from '@/components/ui/pill';
import { Button } from '@/components/ui/button';
import { ImageLightbox } from '@/components/shared/ImageLightbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { GroupHeader, SectionHeader } from '@/components/ui/section';
import { resolveMediaUrl } from '@/lib/api-client';
import type { BodyMeasurement } from '@/lib/types';
import { formatDate, formatDecimal, t } from '@/i18n';
import { CIRCUMFERENCES, formatDelta, metricValue, monthLabel } from './measurement-utils';

const PAGE = 10;

interface MeasurementHistoryProps {
  /** Newest first. */
  measurements: BodyMeasurement[];
  onDelete: (measurement: BodyMeasurement) => Promise<void>;
}

/** Timeline of every entry, grouped by month, replacing the old 8-column table that never fit a phone. */
export function MeasurementHistory({ measurements, onDelete }: MeasurementHistoryProps) {
  const [visible, setVisible] = useState(PAGE);
  const [viewer, setViewer] = useState<{ photos: string[]; index: number } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BodyMeasurement | null>(null);

  const groups = useMemo(() => {
    const out: { month: string; items: { entry: BodyMeasurement; delta: number | null }[] }[] = [];
    measurements.slice(0, visible).forEach((entry, i) => {
      // Weight change against the next-older entry that has a weight.
      const older = measurements.slice(i + 1).find(m => metricValue(m, 'weight') !== undefined);
      const delta = older && entry.weight ? entry.weight - older.weight : null;
      const month = monthLabel(entry.date);
      const group = out[out.length - 1];
      if (group?.month === month) group.items.push({ entry, delta });
      else out.push({ month, items: [{ entry, delta }] });
    });
    return out;
  }, [measurements, visible]);

  return (
    <section>
      <SectionHeader kicker={t('Dziennik')} title={t('Historia pomiarów')} />

      <div className="space-y-6">
        {groups.map(group => (
          <div key={group.month}>
            <GroupHeader className="mb-1" title={group.month} />
            <ul className="stagger-rise divide-y divide-border border-y border-border">
              {group.items.map(({ entry, delta }) => {
                const date = new Date(entry.date);
                const circs = CIRCUMFERENCES.map(m => ({ m, v: metricValue(entry, m.key) })).filter(c => c.v !== undefined);
                const photos = entry.photoURLs ?? [];
                return (
                  <li key={entry.id} className="flex gap-4 py-3.5">
                    <div className="w-12 shrink-0 text-center">
                      <p className="num text-[2.25rem]">{format(date, 'd')}</p>
                      <p className="font-label mt-1 text-[10px] font-bold text-muted-foreground">
                        {formatDate(date, 'LLL')}
                      </p>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <p className="num text-[1.75rem]">
                          {formatDecimal(entry.weight, 1)} <span className="font-body text-sm font-medium text-muted-foreground">kg</span>
                        </p>
                        {delta !== null && delta !== 0 && (
                          <span className="inline-flex items-center gap-0.5 rounded-sm border border-border px-1.5 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
                            {delta > 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                            {formatDelta(delta, 'kg')}
                          </span>
                        )}
                      </div>

                      {circs.length > 0 && (
                        <ul className="mt-2 flex flex-wrap gap-1.5">
                          {circs.map(({ m, v }) => (
                            <li key={m.key} className="rounded-sm border border-border px-1.5 py-0.5 text-xs tabular-nums">
                              <span className="text-muted-foreground">{m.label} </span>
                              <span className="font-semibold">{formatDecimal(v!, 1)}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {photos.length > 0 && (
                        <div className="mt-3 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                          {photos.map((url, i) => (
                            <button
                              key={url}
                              type="button"
                              onClick={() => setViewer({ photos, index: i })}
                              aria-label={t('Zobacz zdjęcie {index} z {total}', { index: i + 1, total: photos.length })}
                              className="relative h-16 w-12 shrink-0 overflow-hidden rounded-md press"
                            >
                              <img src={resolveMediaUrl(url)} alt="" loading="lazy" className="h-full w-full object-cover" />
                              <ZoomMark className="bottom-1 right-1 h-5 w-5" />
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                        <span className="flex items-center gap-3">
                          {entry.sharedWithTrainer && (
                            <span className="inline-flex items-center gap-1">
                              <Eye className="h-3.5 w-3.5" /> {t('Widoczne dla trenera')}
                            </span>
                          )}
                          {photos.length === 0 && (
                            <span className="inline-flex items-center gap-1 opacity-60">
                              <Camera className="h-3.5 w-3.5" /> {t('Bez zdjęć')}
                            </span>
                          )}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="-mr-2 h-8 w-8 text-muted-foreground hover:text-destructive"
                          aria-label={t('Usuń pomiar z {date}', { date: formatDate(date, 'd MMMM yyyy') })}
                          onClick={() => setPendingDelete(entry)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {visible < measurements.length && (
        <Button variant="outline" className="mt-5 w-full" onClick={() => setVisible(v => v + PAGE)}>
          {t('Pokaż starsze ({count})', { count: measurements.length - visible })}
        </Button>
      )}

      <ImageLightbox
        images={viewer?.photos ?? []}
        index={viewer?.index ?? null}
        onIndexChange={i => setViewer(v => (v && i !== null ? { ...v, index: i } : null))}
        title={t('Zdjęcia pomiaru')}
      />

      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={o => !o && setPendingDelete(null)}
        title={t('Usunąć ten pomiar?')}
        description={pendingDelete &&
        t('Pomiar z {date} zniknie z historii i wykresów. Tej operacji nie można cofnąć.', {
          date: formatDate(new Date(pendingDelete.date), 'd MMMM yyyy'),
        })}
        confirmLabel={t('Usuń')}
        onConfirm={() => {
          if (pendingDelete) void onDelete(pendingDelete);
          setPendingDelete(null);
        }}
      />
    </section>
  );
}
