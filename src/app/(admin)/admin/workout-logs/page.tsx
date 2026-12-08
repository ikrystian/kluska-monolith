'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { format } from 'date-fns';
import { pl } from 'date-fns/locale';
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Calendar,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Clock,
    Dumbbell,
    Loader2,
    Pencil,
    Search,
    Trash2,
    X,
} from 'lucide-react';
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { RecordSheet } from '@/components/admin/resource/RecordSheet';
import { useToast } from '@/hooks/use-toast';
import { adminFetch, refreshResource } from '@/lib/admin/client';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 25;

type WorkoutStatus = 'in-progress' | 'completed' | 'cancelled';
type SortField = 'athleteName' | 'workoutName' | 'startTime' | 'duration' | 'status';

interface AthleteProfile {
    _id: string;
    name: string;
    email: string;
    avatarUrl?: string;
}

interface WorkoutLogItem {
    _id: string;
    workoutName: string;
    startTime: string;
    endTime?: string;
    duration?: number;
    status: WorkoutStatus;
    athleteId: string;
    gymId?: string;
    gymName?: string;
    feedback?: string;
    athlete?: AthleteProfile | null;
}

interface WorkoutLogsResponse {
    data: WorkoutLogItem[];
    total: number;
    page: number;
    limit: number;
}

const STATUS_LABELS: Record<WorkoutStatus, string> = {
    completed: 'Ukończony',
    'in-progress': 'W trakcie',
    cancelled: 'Anulowany',
};

