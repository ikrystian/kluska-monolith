'use client';

import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { pl } from 'date-fns/locale';
import { CalendarX, Edit, Loader2, PlusCircle, Send, Sparkles, Trash2 } from 'lucide-react';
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ProductUpdateDialog } from '@/components/admin/ProductUpdateDialog';
import { PublishUpdateDialog } from '@/components/admin/PublishUpdateDialog';
import { useToast } from '@/hooks/use-toast';
import {
  UPDATE_AUDIENCE_LABEL,
  UPDATE_STATUS_LABEL,
  type ProductUpdateData,
  type UpdateStatus,
} from '@/lib/product-updates';

const STATUS_VARIANT: Record<UpdateStatus, 'default' | 'secondary' | 'outline'> = {
  published: 'default',
  scheduled: 'secondary',
  draft: 'outline',
};

/** While something is being sent, the list refreshes by itself. */
const POLL_MS = 5000;

const formatDate = (iso: string) => format(new Date(iso), 'd MMM yyyy, HH:mm', { locale: pl });

function ReachCell({ update }: { update: ProductUpdateData }) {
  if (update.status === 'draft') return <span className="text-sm text-muted-foreground">—</span>;
  if (update.status === 'scheduled') {
    return <span className="text-sm text-muted-foreground">{update.publishAt ? formatDate(update.publishAt) : 'Zaplanowana'}</span>;
  }

  const { delivery, channels } = update;
  const sending = delivery.state === 'pending' || delivery.state === 'running';

  return (
    <div className="space-y-1 text-sm">
      {update.publishedAt && <p className="text-xs text-muted-foreground">{formatDate(update.publishedAt)}</p>}
      {update.audienceSize !== undefined && (
        <p>
          Zobaczyło <span className="font-semibold tabular-nums">{update.seenCount ?? 0}</span> z{' '}
          <span className="tabular-nums">{update.audienceSize}</span>
        </p>
      )}
      {sending && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" />
          Rozsyłanie: {Math.max(delivery.notifications, delivery.emails + delivery.emailsFailed)} z {delivery.recipients || '…'}
        </p>
      )}
      {delivery.state === 'done' && (
        <p className="text-xs text-muted-foreground">
          {channels.notification && <>Dzwonek: {delivery.notifications}. </>}
          {channels.email && (
            <>
              E-mail: {delivery.emails}
              {delivery.emailsFailed > 0 && <span className="text-destructive"> (błędy: {delivery.emailsFailed})</span>}.
            </>
          )}
        </p>
      )}
    </div>
  );
}

