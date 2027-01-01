import { FileDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSaveFile } from '@/hooks/useSaveFile';
import { apiFetch } from '@/lib/api-client';
import { todayISO } from '@/lib/iso-day';
import { getLanguage, t } from '@/i18n';
import { SettingsGroup, SettingsRow } from './profile-ui';

/** The athlete's training history as a spreadsheet file. */
export function ExportDataSection() {
  const { save, isSaving } = useSaveFile();

  const exportWorkouts = () =>
    save(async () => {
      const response = await apiFetch(`/api/athlete/export/workouts?lang=${getLanguage()}`);
      if (!response.ok) throw new Error(`Export failed: ${response.status}`);
      // text() drops the byte order mark, and without it Excel misreads Polish letters.
      const text = (await response.text()).replace(/^\uFEFF/, '');
      return { name: `treningi-${todayISO()}.csv`, text: `\uFEFF${text}`, type: 'text/csv;charset=utf-8' };
    });

  return (
    <SettingsGroup title={t('Twoje dane')} tour="settings-export" footer={t('Trasę biegu pobierzesz jako GPX na ekranie tego biegu.')}>
      <SettingsRow
        icon={FileDown}
        color="hsl(var(--chart-4))"
        title={t('Historia treningów')}
        description={t('Plik CSV do Excela, każda seria w osobnym wierszu')}
        control={
          <Button type="button" size="sm" variant="secondary" disabled={isSaving} onClick={() => void exportWorkouts()}>
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : t('Pobierz')}
          </Button>
        }
      />
    </SettingsGroup>
  );
}
