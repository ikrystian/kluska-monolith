import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarDays, ChevronRight, Dumbbell, Inbox, Layers, Users, type LucideIcon } from 'lucide-react';
import type { TrainerRequest } from '@/lib/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { resolveMediaUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { formatDate, t, tv } from '@/i18n';
import type { AthleteRow, AthleteTone, PanelSession, PanelStats } from './panel-data';

const TONE_DOT: Record<AthleteTone, string> = {
  ok: 'bg-volt',
  warn: 'bg-food',
  idle: 'bg-muted-foreground/50',
};

const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase();

function SectionHeader({ id, title, count }: { id: string; title: string; count?: number }) {
  return (
    <div className="rule mb-3 flex items-end justify-between gap-2 pt-3">
      <h2 id={id} className="font-display text-[1.375rem] font-extrabold uppercase leading-none">
        {title}
      </h2>
      {count !== undefined && (
        <span className="num text-[1.125rem] text-muted-foreground">{String(count).padStart(2, '0')}</span>
      )}
    </div>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="font-deck max-w-[22rem] text-[1.0625rem] leading-snug text-muted-foreground">
      {children}
    </p>
  );
}

interface StatTile {
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
  color: string;
}

function buildStatTiles(stats: PanelStats): StatTile[] {
  return [
    { label: t('Podopieczni'), value: stats.athletes, hint: t('przypisanych'), icon: Users, color: 'hsl(var(--primary))' },
    { label: t('Zapytania'), value: stats.pendingRequests, hint: t('czekają na decyzję'), icon: Inbox, color: 'hsl(var(--social))' },
    { label: t('Sesje'), value: stats.sessionsThisWeek, hint: t('w tym tygodniu'), icon: CalendarDays, color: 'hsl(var(--primary))' },
    { label: t('Treningi'), value: stats.workoutsLastWeek, hint: t('w ostatnich 7 dniach'), icon: Dumbbell, color: 'hsl(var(--volt))' },
    { label: t('Bez aktywności'), value: stats.inactive, hint: t('bez treningu 7+ dni'), icon: AlertTriangle, color: 'hsl(var(--food))' },
    { label: t('Plany'), value: stats.activePlans, hint: t('przypisane sportowcom'), icon: Layers, color: 'hsl(var(--social))' },
  ];
}

export function PanelStatsGrid({ stats }: { stats: PanelStats }) {
  return (
    <section aria-label={t('Statystyki')} className="grid grid-cols-2 border-t border-border md:grid-cols-3 [&>div:nth-child(odd)]:border-r [&>div:nth-child(odd)]:pr-3 [&>div:nth-child(even)]:pl-4">
      {buildStatTiles(stats).map(tile => (
        <div key={tile.label} className="border-b border-border py-3.5">
          <span
            className="eyebrow flex items-center gap-1.5"
          >
            <span style={{ color: tile.color }}><tile.icon className="h-3.5 w-3.5" /></span>
            <span className="truncate">{tile.label}</span>
          </span>
          <p className="num mt-1.5 text-[2.75rem]">{tile.value}</p>
          <p className="text-xs text-muted-foreground">{tile.hint}</p>
        </div>
      ))}
    </section>
  );
}

export function InquiriesSection({
  requests,
  busyId,
  onAccept,
  onReject,
}: {
  requests: TrainerRequest[];
  busyId: string | null;
  onAccept: (request: TrainerRequest) => void;
  onReject: (request: TrainerRequest) => void;
}) {
  return (
    <section aria-labelledby="panel-inquiries">
      <SectionHeader id="panel-inquiries" title={t('Zapytania o współpracę')} count={requests.length} />
      {requests.length === 0 ? (
        <EmptyNote>{t('Brak nowych zapytań. Pełna wizytówka zachęca sportowców do kontaktu.')}</EmptyNote>
      ) : (
        <ul className="stagger-rise space-y-4">
          {requests.map(request => (
            <li key={request.id} className="border-b border-border pb-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold">{request.athleteName}</p>
                  {request.goal && <p className="text-xs font-semibold text-primary">{tv(request.goal)}</p>}
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatDate(new Date(request.createdAt), 'd MMM')}
                </span>
              </div>
              {request.message && <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{request.message}</p>}
              <div className="mt-3 flex gap-2">
                <Button size="sm" className="flex-1" disabled={busyId === request.id} onClick={() => onAccept(request)}>
                  {t('Przyjmij')}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  className="flex-1"
                  disabled={busyId === request.id}
                  onClick={() => onReject(request)}
                >
                  {t('Odrzuć')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function SchedulePreview({ sessions }: { sessions: PanelSession[] }) {
  return (
    <section aria-labelledby="panel-schedule">
      <SectionHeader id="panel-schedule" title={t('Harmonogram · najbliższe 7 dni')} count={sessions.length} />
      {sessions.length === 0 ? (
        <EmptyNote>{t('Brak zaplanowanych sesji w najbliższym tygodniu.')}</EmptyNote>
      ) : (
        <ul className="stagger-rise divide-y divide-border border-y border-border">
          {sessions.map(session => {
            const at = new Date(session.date);
            return (
              <li key={session.id} className="flex items-center gap-4 py-3">
                <div className="w-12 shrink-0 text-center">
                  <p className="font-label text-[10px] font-semibold text-muted-foreground">{formatDate(at, 'EEE')}</p>
                  <p className="num text-[1.75rem]">{formatDate(at, 'd')}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">{session.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatDate(at, 'HH:mm')} · {session.athleteName}
                    {session.location && ` · ${session.location}`}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">{session.duration} min</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function AthletesSection({ rows }: { rows: AthleteRow[] }) {
  return (
    <section aria-labelledby="panel-athletes">
      <SectionHeader id="panel-athletes" title={t('Przegląd podopiecznych')} count={rows.length} />
      {rows.length === 0 ? (
        <EmptyNote>{t('Nie masz jeszcze podopiecznych. Gdy przyjmiesz zapytanie, sportowiec pojawi się tutaj.')}</EmptyNote>
      ) : (
        <ul className="stagger-rise divide-y divide-border border-y border-border">
          {rows.map(row => (
            <li key={row.id}>
              <Link to={`/athlete/trainer-panel/${row.id}`} state={{ title: row.name }} className="row-tap flex items-center gap-3.5 py-3">
                <Avatar className="h-10 w-10 shrink-0">
                  {row.avatarUrl && <AvatarImage src={resolveMediaUrl(row.avatarUrl)} alt="" className="object-cover" />}
                  <AvatarFallback className="bg-secondary text-sm font-semibold">{initials(row.name)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">{row.name}</p>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span aria-hidden className={cn('h-1.5 w-1.5 shrink-0 rounded-full', TONE_DOT[row.tone])} />
                    <span className="truncate">{row.status}</span>
                  </p>
                  {row.nextSession && (
                    <p className="truncate text-xs text-muted-foreground">
                      {t('Następna sesja: {date}', { date: formatDate(new Date(row.nextSession.date), 'EEE d MMM, HH:mm') })}
                    </p>
                  )}
                </div>
                <span className="shrink-0 text-right text-xs text-muted-foreground">
                  {row.lastWorkoutAt ? formatDate(row.lastWorkoutAt, 'd MMM') : '–'}
                  <span className="block text-[11px]">{t('ostatni trening')}</span>
                </span>
                <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