export default function AdminProductUpdatesPage() {
  const { toast } = useToast();
  const [updates, setUpdates] = useState<ProductUpdateData[] | null>(null);
  const [isEditorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ProductUpdateData | null>(null);
  const [publishing, setPublishing] = useState<ProductUpdateData | null>(null);
  const [toDelete, setToDelete] = useState<ProductUpdateData | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      try {
        const response = await fetch('/api/admin/product-updates');
        if (!response.ok) throw new Error('Failed to load');
        const data = (await response.json()) as { updates: ProductUpdateData[] };
        setUpdates(data.updates);
      } catch {
        setUpdates((current) => current ?? []);
        if (!silent) toast({ title: 'Błąd', description: 'Nie udało się pobrać nowości.', variant: 'destructive' });
      }
    },
    [toast]
  );

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const anySending = updates?.some((update) => update.delivery.state === 'pending' || update.delivery.state === 'running') ?? false;
  useEffect(() => {
    if (!anySending) return;
    const timer = window.setInterval(() => void load(true), POLL_MS);
    return () => window.clearInterval(timer);
  }, [anySending, load]);

  const openEditor = (update: ProductUpdateData | null) => {
    setEditing(update);
    setEditorOpen(true);
  };

  const handleUnschedule = async (update: ProductUpdateData) => {
    setBusyId(update.id);
    try {
      const response = await fetch(`/api/admin/product-updates/${update.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'draft' }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || 'Nie udało się odwołać publikacji.');
      toast({ title: 'Odwołano', description: 'Nowość wróciła do szkiców.' });
      await load(true);
    } catch (error) {
      toast({
        title: 'Błąd',
        description: error instanceof Error ? error.message : 'Nie udało się odwołać publikacji.',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    const update = toDelete;
    setToDelete(null);
    setBusyId(update.id);
    try {
      const response = await fetch(`/api/admin/product-updates/${update.id}`, { method: 'DELETE' });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || 'Nie udało się usunąć nowości.');
      setUpdates((current) => current?.filter((other) => other.id !== update.id) ?? null);
      toast({ title: 'Usunięto', description: `„${update.title}” zniknęła z aplikacji.` });
    } catch (error) {
      toast({
        title: 'Błąd',
        description: error instanceof Error ? error.message : 'Nie udało się usunąć nowości.',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="container mx-auto p-4 md:p-8">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Sparkles className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-headline text-2xl font-extrabold tracking-tight md:text-3xl">Nowości</h1>
            <p className="text-sm text-muted-foreground">Zapowiedzi nowych funkcji: okno „Co nowego” w aplikacji, wpis w dzwonku i e-mail.</p>
          </div>
        </div>
        <Button onClick={() => openEditor(null)}>
          <PlusCircle className="mr-2 h-4 w-4" />
          Nowa nowość
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Wpisy</CardTitle>
          <CardDescription>
            Najpierw zapisujesz szkic, potem publikujesz go od razu albo na wybraną godzinę. Przy publikacji wybierasz, czy nowość ma trafić też do dzwonka i na e-mail.
            Wyłączone e-maile o nowościach respektujemy; każda wiadomość ma link do wypisu.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nowość</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Odbiorcy</TableHead>
                <TableHead>Zasięg</TableHead>
                <TableHead className="text-right">Akcje</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {updates === null &&
                Array.from({ length: 3 }).map((_, index) => (
                  <TableRow key={index}>
                    <TableCell><Skeleton className="h-10 w-56" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-20" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                    <TableCell><Skeleton className="ml-auto h-8 w-24" /></TableCell>
                  </TableRow>
                ))}

              {updates?.map((update) => (
                <TableRow key={update.id}>
                  <TableCell className="font-medium">
                    <p className="max-w-xs truncate">{update.title}</p>
                    {update.summary && <p className="max-w-xs truncate text-xs font-normal text-muted-foreground">{update.summary}</p>}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[update.status]}>{UPDATE_STATUS_LABEL[update.status]}</Badge>
                    {update.status !== 'draft' && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {update.channels.notification && <Badge variant="outline" className="text-[10px]">dzwonek</Badge>}
                        {update.channels.email && <Badge variant="outline" className="text-[10px]">e-mail</Badge>}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{UPDATE_AUDIENCE_LABEL[update.audience]}</TableCell>
                  <TableCell>
                    <ReachCell update={update} />
                  </TableCell>
                  <TableCell className="space-x-2 whitespace-nowrap text-right">
                    {update.status !== 'published' && (
                      <Button size="sm" disabled={busyId === update.id} onClick={() => setPublishing(update)}>
                        <Send className="mr-2 h-3 w-3" />
                        {update.status === 'scheduled' ? 'Zmień termin' : 'Opublikuj'}
                      </Button>
                    )}
                    {update.status === 'scheduled' && (
                      <Button variant="outline" size="sm" disabled={busyId === update.id} onClick={() => handleUnschedule(update)}>
                        <CalendarX className="mr-2 h-3 w-3" />
                        Odwołaj
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => openEditor(update)}>
                      <Edit className="mr-2 h-3 w-3" />
                      Edytuj
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={busyId === update.id || update.delivery.state === 'running'}
                      onClick={() => setToDelete(update)}
                    >
                      <Trash2 className="mr-2 h-3 w-3" />
                      Usuń
                    </Button>
                  </TableCell>
                </TableRow>
              ))}

              {updates?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                    <Sparkles className="mx-auto mb-4 h-12 w-12" />
                    <p>Nie ma jeszcze żadnych nowości.</p>
                    <p className="mt-1 text-sm">Dodaj pierwszą, żeby poinformować użytkowników o nowej funkcji.</p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ProductUpdateDialog open={isEditorOpen} onOpenChange={setEditorOpen} update={editing} onSaved={() => void load(true)} />

      <PublishUpdateDialog
        open={publishing !== null}
        onOpenChange={(open) => !open && setPublishing(null)}
        update={publishing}
        onPublished={() => void load(true)}
      />

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Usunąć tę nowość?</AlertDialogTitle>
            <AlertDialogDescription>
              „{toDelete?.title}” zniknie z aplikacji, a razem z nią wpisy, które zostawiła w dzwonkach. Wysłanych e-maili nie da się cofnąć. Tej operacji nie można cofnąć.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuluj</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Usuń nowość</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
