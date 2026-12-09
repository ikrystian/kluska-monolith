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

  const { data, isLoading, refetch } = useCollection<BodyMeasurement>(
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

  return (
    <div className="page space-y-4">
      <TourAnchor name="measurements-hero">
        <MeasurementHero weights={weights} isLoading={loading} onAdd={() => setSheetOpen(true)} />
      </TourAnchor>

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-2.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-[1.4rem]" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      ) : measurements.length > 0 ? (
        <>
          <TourAnchor name="measurements-tiles">
            <MetricTiles measurements={measurements} selected={metric} onSelect={selectMetric} />
          </TourAnchor>

          <div ref={chartRef} className="scroll-mt-24">
            <ProgressChart measurements={measurements} metric={metric} onMetricChange={setMetric} />
          </div>

          <TourAnchor name="measurements-photos">
            <PhotoComparison measurements={measurements} />
          </TourAnchor>

          <MeasurementHistory measurements={measurements} onDelete={remove} />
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
