import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart } from '@/components/icons';
import { RowChevron } from '@/components/ui/pill';
import { haptic } from '@/lib/haptics';
import type { PetView } from '@/models/types/pet';
import { formatNumber, t } from '@/i18n';
import { ChestArt } from './ChestArt';
import { CoinIcon } from './ItemArt';
import { PetAvatar, type PetAction } from './PetAvatar';
import { PET_IN_ROOM, PetRoom } from './PetRoom';
import type { PetLook } from './pet-shelf';

/** Tyle pikseli ruchu palca liczy się jako jedno pogłaskanie. */
const STROKE_PX = 90;

/**
 * Przyklejona scena na całą szerokość ekranu. Jej wysokość trafia do
 * `--stage-h` na rodzicu, żeby półki pod spodem wiedziały, gdzie się zatrzymać.
 */
export function StageFrame({ children, tour }: { children: ReactNode; tour?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const frame = ref.current;
    const parent = frame?.parentElement;
    if (!frame || !parent) return;
    const measure = () => parent.style.setProperty('--stage-h', `${frame.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} data-tour={tour} className="sticky top-0 z-20 -mx-4 -mt-2">
      {children}
    </div>
  );
}

/** Wspólny kadr sceny: cała szerokość, a na tablecie niewiele ponad połowa ekranu. */
export const STAGE_ROOM = 'max-h-[54dvh] w-full rounded-none';

/** Dymek przy ścianie. Z akcją jest przyciskiem, bez niej to samo zdanie. */
export function StageBubble({ children, action, onAction }: { children: string; action?: string | null; onAction?: () => void }) {
  const className = 'block rounded-lg rounded-bl-[3px] bg-white px-3 py-2 text-left text-[13px] font-medium leading-snug text-neutral-900 shadow-md';
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={children}
        className="absolute right-3 top-3 max-w-[54%]"
        style={{ transformOrigin: '0% 100%' }}
        initial={{ opacity: 0, scale: 0.8, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.12 } }}
        transition={{ type: 'spring', stiffness: 380, damping: 24 }}
      >
        {action && onAction ? (
          <button type="button" onClick={onAction} className={`press ${className}`} style={{ backgroundImage: 'var(--surface-shade)' }}>
            {children}
            <span className="mt-1 block font-bold underline underline-offset-2">{action}</span>
          </button>
        ) : (
          <p className={className} style={{ backgroundImage: 'var(--surface-shade)' }}>
            {children}
          </p>
        )}
      </motion.div>
    </AnimatePresence>
  );
}

export interface StageGain {
  id: number;
  text: string;
}

interface PetStageProps {
  pet: PetView;
  look: PetLook;
  balance: number;
  action: PetAction;
  /** Jedzenie albo zabawka w łapkach podczas akcji. */
  held?: string;
  bubble: ReactNode;
  gain: StageGain | null;
  chests: number;
  chestBusy: boolean;
  onOpenChest: () => void;
  /** Głaskanie trwa: serduszka lecą zawsze, radość liczy serwer. */
  onStroke: () => void;
  onPoke: () => void;
}

/** Pokój z pupilem: saldo, dymek, skrzynia na podłodze i on sam, do głaskania. */
export function PetStage({ pet, look, balance, action, held, bubble, gain, chests, chestBusy, onOpenChest, onStroke, onPoke }: PetStageProps) {
  const [hearts, setHearts] = useState<number[]>([]);
  const strokeDistance = useRef(0);

  const strokeOnce = () => {
    setHearts(current => [...current.slice(-5), Date.now()]);
    haptic('tap');
    onStroke();
  };

  const onPointerMove = (event: ReactPointerEvent) => {
    if (event.buttons === 0 && event.pointerType === 'mouse') return;
    strokeDistance.current += Math.abs(event.movementX) + Math.abs(event.movementY);
    if (strokeDistance.current < STROKE_PX) return;
    strokeDistance.current = 0;
    strokeOnce();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    strokeOnce();
  };

  return (
    <PetRoom
      anchor="floor"
      background={look.background}
      furniture={look.furniture}
      className={STAGE_ROOM}
      overlay={
        <>
          <Link
            to="/athlete/goals"
            aria-label={t('FitCoiny: {count}. Zobacz, jak je zdobywać', { count: formatNumber(balance) })}
            className="press absolute left-3 top-3 flex h-9 items-center gap-1.5 rounded-full bg-popover pl-1.5 pr-2 shadow-md"
          >
            <CoinIcon size={22} />
            <span className="num text-[1.125rem]">{formatNumber(balance)}</span>
            <RowChevron className="-ml-1" />
          </Link>

          {bubble}

          {chests > 0 && (
            <button
              type="button"
              onClick={onOpenChest}
              disabled={chestBusy}
              aria-label={chests > 1 ? t('Otwórz skrzynię za rekord ({count})', { count: chests }) : t('Otwórz skrzynię za rekord')}
              className="press absolute bottom-2 left-2 flex flex-col items-center"
            >
              <ChestArt state={chestBusy ? 'shake' : 'closed'} size={64} />
              <span className="-mt-1 rounded-full bg-food px-2 py-1 text-[11px] font-bold leading-none text-background">
                {chests > 1 ? t('Otwórz ({count})', { count: chests }) : t('Otwórz')}
              </span>
            </button>
          )}

          <div className="pointer-events-none absolute inset-x-0 top-[42%] flex justify-center">
            <AnimatePresence>
              {hearts.map(id => (
                <motion.span
                  key={id}
                  className="absolute text-primary drop-shadow"
                  initial={{ opacity: 0, y: 10, x: (id % 70) - 35, scale: 0.4, rotate: (id % 30) - 15 }}
                  animate={{ opacity: [0, 1, 1, 0], y: -64, scale: [0.4, 1.25, 1, 0.9] }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 1.2, ease: 'easeOut' }}
                  onAnimationComplete={() => setHearts(current => current.filter(heart => heart !== id))}
                >
                  <Heart className="h-5 w-5 fill-current" />
                </motion.span>
              ))}
              {gain && (
                <motion.span
                  key={gain.id}
                  className="absolute whitespace-nowrap rounded-full bg-lime px-3 py-1 text-[13px] font-bold text-lime-foreground shadow-md"
                  initial={{ opacity: 0, y: -8, scale: 0.7 }}
                  animate={{ opacity: [0, 1, 1, 0], y: [-8, -36, -48, -72], scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 1.8, ease: 'easeOut' }}
                >
                  {gain.text}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </>
      }
    >
      <g
        role="button"
        tabIndex={0}
        aria-label={t('Pogłaszcz: {name}', { name: pet.name })}
        onPointerDown={() => (strokeDistance.current = 0)}
        onPointerMove={onPointerMove}
        onClick={onPoke}
        onKeyDown={onKeyDown}
        className="outline-none focus-visible:drop-shadow-[0_0_4px_white]"
        style={{ touchAction: 'none', cursor: 'pointer' }}
      >
        <PetAvatar
          species={pet.species}
          stage={pet.progress.stage}
          build={pet.progress.build}
          mood={pet.mood}
          equipped={look.equipped}
          shiny={pet.shiny}
          action={action}
          food={held}
          toy={held}
          {...PET_IN_ROOM}
        />
      </g>
    </PetRoom>
  );
}
