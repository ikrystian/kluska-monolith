import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { format, isToday, isYesterday } from 'date-fns';
import { ArrowRight, Check } from '@/components/icons';
import { TrainerAvatar } from '@/components/trainers/TrainerAvatar';
import type { ChatContact, Message } from '@/lib/chat/types';
import { isPhoto } from '@/lib/chat/attachments';
import { cn } from '@/lib/utils';
import { MessageAttachments } from './MessageAttachments';
import { formatDate, t } from '@/i18n';
import { Skeleton } from '@/components/ui/skeleton';

interface MessageListProps {
  messages: Message[];
  currentUserId: string;
  /** How many of the user's latest messages the contact has not read yet. */
  unreadByContact: number;
  isLoading: boolean;
  /** The other participant — never the signed-in user. */
  contact: ChatContact;
  onSendStarter?: (text: string) => void;
}

const TRAINER_STARTERS = [
  t('👋 Cześć! Od czego zacząć współpracę?'),
  t('📋 Chciałbym skonsultować mój plan treningowy'),
  t('🎯 Jakie są wolne terminy na treningi?'),
];

function formatDateSeparator(dateInput: Date | string | number | undefined | null): string {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return '';
  if (isToday(date)) return t('Dziś');
  if (isYesterday(date)) return t('Wczoraj');
  return formatDate(date, 'd MMMM yyyy');
}

