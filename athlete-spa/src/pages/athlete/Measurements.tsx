import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCollection, useDeleteDoc, useUser } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import type { BodyMeasurement } from '@/lib/types';
import { t } from '@/i18n';
import { Skeleton } from '@/components/ui/skeleton';
import { AddMeasurementSheet } from '@/components/measurements/AddMeasurementSheet';
import { MeasurementHero } from '@/components/measurements/MeasurementHero';
import { MeasurementHistory } from '@/components/measurements/MeasurementHistory';
import { MetricTiles } from '@/components/measurements/MetricTiles';
import { PhotoComparison } from '@/components/measurements/PhotoComparison';
import { ProgressChart } from '@/components/measurements/ProgressChart';
import { seriesOf, type MetricKey } from '@/components/measurements/measurement-utils';
import { TourAnchor } from '@/components/tour/TourAnchor';
import { failedReads, ScreenLoadError } from '@/components/ui/states';

export default function MeasurementsPage() {
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const { deleteDoc } = useDeleteDoc();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [metric, setMetric] = useState<MetricKey>('weight');
  const chartRef = useRef<HTMLDivElement>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  // "+" shortcuts land here with ?add=1 and go straight to the form.
  useEffect(() => {
    if (searchParams.get('add') !== '1') return;
    setSheetOpen(true);
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const { data, isLoading, error, refetch } = useCollection<BodyMeasurement>(
    user ? 'bodyMeasurements' : null,
    { ownerId: user?.uid },
    { sort: { date: -1 } }
  );

  const loading = isUserLoading || isLoading;
  const measurements = useMemo(() => (isUserLoading ? [] : data ?? []), [data, isUserLoading]);
  const weights = useMemo(() => seriesOf(measurements, 'weight'), [measurements]);

  const selectMetric = (key: MetricKey) => {
    setMetric(key);
    chartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const remove = async (measurement: BodyMeasurement) => {
    try {
      await deleteDoc('bodyMeasurements', measurement.id);
      toast({ title: t('Pomiar usunięty') });
      refetch();
    } catch {
      toast({ title: t('Nie udało się usunąć pomiaru'), variant: 'destructive' });
    }
  };

  const retry = failedReads({ data, error, refetch });
  if (retry) return <ScreenLoadError onRetry={retry} />;

  return (
    <div className="page space-y-6">
      <TourAnchor name="measurements-hero">
        <MeasurementHero weights={weights} isLoading={loading} onAdd={() => setSheetOpen(true)} />
      </TourAnchor>

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 rounded-md" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-lg" />
        </div>
      ) : measurements.length > 0 ? (
        <>
          <TourAnchor name="measurements-tiles">
            <MetricTiles measurements={measurements} selected={metric} onSelect={selectMetric} />
          </TourAnchor>

          <div ref={chartRef} data-tour="measurements-chart" className="scroll-mt-24">
            <ProgressChart measurements={measurements} metric={metric} onMetricChange={setMetric} />
          </div>

          <TourAnchor name="measurements-photos">
            <PhotoComparison measurements={measurements} />
          </TourAnchor>

          <TourAnchor name="measurements-history">
            <MeasurementHistory measurements={measurements} onDelete={remove} />
          </TourAnchor>
        </>
      ) : null}

      {user && (
        <AddMeasurementSheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          ownerId={user.uid}
          measurements={measurements}
          onSaved={refetch}
        />
      )}
    </div>
  );
}
