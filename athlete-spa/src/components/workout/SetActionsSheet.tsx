import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Dumbbell,
  Flame,
  Gauge,
  Minus,
  NotebookPen,
  Plus,
  Timer,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { SetType } from '@/lib/types';
import { getAllSetTypes, getSetTypeConfig } from '@/lib/set-type-config';
import { SET_NOTE_MAX_LENGTH, REST_PRESETS, formatRest } from '@/lib/set-actions';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

/**
 * Menu serii otwierane dotknięciem numeru serii (wzorowane na openGym):
 * do odmowy, drop set, kopia, notatka, a pod „Więcej" rozgrzewka, typ serii
 * i przerwa po serii; na końcu usunięcie. Każda akcja pojawia się tylko wtedy,
 * gdy ekran poda jej obsługę, więc ten sam arkusz działa w aktywnym treningu,
 * w karuzeli serii i w edytorze szablonu.
 */
export interface SetActionsSheetProps {
  /** Element otwierający menu (zwykle numer serii). */
  renderTrigger: ReactNode;
  /** Numer serii liczony od 1 — tytuł arkusza. */
  setNumber: number;
  /** Krótki opis serii pod tytułem, np. „80 kg × 8". */
  subtitle?: string;
  type: SetType;
  onTypeChange?: (type: SetType) => void;
  /** Dodaje drop set zaraz po tej serii (tylko ćwiczenia z ciężarem). */
  onAddDropSet?: () => void;
  onCopy?: () => void;
  note?: string;
  onNoteChange?: (note: string) => void;
  restSeconds?: number;
  onRestChange?: (seconds: number) => void;
  onDelete?: () => void;
  /** `false` wyłącza usuwanie (np. ostatnia seria ćwiczenia). */
  canDelete?: boolean;
  disabled?: boolean;
}

type View = 'main' | 'type' | 'note' | 'rest';