export function MessageList({
  messages,
  currentUserId,
  unreadByContact,
  isLoading,
  contact,
  onSendStarter,
}: MessageListProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastId = messages[messages.length - 1]?.id;
  const hasScrolled = useRef(false);
  /** The tapped message, the only one showing its time. */
  const [timeShownId, setTimeShownId] = useState<string | null>(null);

  const toggleTime = (event: MouseEvent<HTMLDivElement>, id: string) => {
    const target = event.target as Element;
    // Attachments have their own taps, and clicks in their previews bubble here through the portal.
    if (!event.currentTarget.contains(target) || target.closest('a, button')) return;
    // Selecting text to copy is not a tap.
    if (window.getSelection()?.isCollapsed === false) return;
    setTimeShownId(current => (current === id ? null : id));
  };

  // Jump to the bottom on open, glide on each new message (not on every poll).
  useEffect(() => {
    if (!lastId) return;
    messagesEndRef.current?.scrollIntoView({ behavior: hasScrolled.current ? 'smooth' : 'auto', block: 'end' });
    hasScrolled.current = true;
  }, [lastId]);

  // The contact's unread counter covers the user's latest messages, so the one before them is the last one read.
  const lastReadId = useMemo(() => {
    const sent = messages.filter(m => m.senderId === currentUserId && !m.pending);
    return sent[sent.length - 1 - unreadByContact]?.id;
  }, [messages, currentUserId, unreadByContact]);
  const lastReadIndex = messages.findIndex(m => m.id === lastReadId);
  const unreadIds = new Set(messages.slice(lastReadIndex + 1).map(m => m.id));

  const groups = useMemo(
    () =>
      messages.reduce<{ dateLabel: string; items: Message[] }[]>((acc, msg) => {
        const label = formatDateSeparator(msg.createdAt);
        const last = acc[acc.length - 1];
        if (last && last.dateLabel === label) last.items.push(msg);
        else acc.push({ dateLabel: label, items: [msg] });
        return acc;
      }, []),
    [messages]
  );

  const isTrainer = contact.role === 'trainer';

  return (
    <div data-tour="chat-messages" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
      {isLoading && messages.length === 0 ? (
        <div className="space-y-4" role="status" aria-label={t('Wczytywanie rozmowy…')}>
          <Skeleton className="h-14 w-3/5 rounded-2xl" />
          <Skeleton className="ml-auto h-10 w-2/5 rounded-2xl" />
          <Skeleton className="h-20 w-2/3 rounded-2xl" />
        </div>
      ) : messages.length === 0 ? (
        <div className="mx-auto my-6 max-w-sm rounded-2xl bg-card p-5 text-center">
          <div className="relative mx-auto mb-3 h-16 w-16">
            <TrainerAvatar trainer={contact} className="h-16 w-16 text-xl" />
            {isTrainer && (
              <span className="absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full bg-lime text-[11px] font-bold text-lime-foreground ring-2 ring-card">
                ✓
              </span>
            )}
          </div>
          <h3 className="text-[15px] font-bold leading-snug">{t('Rozpocznij rozmowę')}</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {isTrainer
              ? t('Napisz do {name}. Zadaj pytanie o technikę, plan treningowy, zalecenia dietetyczne lub wspólną współpracę.', {
                  name: contact.name,
                })
              : t('Napisz pierwszą wiadomość do {name}.', { name: contact.name })}
          </p>

          {onSendStarter && isTrainer && (
            <div className="mt-4 space-y-1.5 text-left">
              <p className="eyebrow">{t('Szybkie pytania')}</p>
              {TRAINER_STARTERS.map(starter => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => onSendStarter(starter)}
                  className="press-card flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-secondary px-3 py-2 text-left text-[13px]"
                >
                  {starter}
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary" />
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map(group => (
            <div key={group.dateLabel} className="space-y-0.5">
              <div className="my-3 flex items-center justify-center">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {group.dateLabel}
                </span>
              </div>

              {group.items.map((message, index) => {
                const isMe = message.senderId === currentUserId;
                // Consecutive messages of one person form a run: tight, with flattened corners between the bubbles.
                const startsRun = group.items[index - 1]?.senderId !== message.senderId;
                const endsRun = group.items[index + 1]?.senderId !== message.senderId;
                const showTime = timeShownId === message.id;
                const timeStr = message.createdAt ? format(new Date(message.createdAt), 'HH:mm') : '';
                const attachments = message.attachments ?? [];
                const photosOnly = !message.text && attachments.length > 0 && attachments.every(isPhoto);

                return (
                  <div key={message.id} className={cn(endsRun && 'pb-2')}>
                    <p className={cn('py-1.5 text-center text-[11px] font-medium leading-none text-muted-foreground', !showTime && 'sr-only')}>
                      {timeStr}
                    </p>
                    <div className={cn('flex items-end', isMe ? 'justify-end gap-1' : 'justify-start gap-2')}>
                      {/* The contact's avatar marks the last bubble of each of their runs. */}
                      {!isMe &&
                        (endsRun ? (
                          <TrainerAvatar trainer={contact} className="h-7 w-7 text-xs" />
                        ) : (
                          <span className="w-7 shrink-0" />
                        ))}

                      <div
                        onClick={event => toggleTime(event, message.id)}
                        className={cn(
                          'min-w-0 max-w-[78%] cursor-pointer break-words rounded-[18px] transition-opacity',
                          !photosOnly && 'px-3 py-2',
                          !photosOnly && (isMe ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'),
                          !startsRun && (isMe ? 'rounded-tr-[4px]' : 'rounded-tl-[4px]'),
                          !endsRun && (isMe ? 'rounded-br-[4px]' : 'rounded-bl-[4px]'),
                          message.pending && 'opacity-70'
                        )}
                      >
                        {attachments.length > 0 && (
                          <MessageAttachments attachments={attachments} isMe={isMe} pending={message.pending} />
                        )}
                        {message.text && (
                          <p className={cn('whitespace-pre-wrap text-[15px] leading-snug', attachments.length > 0 && 'mt-1.5')}>
                            {message.text}
                          </p>
                        )}
                      </div>

                      {/* Delivery status, in a gutter of its own so that it never changes the size of a bubble. */}
                      {isMe && (
                        <span className="grid h-3.5 w-3.5 shrink-0 place-items-center">
                          {message.pending ? (
                            <span role="img" aria-label={t('Wysyłanie')} className="h-3.5 w-3.5 rounded-full border-[1.5px] border-muted-foreground" />
                          ) : message.id === lastReadId ? (
                            <span role="img" aria-label={t('Przeczytane')}>
                              <TrainerAvatar trainer={contact} className="h-3.5 w-3.5 text-[6px]" />
                            </span>
                          ) : unreadIds.has(message.id) ? (
                            <span
                              role="img"
                              aria-label={t('Wysłane')}
                              className="grid h-3.5 w-3.5 place-items-center rounded-full bg-muted-foreground text-background"
                            >
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          ) : null}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
      )}
    </div>
  );
}
