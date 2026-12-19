import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { addMinutes, format } from 'date-fns';
import { ArrowRight, CheckCircle, MapPin, Play, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { tint } from '@/components/profile/profile-ui';
import {
    LoggedExerciseList,
    PlannedExerciseList,
    exercisesLabel,
    getLoggedWorkoutStats,
} from './WorkoutExerciseList';
import { resolveMediaUrl } from '@/lib/api-client';
import { formatRideClock, formatSpeed } from '@/components/cycling/cycling-format';
import { KIND_COLOR, KIND_LABEL, formatRunPace, type AgendaEvent } from './agenda';
import { formatDuration as formatClockSec, intervalFormula } from '@/lib/intervals/timeline';
import { intervalRepeatPath } from '@/lib/intervals/session-log';
import { formatDate, formatDecimal, localeTag, plural, t } from '@/i18n';

function Stat({ value, label, color }: { value: string; label: string; color: string }) {
    return (
        <div className="rounded-2xl px-2 py-3 text-center" style={{ backgroundColor: tint(color, 10) }}>
            <p className="font-display text-3xl font-bold leading-none tabular-nums">{value}</p>
            <p className="mt-1 text-xs font-semibold text-muted-foreground">{label}</p>
        </div>
    );
}

function Stats({ items, color }: { items: [string, string][]; color: string }) {
    return (
        <div className={items.length === 4 ? 'grid grid-cols-4 gap-2' : items.length === 2 ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-3 gap-2'}>
            {items.map(([value, label]) => (
                <Stat key={label} value={value} label={label} color={color} />
            ))}
        </div>
    );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section>
            <h3 className="mb-2 px-1 text-xs font-semibold text-muted-foreground">{title}</h3>
            {children}
        </section>
    );
}

interface EventSheetProps {
    event: AgendaEvent | null;
    onOpenChange: (open: boolean) => void;
    /** Opens the trainer-session dialog (confirm / cancel flow). */
    onOpenSession: (event: Extract<AgendaEvent, { kind: 'trainer' }>) => void;
}

/** Bottom sheet with the full detail of one agenda entry — one scroll, actions pinned at the bottom. */
export function EventSheet({ event, onOpenChange, onOpenSession }: EventSheetProps) {
    const color = event ? KIND_COLOR[event.kind] : 'hsl(var(--primary))';

    let title = '';
    let body: ReactNode = null;
    let actions: ReactNode = null;

    if (event?.kind === 'completed' && event.log.interval) {
        const data = event.log.interval;
        title = event.log.workoutName;
        body = (
            <>
                <Stats
                    color={color}
                    items={[
                        [`${data.workDone}/${data.workTotal}`, t('Interwały')],
                        [formatClockSec(data.workSec), t('Praca')],
                        [event.log.duration ? `${event.log.duration}` : '–', 'min'],
                    ]}
                />
                <p className="px-1 text-sm text-muted-foreground">
                    {intervalFormula(data.config)} · {data.completed ? t('Ukończono w całości') : t('Zakończono wcześniej')}
                </p>
            </>
        );
        actions = (
            <div className="grid gap-2">
                <Button asChild className="h-12 w-full text-base">
                    <Link to={`/athlete/history/${event.log.id}`} state={{ title: event.log.workoutName }}>
                        {t('Pełne podsumowanie')} <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                </Button>
                <Button asChild variant="outline" className="h-11 w-full">
                    <Link to={intervalRepeatPath(event.log)}>
                        <Play className="mr-2 h-4 w-4 fill-current" /> {t('Powtórz interwały')}
                    </Link>
                </Button>
            </div>
        );
    } else if (event?.kind === 'completed') {
        const s = getLoggedWorkoutStats(event.log.exercises);
        title = event.log.workoutName;
        const photoUrl = event.log.photoURL || (event.log as unknown as { photoUrl?: string }).photoUrl;
        body = (
            <>
                {photoUrl && (
                    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-muted">
                        <img
                            src={resolveMediaUrl(photoUrl)}
                            alt={t('Zdjęcie z treningu {name}', { name: event.log.workoutName })}
                            className="absolute inset-0 h-full w-full object-cover"
                            loading="lazy"
                        />
                    </div>
                )}
                <Stats
                    color={color}
                    items={[
                        [`${s.exerciseCount}`, exercisesLabel(s.exerciseCount)],
                        [`${s.setCount}`, t('Serii')],
                        [s.volume > 0 ? s.volume.toLocaleString(localeTag()) : '–', 'kg'],
                        [event.log.duration ? `${event.log.duration}` : '–', 'min'],
                    ]}
                />
                <Section title={t('Ćwiczenia')}>
                    <LoggedExerciseList exercises={event.log.exercises} scroll={false} />
                </Section>
            </>
        );
        actions = (
            <Button asChild className="h-12 w-full text-base">
                <Link to={`/athlete/history/${event.log.id}`} state={{ title: event.log.workoutName }}>
                    {t('Pełne podsumowanie')} <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
            </Button>
        );
    } else if (event?.kind === 'planned') {
        const workoutId = (event.plan as { workoutId?: string }).workoutId;
        title = event.plan.workoutName;
        body = (
            <Section title={t('Plan · {exercises}', { exercises: plural(event.plan.exercises?.length ?? 0, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń') })}>
                <PlannedExerciseList exercises={event.plan.exercises} scroll={false} />
            </Section>
        );
        actions = workoutId ? (
            <div className="grid gap-2">
                <Button asChild className="h-12 w-full text-base">
                    <Link to={`/athlete/log?workoutId=${workoutId}`}>
                        <Play className="mr-2 h-4 w-4 fill-current" /> {t('Rozpocznij trening')}
                    </Link>
                </Button>
                <Button asChild variant="outline" className="h-11 w-full">
                    <Link to={`/athlete/workouts/${workoutId}`}>{t('Szczegóły treningu')}</Link>
                </Button>
            </div>
        ) : null;
    } else if (event?.kind === 'trainer') {
        const { session } = event;
        title = session.title;
        body = (
            <>
                <dl className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card text-sm">
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                        <dt className="text-muted-foreground">{t('Godzina')}</dt>
                        <dd className="font-semibold tabular-nums">
                            {format(event.date, 'HH:mm')} – {format(addMinutes(event.date, session.duration), 'HH:mm')}
                        </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                        <dt className="text-muted-foreground">{t('Trener')}</dt>
                        <dd className="flex items-center gap-1.5 font-semibold">
                            <User className="h-4 w-4 text-primary" /> {session.trainerName}
                        </dd>
                    </div>
                    {session.location && (
                        <div className="flex items-center justify-between gap-3 px-4 py-3">
                            <dt className="text-muted-foreground">{t('Miejsce')}</dt>
                            <dd className="flex items-center gap-1.5 text-right font-semibold">
                                <MapPin className="h-4 w-4 shrink-0 text-primary" /> {session.location}
                            </dd>
                        </div>
                    )}
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                        <dt className="text-muted-foreground">{t('Status')}</dt>
                        <dd className="font-semibold">{session.status === 'confirmed' ? t('Potwierdzona') : t('Czeka na potwierdzenie')}</dd>
                    </div>
                </dl>
                {session.description && (
                    <Section title={t('Opis')}>
                        <p className="rounded-2xl bg-secondary/50 p-4 text-sm leading-relaxed text-muted-foreground">{session.description}</p>
                    </Section>
                )}
            </>
        );
        actions = (
            <div className="grid gap-2">
                {session.status === 'scheduled' && (
                    <Button className="h-12 w-full text-base" onClick={() => onOpenSession(event)}>
                        <CheckCircle className="mr-2 h-4 w-4" /> {t('Potwierdź udział')}
                    </Button>
                )}
                <Button variant="outline" className="h-11 w-full" onClick={() => onOpenSession(event)}>
                    {t('Zarządzaj sesją')}
                </Button>
            </div>
        );
    } else if (event?.kind === 'run') {
        const { run } = event;
        title = run.title;
        body = (
            <Stats
                color={color}
                items={[
                    [formatDecimal(run.distanceKm, 2), 'km'],
                    [run.durationMin.toFixed(0), 'min'],
                    [formatRunPace(run.avgPace), t('tempo')],
                ]}
            />
        );
        actions = run.isClickable ? (
            <Button asChild className="h-12 w-full text-base">
                <Link to={run.href} state={{ title: run.title }}>
                    {t('Pełne podsumowanie')} <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
            </Button>
        ) : null;
    } else if (event?.kind === 'ride') {
        const { ride } = event;
        title = ride.title;
        const items: [string, string][] = [[formatRideClock(ride.durationMin), t('czas')]];
        if (ride.distanceKm) items.push([formatDecimal(ride.distanceKm, 1), 'km']);
        if (ride.avgSpeed) items.push([formatSpeed(ride.avgSpeed).replace(' km/h', ''), 'km/h']);
        else if (ride.avgPower) items.push([String(Math.round(ride.avgPower)), 'W']);
        else if (ride.calories) items.push([String(Math.round(ride.calories)), 'kcal']);
        body = <Stats color={color} items={items} />;
        actions = (
            <Button asChild className="h-12 w-full text-base">
                <Link to={ride.href} state={{ title: ride.title }}>
                    {t('Pełne podsumowanie')} <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
            </Button>
        );
    }

    return (
        <Sheet open={!!event} onOpenChange={onOpenChange}>
            <SheetContent
                side="bottom"
                className="mx-auto flex max-h-[90dvh] w-full max-w-lg flex-col gap-0 rounded-t-3xl p-0"
            >
                {event && (
                    <>
                        <SheetHeader className="shrink-0 space-y-1 px-5 pb-3 pt-6 text-left">
                            <span className="text-xs font-semibold" style={{ color }}>
                                {KIND_LABEL[event.kind]}
                            </span>
                            <SheetTitle className="font-headline text-2xl leading-tight">{title}</SheetTitle>
                            <SheetDescription className="first-letter:uppercase">
                                {formatDate(event.date, 'EEEE, d MMMM · HH:mm')}
                            </SheetDescription>
                        </SheetHeader>

                        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-4">{body}</div>

                        {actions && (
                            <div className="shrink-0 border-t border-border/60 bg-background/90 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
                                {actions}
                            </div>
                        )}
                    </>
                )}
            </SheetContent>
        </Sheet>
    );
}
