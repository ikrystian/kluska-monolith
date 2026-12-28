'use client';

import { useMemo, useState } from 'react';
import { Bell, BellOff, CheckCheck, Loader2, Settings2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { differenceInCalendarDays } from 'date-fns';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { SegmentedControl } from '@/components/ui/segmented';
import { EmptyState } from '@/components/ui/section';
import { LoadError } from '@/components/ui/states';
import { Button } from '@/components/ui/button';
import { useNotifications, type Notification } from '@/lib/hooks/useNotifications';
import { NotificationItem } from './NotificationItem';
import { useUser } from '@/contexts/AuthContext';
import { plural, t } from '@/i18n';

type Filter = 'all' | 'unread';

const GROUPS = [t('Dziś'), t('Wczoraj'), t('Ostatnie 7 dni'), t('Wcześniej')] as const;

function groupByDay(notifications: Notification[]) {
    const now = new Date();
    const buckets = GROUPS.map((label) => ({ label, items: [] as Notification[] }));
    for (const notification of notifications) {
        const days = differenceInCalendarDays(now, new Date(notification.createdAt));
        buckets[days <= 0 ? 0 : days === 1 ? 1 : days < 7 ? 2 : 3].items.push(notification);
    }
    return buckets.filter((bucket) => bucket.items.length > 0);
}


export function NotificationBell() {
    const { user } = useUser();
    const {
        notifications,
        unreadCount,
        isLoading,
        isLoadingMore,
        hasError,
        hasMore,
        markAsRead,
        markAllAsRead,
        loadMore,
        refetch,
    } = useNotifications();
    const [open, setOpen] = useState(false);
    const [filter, setFilter] = useState<Filter>('all');

    const visible = useMemo(
        () => (filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications),
        [notifications, filter],
    );
    const groups = useMemo(() => groupByDay(visible), [visible]);

    // Don't show if not logged in
    if (!user) return null;

    const handleOpenChange = (next: boolean) => {
        setOpen(next);
        if (next) refetch();
        else setFilter('all');
    };

    const badge = unreadCount > 99 ? '99+' : unreadCount;
    // 1 nowe · 2–4 nowe · 5+ nowych (12–14 też „nowych”).
    const unreadText = plural(unreadCount, 'nowe', 'nowe', 'nowych');

    return (
        <>
            <button
                type="button"
                onClick={() => handleOpenChange(true)}
                aria-label={unreadCount > 0 ? t('Powiadomienia: {unread}', { unread: unreadText }) : t('Powiadomienia')}
                className="relative grid h-11 w-11 place-items-center rounded-full press active:bg-secondary"
            >
                <Bell className="h-[22px] w-[22px]" />
                {unreadCount > 0 && (
                    <span className="absolute right-2 top-2 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground ring-2 ring-background">
                        {badge}
                    </span>
                )}
            </button>

            <Sheet open={open} onOpenChange={handleOpenChange}>
                <SheetContent side="bottom" className="flex h-[82dvh] flex-col gap-0 overflow-hidden px-0 pb-0">
                    <SheetHeader className="px-5">
                        <SheetTitle>{t('Powiadomienia')}</SheetTitle>
                        <SheetDescription>
                            {unreadCount > 0 ? unreadText : t('Wszystko przeczytane')}
                        </SheetDescription>
                    </SheetHeader>

                    <div className="mt-4 flex items-center justify-between gap-3 border-b border-border px-5 pb-3">
                        <SegmentedControl
                            size="sm"
                            label={t('Filtr powiadomień')}
                            options={[
                                { value: 'all', label: t('Wszystkie') },
                                { value: 'unread', label: t('Nowe'), count: unreadCount > 0 ? unreadCount : undefined },
                            ]}
                            value={filter}
                            onChange={setFilter}
                        />

                        {unreadCount > 0 && (
                            <button
                                type="button"
                                onClick={markAllAsRead}
                                className="press -mr-2 flex h-10 items-center gap-1.5 rounded-full px-2 text-[13px] font-semibold text-primary"
                            >
                                <CheckCheck className="h-4 w-4" />
                                {t('Oznacz wszystkie')}
                            </button>
                        )}
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[calc(1rem+env(safe-area-inset-bottom))]">
                        {isLoading && notifications.length === 0 ? (
                            <div aria-busy="true" aria-label={t('Ładowanie powiadomień')} className="pt-2">
                                {[0, 1, 2, 3, 4].map((row) => (
                                    <div key={row} className="flex gap-3 px-5 py-3">
                                        <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
                                        <div className="flex-1 space-y-2 pt-0.5">
                                            <Skeleton className="h-4 w-2/3" />
                                            <Skeleton className="h-3.5 w-full" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : hasError && notifications.length === 0 ? (
                            <div className="px-5 pt-4">
                                <LoadError
                                    onRetry={refetch}
                                    title={t('Nie udało się pobrać powiadomień')}
                                    description={t('Sprawdź połączenie i spróbuj jeszcze raz.')}
                                />
                            </div>
                        ) : notifications.length === 0 ? (
                            <EmptyState
                                className="mx-5 mt-4"
                                icon={BellOff}
                                title={t('Brak powiadomień')}
                                description={t('Damy znać, gdy wydarzy się coś, co warto zobaczyć.')}
                            />
                        ) : visible.length === 0 ? (
                            <EmptyState
                                className="mx-5 mt-4"
                                icon={CheckCheck}
                                title={t('Wszystko przeczytane')}
                                description={t('Nie masz żadnych nowych powiadomień.')}
                                action={
                                    <Button size="sm" variant="outline" onClick={() => setFilter('all')}>
                                        {t('Pokaż wszystkie')}
                                    </Button>
                                }
                            />
                        ) : (
                            <>
                                {groups.map((group) => (
                                    <section key={group.label} aria-label={group.label}>
                                        <h3 className="eyebrow sticky top-0 z-10 bg-popover px-5 pb-1.5 pt-4">
                                            {group.label}
                                        </h3>
                                        <ul className="stagger-rise">
                                            {group.items.map((notification) => (
                                                <li key={notification._id || notification.id}>
                                                    <NotificationItem
                                                        notification={notification}
                                                        onRead={markAsRead}
                                                        onClick={notification.link ? () => setOpen(false) : undefined}
                                                    />
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                ))}

                                {hasMore && (
                                    <div className="px-5 pt-3">
                                        <button
                                            type="button"
                                            onClick={loadMore}
                                            disabled={isLoadingMore}
                                            className="press flex h-11 w-full items-center justify-center gap-2 rounded-full bg-secondary text-sm font-semibold disabled:opacity-60"
                                        >
                                            {isLoadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                                            {t('Pokaż starsze')}
                                        </button>
                                    </div>
                                )}
                            </>
                        )}

                        {!isLoading && (
                            <Link
                                to="/athlete/settings"
                                onClick={() => setOpen(false)}
                                className="mx-auto mt-4 flex h-10 w-fit items-center gap-1.5 px-3 text-[13px] font-medium text-muted-foreground"
                            >
                                <Settings2 className="h-4 w-4" />
                                {t('Ustawienia powiadomień')}
                            </Link>
                        )}
                    </div>
                </SheetContent>
            </Sheet>
        </>
    );
}