function ActionRow({
  icon: Icon,
  label,
  sub,
  on,
  nested,
  danger,
  disabled,
  iconClassName,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  sub?: string;
  /** Przełącznik: zaznaczony ptaszkiem po prawej. */
  on?: boolean;
  /** Prowadzi do kolejnego widoku: strzałka po prawej. */
  nested?: boolean;
  danger?: boolean;
  disabled?: boolean;
  iconClassName?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      role={on !== undefined ? 'menuitemcheckbox' : 'menuitem'}
      aria-checked={on !== undefined ? on : undefined}
      className={cn(
        'flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors active:bg-secondary/70 disabled:pointer-events-none disabled:opacity-40',
        danger && 'text-destructive'
      )}
    >
      <span
        className={cn(
          'grid h-9 w-9 shrink-0 place-items-center rounded-full',
          danger ? 'bg-destructive/15' : on ? 'bg-primary/15 text-primary' : 'bg-secondary',
          iconClassName
        )}
      >
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-tight">{label}</span>
        {sub && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{sub}</span>}
      </span>
      {on && <Check className="h-5 w-5 shrink-0 text-primary" strokeWidth={3} />}
      {nested && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
    </button>
  );
}

function Section({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card ring-1 ring-border/60">{children}</div>;
}

export function SetActionsSheet({
  renderTrigger,
  setNumber,
  subtitle,
  type,
  onTypeChange,
  onAddDropSet,
  onCopy,
  note,
  onNoteChange,
  restSeconds,
  onRestChange,
  onDelete,
  canDelete = true,
  disabled,
}: SetActionsSheetProps) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>('main');
  const [showMore, setShowMore] = useState(false);
  const [noteDraft, setNoteDraft] = useState(note ?? '');

  // Każde otwarcie zaczyna od listy akcji.
  useEffect(() => {
    if (open) {
      setView('main');
      setShowMore(false);
      setNoteDraft(note ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const isWarmUp = type === SetType.WarmUpSet;
  const isFailure = type === SetType.FailureSet;
  const typeConfig = getSetTypeConfig(type);
  const trimmedNote = note?.trim() ?? '';
  const title = isWarmUp ? t('Rozgrzewka {number}', { number: setNumber }) : t('Seria {number}', { number: setNumber });

  const run = (action: () => void) => {
    haptic('tap');
    action();
    setOpen(false);
  };

  const setType = (next: SetType) => run(() => onTypeChange?.(next));

  const saveNote = (value: string) => run(() => onNoteChange?.(value.trim().slice(0, SET_NOTE_MAX_LENGTH)));

  const changeRest = (seconds: number) => {
    haptic('tap');
    onRestChange?.(Math.min(900, Math.max(0, seconds)));
  };

  const hasMore = Boolean(onTypeChange || onRestChange);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild disabled={disabled}>
        {renderTrigger}
      </SheetTrigger>
      {/* Zdarzenia z portalu bublują w drzewie Reacta do wiersza serii — tu je zatrzymujemy. */}
      <SheetContent
        side="bottom"
        className="bg-background px-4"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <SheetHeader className="mb-3 flex-row items-center gap-2 space-y-0 text-left">
          {view !== 'main' && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="-ml-2 h-9 w-9 shrink-0"
              aria-label={t('Wróć')}
              onClick={() => setView('main')}
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
          )}
          <div className="min-w-0">
            <SheetTitle className="font-display text-[1.75rem] font-bold uppercase leading-none">
              {view === 'type'
                ? t('Typ serii')
                : view === 'note'
                  ? t('Notatka do serii')
                  : view === 'rest'
                    ? t('Przerwa po tej serii')
                    : title}
            </SheetTitle>
            <SheetDescription className={cn('mt-1', !subtitle && view === 'main' && 'sr-only')}>
              {view === 'main' ? subtitle || title : title}
            </SheetDescription>
          </div>
        </SheetHeader>

        {view === 'main' && (
          <div className="space-y-3" role="menu">
            <Section>
              {onTypeChange && !isWarmUp && (
                <ActionRow
                  icon={Gauge}
                  label={t('Do odmowy')}
                  sub={t('Nic już nie zostało w baku')}
                  on={isFailure}
                  onClick={() => setType(isFailure ? SetType.WorkingSet : SetType.FailureSet)}
                />
              )}
              {onAddDropSet && !isWarmUp && (
                <ActionRow icon={ArrowDown} label={t('Drop set')} sub={t('+ seria z mniejszym ciężarem, bez przerwy')} onClick={() => run(onAddDropSet)} />
              )}
              {onCopy && <ActionRow icon={Copy} label={t('Kopiuj tę serię')} onClick={() => run(onCopy)} />}
              {onNoteChange && (
                <ActionRow
                  icon={NotebookPen}
                  label={trimmedNote ? t('Edytuj notatkę') : t('Notatka')}
                  sub={trimmedNote || t('Słowo o tej serii')}
                  nested
                  onClick={() => setView('note')}
                />
              )}
            </Section>

            {hasMore && (
              <>
                <button
                  type="button"
                  onClick={() => setShowMore((v) => !v)}
                  aria-expanded={showMore}
                  className="press flex w-full items-center justify-center gap-1 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  {showMore ? t('Mniej') : t('Więcej')}
                  <ChevronDown className={cn('h-4 w-4 transition-transform', showMore && 'rotate-180')} />
                </button>
                {showMore && (
                  <Section>
                    {onTypeChange &&
                      (isWarmUp ? (
                        <ActionRow icon={Dumbbell} label={t('Licz jako serię roboczą')} onClick={() => setType(SetType.WorkingSet)} />
                      ) : (
                        <ActionRow icon={Flame} label={t('Zrób z niej rozgrzewkę')} onClick={() => setType(SetType.WarmUpSet)} />
                      ))}
                    {onTypeChange && (
                      <ActionRow
                        icon={typeConfig.icon}
                        iconClassName={cn(typeConfig.bgColorClass, typeConfig.colorClass)}
                        label={t('Typ serii')}
                        sub={typeConfig.name}
                        nested
                        onClick={() => setView('type')}
                      />
                    )}
                    {onRestChange && (
                      <ActionRow
                        icon={Timer}
                        label={t('Przerwa po tej serii')}
                        sub={restSeconds ? formatRest(restSeconds) : t('Bez timera')}
                        nested
                        onClick={() => setView('rest')}
                      />
                    )}
                  </Section>
                )}
              </>
            )}

            {onDelete && (
              <Section>
                <ActionRow
                  icon={Trash2}
                  label={t('Usuń tę serię')}
                  sub={canDelete ? undefined : t('Ćwiczenie musi mieć przynajmniej jedną serię.')}
                  danger
                  disabled={!canDelete}
                  onClick={() => run(onDelete)}
                />
              </Section>
            )}
          </div>
        )}

        {view === 'type' && (
          <div className="space-y-2" role="menu">
            {getAllSetTypes().map((config) => {
              const Icon = config.icon;
              const selected = config.type === type;
              return (
                <button
                  key={config.type}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => setType(config.type)}
                  className={cn(
                    'press-card flex w-full items-start gap-3 rounded-2xl bg-card p-3 text-left ring-1 ring-border/60 transition-colors active:bg-secondary/70',
                    selected && 'ring-2 ring-primary'
                  )}
                >
                  <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-full', config.bgColorClass)}>
                    <Icon className={cn('h-[18px] w-[18px]', config.colorClass)} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-[15px] font-semibold', config.colorClass)}>{config.name}</span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{config.description}</span>
                  </span>
                  {selected && <Check className="mt-2 h-5 w-5 shrink-0 text-primary" strokeWidth={3} />}
                </button>
              );
            })}
          </div>
        )}

        {view === 'note' && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              saveNote(noteDraft);
            }}
          >
            <Textarea
              autoFocus
              value={noteDraft}
              maxLength={SET_NOTE_MAX_LENGTH}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder={t('Np. pas, łokcie bliżej, ostatnie powtórzenie z asekuracją')}
              aria-label={t('Notatka do serii')}
              rows={3}
              className="text-base"
            />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{t('Notatka zapisze się razem z treningiem.')}</span>
              <span className="tabular-nums">
                {noteDraft.length}/{SET_NOTE_MAX_LENGTH}
              </span>
            </div>
            <div className="flex gap-2">
              {trimmedNote && (
                <Button type="button" variant="outline" className="flex-1" onClick={() => saveNote('')}>
                  {t('Usuń notatkę')}
                </Button>
              )}
              <Button type="submit" className="flex-1">
                {t('Zapisz')}
              </Button>
            </div>
          </form>
        )}

        {view === 'rest' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-card p-3 ring-1 ring-border/60">
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="h-12 w-12 rounded-xl"
                aria-label={t('Skróć przerwę o 15 s')}
                disabled={!restSeconds}
                onClick={() => changeRest((restSeconds ?? 0) - 15)}
              >
                <Minus className="h-5 w-5" />
              </Button>
              <span className="font-display text-[2.5rem] font-bold leading-none tabular-nums">
                {restSeconds ? formatRest(restSeconds) : t('Bez timera')}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="h-12 w-12 rounded-xl"
                aria-label={t('Wydłuż przerwę o 15 s')}
                onClick={() => changeRest((restSeconds ?? 0) + 15)}
              >
                <Plus className="h-5 w-5" />
              </Button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[0, ...REST_PRESETS].map((seconds) => (
                <button
                  key={seconds}
                  type="button"
                  aria-pressed={(restSeconds ?? 0) === seconds}
                  onClick={() => changeRest(seconds)}
                  className={cn(
                    'press h-11 rounded-xl text-sm font-semibold tabular-nums ring-1 ring-border/60 transition-colors',
                    (restSeconds ?? 0) === seconds ? 'bg-primary text-primary-foreground ring-primary' : 'bg-card active:bg-secondary'
                  )}
                >
                  {seconds === 0 ? t('Bez') : formatRest(seconds)}
                </button>
              ))}
            </div>
            <Button type="button" className="w-full" onClick={() => setOpen(false)}>
              {t('Gotowe')}
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Ikona serii w kolumnie numeru: rozgrzewka, drop set i seria do odmowy mają własny znak. */
export function SetNumberMark({ type, number, hasNote }: { type: SetType; number: number; hasNote?: boolean }) {
  const Icon = getSetTypeConfig(type).icon;
  const plain = type === SetType.WorkingSet;
  return (
    <span className="relative inline-grid place-items-center">
      {plain ? number : <Icon className="h-3.5 w-3.5" />}
      {hasNote && <span aria-hidden className="absolute -right-1.5 -top-1 h-1.5 w-1.5 rounded-full bg-primary" />}
    </span>
  );
}