function toDayBoundaryIso(dateValue: string, bound: 'start' | 'end'): string | null {
    if (!dateValue) return null;
    const suffix = bound === 'start' ? 'T00:00:00.000' : 'T23:59:59.999';
    const date = new Date(`${dateValue}${suffix}`);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function getStatusBadge(status: string) {
    switch (status) {
        case 'completed':
            return <Badge variant="default" className="bg-green-600">Ukończony</Badge>;
        case 'in-progress':
            return <Badge variant="secondary" className="bg-blue-100 text-blue-800">W trakcie</Badge>;
        case 'cancelled':
            return <Badge variant="destructive">Anulowany</Badge>;
        default:
            return <Badge variant="outline">{status}</Badge>;
    }
}

function getInitials(name: string) {
    return name
        .split(' ')
        .filter(Boolean)
        .map((n) => n[0])
        .join('')
        .toUpperCase() || 'U';
}

function formatDuration(minutes?: number) {
    if (minutes === undefined || minutes === null) return '-';
    if (minutes === 0) return '0m';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
}

function formatLogsAccusative(count: number) {
    if (count === 1) return 'log';
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'logi';
    return 'logów';
}

function formatLogsGenitive(count: number) {
    return count === 1 ? 'logu' : 'logów';
}

function AdminWorkoutLogsContent() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { toast } = useToast();

    const [searchText, setSearchText] = useState('');
    const [q, setQ] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | WorkoutStatus>('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [sort, setSort] = useState<{ field: SortField; dir: 'asc' | 'desc' }>({
        field: 'startTime',
        dir: 'desc',
    });
    const [page, setPage] = useState(1);

    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [bulkAction, setBulkAction] = useState<'status' | 'delete' | null>(null);
    const [isBulkDeleteOpen, setBulkDeleteOpen] = useState(false);

    const [logToDelete, setLogToDelete] = useState<WorkoutLogItem | null>(null);
    const [isDeletingSingle, setIsDeletingSingle] = useState(false);

    const openRecordId = searchParams.get('record');
    const athleteFilter = searchParams.get('athleteId') ?? '';

    const setRecordParam = (id: string | null) => {
        const params = new URLSearchParams(searchParams.toString());
        if (id === null) params.delete('record');
        else params.set('record', id);
        const text = params.toString();
        router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
    };

    const clearAthleteFilter = () => {
        const params = new URLSearchParams(searchParams.toString());
        params.delete('athleteId');
        const text = params.toString();
        router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
        setPage(1);
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            const trimmed = searchText.trim();
            if (trimmed !== q) {
                setQ(trimmed);
                setPage(1);
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [searchText, q]);

    const requestUrl = useMemo(() => {
        const params = new URLSearchParams({
            page: String(page),
            limit: String(PAGE_SIZE),
            sort: sort.field,
            dir: sort.dir,
        });
        if (q) params.set('q', q);
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (athleteFilter) params.set('athleteId', athleteFilter);
        const fromIso = toDayBoundaryIso(dateFrom, 'start');
        const toIso = toDayBoundaryIso(dateTo, 'end');
        if (fromIso) params.set('dateFrom', fromIso);
        if (toIso) params.set('dateTo', toIso);
        return `/api/admin/workout-logs?${params.toString()}`;
    }, [page, sort, q, statusFilter, athleteFilter, dateFrom, dateTo]);

    const { data, error, isLoading, isValidating, mutate } = useSWR<WorkoutLogsResponse>(
        requestUrl,
        adminFetch,
        { keepPreviousData: true }
    );

    const logs = useMemo(() => data?.data ?? [], [data]);
    const total = data?.total ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

    useEffect(() => {
        setSelectedIds(new Set());
    }, [page, q, statusFilter, athleteFilter, dateFrom, dateTo, sort]);

    useEffect(() => {
        const visibleIds = new Set(logs.map((log) => log._id));
        setSelectedIds((prev) => {
            if (prev.size === 0) return prev;
            let changed = false;
            const next = new Set<string>();
            prev.forEach((id) => {
                if (visibleIds.has(id)) next.add(id);
                else changed = true;
            });
            return changed ? next : prev;
        });
    }, [logs]);

    const isBulkBusy = bulkAction !== null;
    const hasActiveFilters = Boolean(
        q || statusFilter !== 'all' || dateFrom || dateTo || athleteFilter
    );
    const allPageSelected = logs.length > 0 && logs.every((log) => selectedIds.has(log._id));

    const resetFilters = () => {
        setSearchText('');
        setQ('');
        setStatusFilter('all');
        setDateFrom('');
        setDateTo('');
        if (athleteFilter) {
            const params = new URLSearchParams(searchParams.toString());
            params.delete('athleteId');
            const text = params.toString();
            router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
        }
        setPage(1);
    };

    const toggleSort = (field: SortField) => {
        setPage(1);
        setSort((current) => {
            if (current.field !== field) {
                const defaultDir = field === 'startTime' || field === 'duration' ? 'desc' : 'asc';
                return { field, dir: defaultDir };
            }
            return { field, dir: current.dir === 'asc' ? 'desc' : 'asc' };
        });
    };

    const toggleSelectPage = (checked: boolean) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            for (const log of logs) {
                if (checked) next.add(log._id);
                else next.delete(log._id);
            }
            return next;
        });
    };

    const toggleSelectLog = (id: string, checked: boolean) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (checked) next.add(id);
            else next.delete(id);
            return next;
        });
    };

    const handleDeleteSingle = async () => {
        if (!logToDelete || isDeletingSingle) return;
        const deletingId = logToDelete._id;
        setIsDeletingSingle(true);
        try {
            await adminFetch(`/api/admin/workout-logs/${deletingId}`, { method: 'DELETE' });
            toast({
                title: 'Usunięto!',
                description: `Usunięto wpis treningu „${logToDelete.workoutName}”.`,
                variant: 'destructive',
            });
            setLogToDelete(null);
            setSelectedIds((prev) => {
                if (!prev.has(deletingId)) return prev;
                const next = new Set(prev);
                next.delete(deletingId);
                return next;
            });
            if (logs.length === 1 && page > 1) {
                setPage((p) => p - 1);
            } else {
                void mutate();
            }
            void refreshResource('workoutLogs');
        } catch (err) {
            toast({
                title: 'Błąd',
                description: err instanceof Error ? err.message : 'Nie udało się usunąć logu treningowego.',
                variant: 'destructive',
            });
        } finally {
            setIsDeletingSingle(false);
        }
    };

    const handleBulkStatusChange = async (targetStatus: WorkoutStatus) => {
        if (isBulkBusy || selectedIds.size === 0) return;

        const selectedLogs = logs.filter((log) => selectedIds.has(log._id));
        const idsToUpdate = selectedLogs
            .filter((log) => log.status !== targetStatus)
            .map((log) => log._id);

        if (idsToUpdate.length === 0) {
            toast({
                title: 'Brak zmian',
                description: `Wszystkie zaznaczone logi mają już status „${STATUS_LABELS[targetStatus]}”.`,
            });
            return;
        }

        setBulkAction('status');
        try {
            const result = await adminFetch<{ updated: number; failed: { id: string; error: string }[] }>(
                '/api/admin/workout-logs',
                {
                    method: 'PATCH',
                    body: JSON.stringify({ ids: idsToUpdate, status: targetStatus }),
                }
            );

            if (result.updated > 0) {
                await mutate();
                void refreshResource('workoutLogs');
            }

            if (result.failed.length === 0) {
                setSelectedIds(new Set());
                toast({
                    title: 'Zaktualizowano status!',
                    description: `Zmieniono status ${result.updated} ${formatLogsGenitive(result.updated)} na „${STATUS_LABELS[targetStatus]}”.`,
                });
            } else {
                setSelectedIds(new Set(result.failed.map((f) => f.id)));
                toast({
                    title: 'Częściowy błąd',
                    description: `Zaktualizowano ${result.updated}, nie udało się zaktualizować ${result.failed.length}: ${result.failed[0].error}`,
                    variant: 'destructive',
                });
            }
        } catch (err) {
            toast({
                title: 'Błąd',
                description: err instanceof Error ? err.message : 'Nie udało się zmienić statusu zaznaczonych logów.',
                variant: 'destructive',
            });
        } finally {
            setBulkAction(null);
        }
    };

    const handleBulkDelete = async () => {
        if (isBulkBusy || selectedIds.size === 0) return;

        const idsToDelete = Array.from(selectedIds);
        setBulkAction('delete');
        try {
            const result = await adminFetch<{ deleted: number; failed: { id: string; error: string }[] }>(
                '/api/admin/workout-logs',
                {
                    method: 'DELETE',
                    body: JSON.stringify({ ids: idsToDelete }),
                }
            );

            setBulkDeleteOpen(false);

            if (result.deleted > 0) {
                const remainingOnPage = logs.length - result.deleted;
                if (remainingOnPage <= 0 && page > 1) {
                    setPage((p) => p - 1);
                } else {
                    await mutate();
                }
                void refreshResource('workoutLogs');
            }

            if (result.failed.length === 0) {
                setSelectedIds(new Set());
                toast({
                    title: 'Usunięto!',
                    description: `Usunięto ${result.deleted} ${formatLogsAccusative(result.deleted)}.`,
                    variant: 'destructive',
                });
            } else {
                setSelectedIds(new Set(result.failed.map((f) => f.id)));
                toast({
                    title: 'Częściowy błąd',
                    description: `Usunięto ${result.deleted}, nie udało się usunąć ${result.failed.length}: ${result.failed[0].error}`,
                    variant: 'destructive',
                });
            }
        } catch (err) {
            toast({
                title: 'Błąd',
                description: err instanceof Error ? err.message : 'Nie udało się usunąć zaznaczonych logów.',
                variant: 'destructive',
            });
        } finally {
            setBulkAction(null);
        }
    };

    const renderSortHeader = (field: SortField, label: string) => {
        const isActive = sort.field === field;
        const Icon = !isActive ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
        return (
            <button
                type="button"
                className="inline-flex items-center gap-1 whitespace-nowrap font-medium hover:text-foreground"
                onClick={() => toggleSort(field)}
            >
                {label}
                <Icon className={cn('h-3.5 w-3.5', !isActive && 'opacity-40')} />
            </button>
        );
    };

    return (
        <div className="container mx-auto p-4 md:p-8">
            <h1 className="mb-6 font-headline text-3xl font-bold">Logi Treningowe</h1>
            <Card>
                <CardHeader>
                    <CardTitle>Historia Treningów</CardTitle>
                    <CardDescription>
                        Przeglądaj, filtruj, edytuj i usuwaj treningi wykonane przez sportowców.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                        <div className="relative min-w-0 flex-1">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={searchText}
                                onChange={(event) => setSearchText(event.target.value)}
                                placeholder="Szukaj po treningu, sportowcu, siłowni lub ID…"
                                className="pl-9 pr-9"
                            />
                            {searchText && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearchText('');
                                        setQ('');
                                        setPage(1);
                                    }}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                    aria-label="Wyczyść wyszukiwanie"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                        <Select
                            value={statusFilter}
                            onValueChange={(value) => {
                                setStatusFilter(value as 'all' | WorkoutStatus);
                                setPage(1);
                            }}
                        >
                            <SelectTrigger className="w-full lg:w-48" aria-label="Filtruj po statusie">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Status: wszystkie</SelectItem>
                                <SelectItem value="completed">Ukończony</SelectItem>
                                <SelectItem value="in-progress">W trakcie</SelectItem>
                                <SelectItem value="cancelled">Anulowany</SelectItem>
                            </SelectContent>
                        </Select>
                        <div className="flex flex-wrap items-center gap-2">
                            <Input
                                type="date"
                                value={dateFrom}
                                onChange={(event) => {
                                    setDateFrom(event.target.value);
                                    setPage(1);
                                }}
                                aria-label="Data od"
                                title="Data od"
                                className="w-full sm:w-40"
                            />
                            <Input
                                type="date"
                                value={dateTo}
                                onChange={(event) => {
                                    setDateTo(event.target.value);
                                    setPage(1);
                                }}
                                aria-label="Data do"
                                title="Data do"
                                className="w-full sm:w-40"
                            />
                        </div>
                    </div>

                    {hasActiveFilters && (
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs text-muted-foreground">Filtry:</span>
                            {q && (
                                <Badge variant="secondary" className="gap-1 py-1 pr-1 font-normal">
                                    <span className="text-muted-foreground">Szukaj:</span> {q}
                                    <button
                                        type="button"
                                        className="rounded-full p-0.5 hover:bg-muted-foreground/20"
                                        onClick={() => {
                                            setSearchText('');
                                            setQ('');
                                            setPage(1);
                                        }}
                                        aria-label="Usuń filtr wyszukiwania"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                </Badge>
                            )}
                            {statusFilter !== 'all' && (
                                <Badge variant="secondary" className="gap-1 py-1 pr-1 font-normal">
                                    <span className="text-muted-foreground">Status:</span> {STATUS_LABELS[statusFilter]}
                                    <button
                                        type="button"
                                        className="rounded-full p-0.5 hover:bg-muted-foreground/20"
                                        onClick={() => {
                                            setStatusFilter('all');
                                            setPage(1);
                                        }}
                                        aria-label="Usuń filtr statusu"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                </Badge>
                            )}
                            {dateFrom && (
                                <Badge variant="secondary" className="gap-1 py-1 pr-1 font-normal">
                                    <span className="text-muted-foreground">Od:</span> {dateFrom}
                                    <button
                                        type="button"
                                        className="rounded-full p-0.5 hover:bg-muted-foreground/20"
                                        onClick={() => {
                                            setDateFrom('');
                                            setPage(1);
                                        }}
                                        aria-label="Usuń datę od"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                </Badge>
                            )}
                            {dateTo && (
                                <Badge variant="secondary" className="gap-1 py-1 pr-1 font-normal">
                                    <span className="text-muted-foreground">Do:</span> {dateTo}
                                    <button
                                        type="button"
                                        className="rounded-full p-0.5 hover:bg-muted-foreground/20"
                                        onClick={() => {
                                            setDateTo('');
                                            setPage(1);
                                        }}
                                        aria-label="Usuń datę do"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                </Badge>
                            )}
                            {athleteFilter && (
                                <Badge variant="secondary" className="gap-1 py-1 pr-1 font-normal">
                                    <span className="text-muted-foreground">Sportowiec:</span> {athleteFilter}
                                    <button
                                        type="button"
                                        className="rounded-full p-0.5 hover:bg-muted-foreground/20"
                                        onClick={clearAthleteFilter}
                                        aria-label="Usuń filtr sportowca"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                </Badge>
                            )}
                            <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                                <X className="mr-1 h-3.5 w-3.5" />
                                Wyczyść filtry
                            </Button>
                        </div>
                    )}

                    <div className="flex min-h-8 items-center justify-between gap-2 text-sm text-muted-foreground">
                        <span className="flex items-center gap-2">
                            {isLoading
                                ? 'Wczytywanie…'
                                : `${total.toLocaleString('pl-PL')} ${formatLogsAccusative(total)}`}
                            {isValidating && !isLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                        </span>
                    </div>

                    {selectedIds.size > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/40 px-3 py-2">
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                                <span className="font-medium">Zaznaczono: {selectedIds.size}</span>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setSelectedIds(new Set())}
                                    disabled={isBulkBusy}
                                >
                                    Odznacz
                                </Button>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button type="button" variant="outline" size="sm" disabled={isBulkBusy}>
                                            {bulkAction === 'status' && (
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                            )}
                                            Zmień status
                                            <ChevronDown className="ml-2 h-4 w-4" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuItem onClick={() => void handleBulkStatusChange('completed')}>
                                            Ukończony
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => void handleBulkStatusChange('in-progress')}>
                                            W trakcie
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => void handleBulkStatusChange('cancelled')}>
                                            Anulowany
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                                <Button
                                    type="button"
                                    variant="destructive"
                                    size="sm"
                                    disabled={isBulkBusy}
                                    onClick={() => setBulkDeleteOpen(true)}
                                >
                                    {bulkAction === 'delete' ? (
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    ) : (
                                        <Trash2 className="mr-2 h-4 w-4" />
                                    )}
                                    Usuń zaznaczone ({selectedIds.size})
                                </Button>
                            </div>
                        </div>
                    )}

                    {error ? (
                        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
                            <p className="font-medium text-destructive">
                                Nie udało się pobrać logów treningowych.
                            </p>
                            <p className="text-muted-foreground">{error.message}</p>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="mt-2"
                                onClick={() => void mutate()}
                            >
                                Spróbuj ponownie
                            </Button>
                        </div>
                    ) : (
                        <div className="overflow-x-auto rounded-md border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-[44px]">
                                            <Checkbox
                                                checked={allPageSelected}
                                                onCheckedChange={(checked) => toggleSelectPage(Boolean(checked))}
                                                disabled={isLoading || logs.length === 0 || isBulkBusy}
                                                aria-label="Zaznacz wszystkie na stronie"
                                            />
                                        </TableHead>
                                        <TableHead>{renderSortHeader('athleteName', 'Sportowiec')}</TableHead>
                                        <TableHead>{renderSortHeader('workoutName', 'Trening')}</TableHead>
                                        <TableHead>{renderSortHeader('startTime', 'Data')}</TableHead>
                                        <TableHead>{renderSortHeader('duration', 'Czas trwania')}</TableHead>
                                        <TableHead>{renderSortHeader('status', 'Status')}</TableHead>
                                        <TableHead className="text-right">Akcje</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {isLoading ? (
                                        Array.from({ length: 6 }).map((_, i) => (
                                            <TableRow key={i}>
                                                <TableCell><Skeleton className="h-4 w-4" /></TableCell>
                                                <TableCell><Skeleton className="h-10 w-44" /></TableCell>
                                                <TableCell><Skeleton className="h-5 w-36" /></TableCell>
                                                <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                                                <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                                                <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                                                <TableCell><Skeleton className="ml-auto h-8 w-20" /></TableCell>
                                            </TableRow>
                                        ))
                                    ) : logs.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                                                <div className="space-y-2">
                                                    <p>
                                                        {hasActiveFilters
                                                            ? 'Brak logów treningowych pasujących do wybranych filtrów.'
                                                            : 'Brak logów treningowych.'}
                                                    </p>
                                                    {hasActiveFilters && (
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={resetFilters}
                                                        >
                                                            Wyczyść filtry
                                                        </Button>
                                                    )}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        logs.map((log) => {
                                            const parsedStart = new Date(log.startTime);
                                            const hasValidDate = !Number.isNaN(parsedStart.getTime());
                                            const isSelected = selectedIds.has(log._id);
                                            return (
                                                <TableRow
                                                    key={log._id}
                                                    className={cn('cursor-pointer', isSelected && 'bg-muted/50')}
                                                    onClick={() => setRecordParam(log._id)}
                                                >
                                                    <TableCell onClick={(event) => event.stopPropagation()}>
                                                        <Checkbox
                                                            checked={isSelected}
                                                            onCheckedChange={(checked) =>
                                                                toggleSelectLog(log._id, Boolean(checked))
                                                            }
                                                            disabled={isBulkBusy}
                                                            aria-label={`Zaznacz wpis: ${log.workoutName}`}
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex items-center gap-3">
                                                            <Avatar className="h-8 w-8">
                                                                {log.athlete?.avatarUrl && (
                                                                    <AvatarImage src={log.athlete.avatarUrl} />
                                                                )}
                                                                <AvatarFallback>
                                                                    {log.athlete?.name ? getInitials(log.athlete.name) : 'U'}
                                                                </AvatarFallback>
                                                            </Avatar>
                                                            <div className="flex min-w-0 flex-col">
                                                                <span className="truncate text-sm font-medium">
                                                                    {log.athlete?.name || 'Nieznany'}
                                                                </span>
                                                                <span className="truncate text-xs text-muted-foreground">
                                                                    {log.athlete?.email || log.athleteId}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex items-start gap-2">
                                                            <Dumbbell className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                                                            <div className="min-w-0">
                                                                <div className="truncate font-medium">
                                                                    {log.workoutName}
                                                                </div>
                                                                {log.gymName && (
                                                                    <div className="truncate text-xs text-muted-foreground">
                                                                        {log.gymName}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        {hasValidDate ? (
                                                            <div className="flex flex-col text-sm whitespace-nowrap">
                                                                <span className="flex items-center gap-1">
                                                                    <Calendar className="h-3 w-3 text-muted-foreground" />
                                                                    {format(parsedStart, 'dd MMM yyyy', { locale: pl })}
                                                                </span>
                                                                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                                                    <Clock className="h-3 w-3" />
                                                                    {format(parsedStart, 'HH:mm')}
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-muted-foreground">-</span>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="whitespace-nowrap tabular-nums">
                                                        {formatDuration(log.duration)}
                                                    </TableCell>
                                                    <TableCell>{getStatusBadge(log.status)}</TableCell>
                                                    <TableCell
                                                        className="space-x-2 whitespace-nowrap text-right"
                                                        onClick={(event) => event.stopPropagation()}
                                                    >
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="icon"
                                                            title="Edytuj"
                                                            aria-label={`Edytuj: ${log.workoutName}`}
                                                            disabled={isBulkBusy}
                                                            onClick={() => setRecordParam(log._id)}
                                                        >
                                                            <Pencil className="h-4 w-4" />
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            variant="destructive"
                                                            size="icon"
                                                            title="Usuń"
                                                            aria-label={`Usuń: ${log.workoutName}`}
                                                            disabled={isBulkBusy}
                                                            onClick={() => setLogToDelete(log)}
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    )}

                    {totalPages > 1 && (
                        <div className="flex items-center justify-end gap-2 text-sm">
                            <span className="text-muted-foreground">
                                Strona {page} z {totalPages}
                            </span>
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                disabled={page <= 1}
                                onClick={() => setPage((p) => p - 1)}
                                aria-label="Poprzednia strona"
                            >
                                <ChevronLeft className="h-4 w-4" />
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                disabled={page >= totalPages}
                                onClick={() => setPage((p) => p + 1)}
                                aria-label="Następna strona"
                            >
                                <ChevronRight className="h-4 w-4" />
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>

            <RecordSheet
                resourceKey="workoutLogs"
                recordId={openRecordId}
                open={Boolean(openRecordId)}
                onOpenChange={(open) => {
                    if (!open) setRecordParam(null);
                }}
                onSaved={() => void mutate()}
                onDeleted={() => {
                    if (logs.length === 1 && page > 1) {
                        setPage((p) => p - 1);
                    } else {
                        void mutate();
                    }
                }}
            />

            <AlertDialog
                open={Boolean(logToDelete)}
                onOpenChange={(open) => {
                    if (!open && !isDeletingSingle) setLogToDelete(null);
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Czy na pewno chcesz usunąć ten log treningowy?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Wpis <span className="font-semibold">„{logToDelete?.workoutName}”</span>
                            {logToDelete?.athlete?.name ? ` (${logToDelete.athlete.name})` : ''} zostanie trwale
                            usunięty. Tej operacji nie można cofnąć.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isDeletingSingle}>Anuluj</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={isDeletingSingle}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={(event) => {
                                event.preventDefault();
                                void handleDeleteSingle();
                            }}
                        >
                            {isDeletingSingle && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Usuń
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog
                open={isBulkDeleteOpen}
                onOpenChange={(open) => {
                    if (!isBulkBusy) setBulkDeleteOpen(open);
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Czy na pewno chcesz usunąć zaznaczone logi ({selectedIds.size})?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            Tej operacji nie można cofnąć. Spowoduje to trwałe usunięcie {selectedIds.size}{' '}
                            {formatLogsGenitive(selectedIds.size)} z dziennika treningów.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isBulkBusy}>Anuluj</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={isBulkBusy}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={(event) => {
                                event.preventDefault();
                                void handleBulkDelete();
                            }}
                        >
                            {bulkAction === 'delete' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Usuń
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

export default function AdminWorkoutLogsPage() {
    return (
        <Suspense fallback={null}>
            <AdminWorkoutLogsContent />
        </Suspense>
    );
}
