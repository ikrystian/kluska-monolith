import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CloudDownload, Film, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { formatDate, formatDecimal, formatNumber, plural, pluralForm, t } from '@/i18n';
import {
  cancelOfflineDownload,
  deleteOfflineExercises,
  downloadOfflineExercises,
  getOfflineExercisesState,
  subscribeOfflineExercises,
} from '@/lib/offline-exercises';
import { SettingsGroup, SettingsRow } from './profile-ui';

const C = {
  download: 'hsl(var(--primary))',
  animations: 'hsl(var(--chart-2))',
  delete: 'hsl(var(--destructive))',
};

const ANIMATIONS_PREF_KEY = 'athlete-spa:offline-animations';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${formatDecimal(bytes / 1024 / 1024, bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${formatDecimal(bytes / 1024 / 1024 / 1024, 1)} GB`;
}

function readAnimationsPref(): boolean {
  try {
    return localStorage.getItem(ANIMATIONS_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

/** "Pobierz dane": the exercise library with media stored on the device for fully offline search. */
export function OfflineDataSection() {
  const { toast } = useToast();
  const { ready, meta, mediaBytes, progress, error } = useSyncExternalStore(
    subscribeOfflineExercises,
    getOfflineExercisesState
  );
  const [withAnimations, setWithAnimations] = useState(readAnimationsPref);
  const downloading = progress !== null;

  // Report the outcome once a download this screen started finishes.
  const wasDownloading = useRef(false);
  useEffect(() => {
    if (wasDownloading.current && !downloading) {
      if (error) {
        toast({ variant: 'destructive', title: t('Nie udało się pobrać danych'), description: error });
      } else if (meta) {
        toast({
          title: t('Dane pobrane'),
          description: meta.failedMedia
            ? t('Ćwiczenia działają offline. {files} nie udało się pobrać — spróbuj ponownie później.', {
                files: plural(meta.failedMedia, 'plik', 'pliki', 'plików'),
              })
            : t('Ćwiczenia działają teraz w 100% offline.'),
        });
      }
    }
    wasDownloading.current = downloading;
  }, [downloading, error, meta, toast]);

  const handleAnimationsChange = (checked: boolean) => {
    setWithAnimations(checked);
    try {
      localStorage.setItem(ANIMATIONS_PREF_KEY, checked ? '1' : '0');
    } catch {
      // Preference just won't stick.
    }
  };

  const status = meta
    ? t('{exercises} · {size} · {date}', {
        exercises: `${formatNumber(meta.exerciseCount)} ${pluralForm(meta.exerciseCount, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}`,
        size: formatBytes(mediaBytes),
        date: formatDate(new Date(meta.downloadedAt), 'd MMM, HH:mm'),
      })
    : t('Ćwiczenia z obrazkami na telefonie — wyszukiwanie bez internetu.');

  const progressLabel = !progress
    ? ''
    : progress.phase === 'exercises'
      ? t('Pobieranie listy ćwiczeń…')
      : progress.phase === 'saving'
        ? t('Zapisywanie…')
        : t('Multimedia {done} / {total} · {size}', {
            done: formatNumber(progress.done),
            total: formatNumber(progress.total),
            size: formatBytes(progress.bytes),
          });
  const percent = progress?.phase === 'media' && progress.total ? (progress.done / progress.total) * 100 : progress?.phase === 'saving' ? 100 : 0;

  return (
    <SettingsGroup
      title={t('Dane offline')}
      tour="settings-offline"
      footer={
        meta
          ? t('Wyszukiwanie i filtry ćwiczeń działają na pobranych danych, bez zapytań do serwera. Zaktualizuj, gdy pojawią się nowe ćwiczenia.')
          : t('Bez animacji to ok. 20 MB, z animacjami ok. 400 MB — najlepiej pobierać przez Wi‑Fi.')
      }
    >
      <SettingsRow
        icon={CloudDownload}
        color={C.download}
        title={t('Pobierz dane')}
        description={meta?.withAnimations ? t('{status} · z animacjami', { status }) : status}
        disabled={!ready}
        control={
          <Button
            type="button"
            size="sm"
            variant={meta ? 'secondary' : 'default'}
            disabled={!ready || downloading}
            onClick={() => void downloadOfflineExercises({ withAnimations })}
          >
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : meta ? t('Aktualizuj') : t('Pobierz')}
          </Button>
        }
      />

      {progress && (
        <div className="space-y-2 py-3.5">
          <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className="tabular-nums">{progressLabel}</span>
            {progress.phase !== 'saving' && (
              <button type="button" className="press font-semibold text-foreground" onClick={cancelOfflineDownload}>
                {t('Anuluj')}
              </button>
            )}
          </div>
          <Progress value={percent} aria-label={t('Postęp pobierania')} />
        </div>
      )}

      <SettingsRow
        icon={Film}
        color={C.animations}
        htmlFor="offline-animations"
        title={t('Animacje ćwiczeń')}
        description={t('Filmy z ruchem w szczegółach ćwiczenia (ok. 400 MB).')}
        disabled={downloading}
        control={
          <Switch
            id="offline-animations"
            checked={withAnimations}
            disabled={downloading}
            onCheckedChange={handleAnimationsChange}
          />
        }
      />

      {meta && !downloading && (
        <SettingsRow
          icon={Trash2}
          color={C.delete}
          title={t('Usuń dane offline')}
          description={t('Zwolni miejsce; ćwiczenia znów będą wczytywane z serwera.')}
          control={
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-destructive/30 text-destructive"
              onClick={() => {
                void deleteOfflineExercises().then(() => toast({ title: t('Usunięto dane offline') }));
              }}
            >
              {t('Usuń')}
            </Button>
          }
        />
      )}
    </SettingsGroup>
  );
}
