'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Award, Edit, Loader2, PlusCircle, Sparkles, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { TrackEditorDialog, type TrackPayload } from '@/components/admin/achievement-tracks/TrackEditorDialog';
import type { AdminTrack, BadgeOption, TracksResponse } from '@/components/admin/achievement-tracks/types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || 'Coś poszło nie tak. Spróbuj ponownie.');
  return data as T;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const toPayload = (track: AdminTrack, patch: Partial<TrackPayload> = {}): TrackPayload => ({
  title: track.title,
  blurb: track.blurb,
  metric: track.metric,
  unit: track.unit,
  scale: track.scale,
  icon: track.icon,
  order: track.order,
  isActive: track.isActive,
  tiers: track.tiers.map(tier => ({
    key: tier.key,
    threshold: tier.threshold,
    name: tier.name,
    rarity: tier.rarity,
    xp: tier.xp,
    badgeId: tier.badgeId,
  })),
  ...patch,
});

export default function AdminAchievementTracksPage() {
  const { toast } = useToast();
  const [data, setData] = useState<TracksResponse | null>(null);
  const [badges, setBadges] = useState<BadgeOption[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<AdminTrack | null>(null);
  const [toDelete, setToDelete] = useState<AdminTrack | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fail = useCallback(
    (cause: unknown, fallback: string) =>
      toast({ title: 'Błąd', description: cause instanceof Error ? cause.message : fallback, variant: 'destructive' }),
    [toast]
  );

  const load = useCallback(async () => {
    try {
      const [tracks, badgeList] = await Promise.all([
        request<TracksResponse>('/api/admin/achievement-tracks'),
        request<BadgeOption[]>('/api/gamification/admin/badges'),
      ]);
      setData(tracks);
      setBadges(badgeList);
    } catch (cause) {
      setData(current => current ?? { tracks: [], metrics: [], icons: [], units: [] });
      fail(cause, 'Nie udało się pobrać ścieżek osiągnięć.');
    }
  }, [fail]);

  useEffect(() => {
    void load();
  }, [load]);

  const metricLabel = useMemo(() => new Map(data?.metrics.map(metric => [metric.value, metric.label]) ?? []), [data]);
  const nextOrder = useMemo(() => Math.max(0, ...(data?.tracks.map(track => track.order) ?? [0])) + 10, [data]);

  const save = async (payload: TrackPayload) => {
    if (editing) {
      await request(`/api/admin/achievement-tracks/${editing.id}`, json('PUT', payload));
      toast({ title: 'Zapisano', description: `Ścieżka „${payload.title}” została zaktualizowana.` });
    } else {
      await request('/api/admin/achievement-tracks', json('POST', payload));
      toast({ title: 'Utworzono', description: `Dodano ścieżkę „${payload.title}”.` });
    }
    await load();
  };

  const toggleActive = async (track: AdminTrack, isActive: boolean) => {
    setBusyId(track.id);
    try {
      await request(`/api/admin/achievement-tracks/${track.id}`, json('PUT', toPayload(track, { isActive })));
      await load();
    } catch (cause) {
      fail(cause, 'Nie udało się zmienić statusu.');
    } finally {
      setBusyId(null);
    }
  };

  const createBadges = async (track: AdminTrack) => {
    setBusyId(track.id);
    try {
      const result = await request<{ created: number }>(`/api/admin/achievement-tracks/${track.id}/badges`, { method: 'POST' });
      toast({
        title: result.created > 0 ? 'Odznaki utworzone' : 'Nic do zrobienia',
        description:
          result.created > 0
            ? `Utworzono i przypięto ${result.created} odznak. Grafiki dodasz w edytorze odznak.`
            : 'Każdy poziom tej ścieżki ma już odznakę.',
      });
      await load();
    } catch (cause) {
      fail(cause, 'Nie udało się utworzyć odznak.');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusyId(toDelete.id);
    try {
      await request(`/api/admin/achievement-tracks/${toDelete.id}`, { method: 'DELETE' });
      toast({ title: 'Usunięto', description: `Ścieżka „${toDelete.title}” została usunięta.` });
      await load();
    } catch (cause) {
      fail(cause, 'Nie udało się usunąć ścieżki.');
    } finally {
      setBusyId(null);
      setToDelete(null);
    }
  };

  return (
    <div className="container mx-auto space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-headline text-3xl font-bold">Ścieżki osiągnięć</h1>
          <p className="text-muted-foreground">
            Osiągnięcia widoczne w aplikacji w „Cele i nagrody → Osiągnięcia”. Każdy poziom może przyznawać odznakę z{' '}
            <Link href="/admin/badges" className="underline">
              edytora odznak
            </Link>
            .
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setEditorOpen(true);
          }}
          disabled={!data}
        >
          <PlusCircle className="mr-2 h-4 w-4" /> Nowa ścieżka
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Ścieżki</CardTitle>
          <CardDescription>
            Zmiany działają od razu (najpóźniej po minucie). Zdobyte poziomy zostają u użytkowników także po zmianie progów.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!data ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : data.tracks.length === 0 ? (
            <p className="py-10 text-center text-muted-foreground">Brak ścieżek. Dodaj pierwszą.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Kolejn.</TableHead>
                  <TableHead>Ścieżka</TableHead>
                  <TableHead>Statystyka</TableHead>
                  <TableHead>Poziomy</TableHead>
                  <TableHead>Odznaki</TableHead>
                  <TableHead>Aktywna</TableHead>
                  <TableHead className="text-right">Akcje</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.tracks.map(track => {
                  const withBadge = track.tiers.filter(tier => tier.badge).length;
                  const busy = busyId === track.id;
                  return (
                    <TableRow key={track.id} className={track.isActive ? undefined : 'opacity-60'}>
                      <TableCell className="tabular-nums">{track.order}</TableCell>
                      <TableCell>
                        <div className="font-medium">{track.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {track.trackId} · ikona: {track.icon}
                          {track.blurb && ` · ${track.blurb}`}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">{metricLabel.get(track.metric) ?? track.metric}</TableCell>
                      <TableCell>
                        <div className="text-sm tabular-nums">{track.tiers.length}</div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {track.tiers.map(tier => tier.threshold.toLocaleString('pl-PL')).join(' · ')}
                          {track.unit && ` ${track.unit}`}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge variant={withBadge === track.tiers.length ? 'default' : 'secondary'}>
                            {withBadge}/{track.tiers.length}
                          </Badge>
                          <div className="flex -space-x-1.5">
                            {track.tiers
                              .filter(tier => tier.badge?.iconUrl)
                              .slice(0, 5)
                              .map(tier => (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  key={tier.key}
                                  src={tier.badge!.iconUrl}
                                  alt={tier.badge!.name}
                                  title={tier.badge!.name}
                                  className="h-6 w-6 rounded-full border-2 border-background object-cover"
                                />
                              ))}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Switch checked={track.isActive} disabled={busy} onCheckedChange={value => void toggleActive(track, value)} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {busy && <Loader2 className="mt-2 h-4 w-4 animate-spin text-muted-foreground" />}
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Utwórz brakujące odznaki"
                            disabled={busy || withBadge === track.tiers.length}
                            onClick={() => void createBadges(track)}
                          >
                            <Sparkles className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Edytuj"
                            onClick={() => {
                              setEditing(track);
                              setEditorOpen(true);
                            }}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Usuń"
                            className="text-destructive hover:text-destructive"
                            onClick={() => setToDelete(track)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Award className="h-4 w-4" />
        Odznaka przypięta do poziomu jest przyznawana tylko za ten poziom — jej własny warunek i punkty są pomijane.
      </p>

      {data && (
        <TrackEditorDialog
          open={editorOpen}
          onOpenChange={setEditorOpen}
          track={editing}
          dictionaries={data}
          badges={badges}
          nextOrder={nextOrder}
          onSave={save}
        />
      )}

      <AlertDialog open={toDelete !== null} onOpenChange={open => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Usunąć ścieżkę „{toDelete?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Ścieżka zniknie z aplikacji. Zdobyte poziomy i przyznane odznaki zostaną w profilach, ale przestaną być liczone.
              Jeśli chcesz ją tylko ukryć, wyłącz przełącznik „Aktywna”.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuluj</AlertDialogCancel>
            <AlertDialogAction onClick={() => void remove()} className="bg-destructive hover:bg-destructive/90">
              Usuń
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
