import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, MessageSquare } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CardHeading } from '@/components/ui/section';
import { TrainerAvatar } from '@/components/trainers/TrainerAvatar';
import { haptic } from '@/lib/haptics';
import type { UserProfile } from '@/lib/types';
import { t } from '@/i18n';

/** The athlete's own trainer, or the one the app recommends: the same card in the trainers list and in an empty inbox. */
export function FeaturedTrainerCard({ trainer, label, onMessage, busy, children }: {
  trainer: UserProfile;
  label: string;
  /** Without it the button opens the chat with the trainer. */
  onMessage?: () => void;
  busy?: boolean;
  /** Between the trainer and the buttons. */
  children?: ReactNode;
}) {
  const write = (
    <>
      <MessageSquare /> {t('Napisz')}
    </>
  );
  return (
    <div className="rounded-2xl bg-card p-4">
      <div className="flex items-center gap-3.5">
        <TrainerAvatar trainer={trainer} className="h-16 w-16 text-xl" />
        <div className="min-w-0 flex-1">
          <Badge>{label}</Badge>
          <CardHeading title={trainer.name} className="mt-1.5 break-words" />
          {trainer.trainerCard?.headline && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{trainer.trainerCard.headline}</p>}
          {trainer.location && (
            <p className="mt-0.5 flex items-center gap-1 text-[13px] text-muted-foreground">
              <MapPin aria-hidden className="h-3.5 w-3.5 shrink-0" /> {trainer.location}
            </p>
          )}
        </div>
      </div>
      {children}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <Button asChild variant="outline">
          <Link to={`/athlete/trainers/${trainer.id}`} onClick={() => haptic('tap')}>{t('Profil')}</Link>
        </Button>
        {onMessage ? (
          <Button onClick={onMessage} loading={busy}>{write}</Button>
        ) : (
          <Button asChild>
            <Link to={`/athlete/chat?userId=${trainer.id}`} onClick={() => haptic('tap')}>{write}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
