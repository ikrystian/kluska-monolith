import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { animate, motion, useReducedMotion } from 'framer-motion';
import { Target, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { haptic } from '@/lib/haptics';
import { resolveMediaUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { pluralForm, t } from '@/i18n';
import { ConfettiBurst } from './ConfettiBurst';
import { rarityOf, rewardIcon, tint } from './reward-meta';

export interface CelebrationItem {
  kind: 'achievement' | 'goal';
  key: string;
  id: string;
  name: string;
  description?: string;
  xp: number;
  rarity?: string;
  icon?: string;
  iconUrl?: string;
  badgeName?: string;
}

/** Medal ląduje po tylu ms — wtedy strzela konfetti i rozchodzi się fala. */
const IMPACT_MS = 380;

const RAY_COUNT = 14;
/** Kliny światła wychodzące ze środka, na przemian szersze i węższe. */
const RAYS = Array.from({ length: RAY_COUNT }, (_, index) => {
  const center = (index / RAY_COUNT) * Math.PI * 2;
  const half = index % 2 === 0 ? 0.12 : 0.07;
  const point = (angle: number) => `${(Math.cos(angle) * 100).toFixed(2)} ${(Math.sin(angle) * 100).toFixed(2)}`;
  return { d: `M0 0L${point(center - half)}L${point(center + half)}Z`, opacity: index % 2 === 0 ? 0.42 : 0.26 };
});

/** Zwykłe osiągnięcia są w aplikacji szare; tu świętujemy, więc dostają kolor akcji. */
const colorOf = (item: CelebrationItem) =>
  item.kind === 'goal' || !item.rarity || item.rarity === 'common' ? 'hsl(var(--primary))' : rarityOf(item.rarity).color;

function XpCounter({ xp, reduceMotion }: { xp: number; reduceMotion: boolean }) {
  const [value, setValue] = useState(reduceMotion ? xp : 0);

  useEffect(() => {
    if (reduceMotion) return;
    const controls = animate(0, xp, {
      delay: 0.7,
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: latest => setValue(Math.round(latest)),
    });
    return () => controls.stop();
  }, [xp, reduceMotion]);

  return (
    <span className="font-display text-4xl font-bold tabular-nums leading-none">
      <span aria-hidden>+{value} XP</span>
      <span className="sr-only">+{xp} XP</span>
    </span>
  );
}

function Medal({ item, color, reduceMotion }: { item: CelebrationItem; color: string; reduceMotion: boolean }) {
  const Icon = item.kind === 'goal' ? Target : rewardIcon(item.icon);

  return (
    <div className="relative grid h-44 w-44 place-items-center" style={{ perspective: 800 }}>
      {/* Snopy światła za medalem. */}
      <motion.svg
        aria-hidden
        viewBox="-100 -100 200 200"
        className="pointer-events-none absolute left-1/2 top-1/2 -ml-[17rem] -mt-[17rem] h-[34rem] w-[34rem] max-w-none"
        style={{
          color,
          maskImage: 'radial-gradient(circle, black 12%, transparent 66%)',
          WebkitMaskImage: 'radial-gradient(circle, black 12%, transparent 66%)',
        }}
        initial={reduceMotion ? false : { opacity: 0, scale: 0.3 }}
        animate={reduceMotion ? { opacity: 0.6 } : { opacity: 1, scale: 1, rotate: 360 }}
        transition={
          reduceMotion
            ? { duration: 0 }
            : {
                opacity: { delay: 0.3, duration: 0.5 },
                scale: { delay: 0.3, duration: 0.7, ease: [0.22, 1, 0.36, 1] },
                rotate: { duration: 40, ease: 'linear', repeat: Infinity },
              }
        }
      >
        {RAYS.map(ray => (
          <path key={ray.d} d={ray.d} fill="currentColor" opacity={ray.opacity} />
        ))}
      </motion.svg>

      {/* Fala uderzeniowa w chwili lądowania. */}
      {!reduceMotion &&
        [0, 0.16].map(offset => (
          <motion.span
            key={offset}
            aria-hidden
            className="pointer-events-none absolute inset-4 rounded-full border-4"
            style={{ borderColor: color }}
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: [0, 0.9, 0], scale: [0.7, 1, 2.6] }}
            transition={{ delay: IMPACT_MS / 1000 + offset, duration: 0.9, times: [0, 0.1, 1], ease: 'easeOut' }}
          />
        ))}

      <motion.div
        className="relative h-36 w-36"
        initial={reduceMotion ? false : { scale: 0, rotateY: -540, y: 60 }}
        animate={{ scale: 1, rotateY: 0, y: 0 }}
        transition={
          reduceMotion
            ? { duration: 0 }
            : { type: 'spring', stiffness: 150, damping: 15, rotateY: { duration: 1, ease: [0.22, 1, 0.36, 1] } }
        }
      >
        <div
          className="relative grid h-full w-full place-items-center overflow-hidden rounded-full"
          style={{
            background: `radial-gradient(circle at 32% 24%, color-mix(in srgb, ${color} 55%, white), ${color} 48%, color-mix(in srgb, ${color} 62%, black))`,
            boxShadow: `0 0 70px ${tint(color, 60)}, 0 18px 40px rgb(0 0 0 / 0.45)`,
          }}
        >
          {item.iconUrl ? (
            <img src={resolveMediaUrl(item.iconUrl)} alt="" className="h-[86%] w-[86%] rounded-full object-cover" />
          ) : (
            <span className="grid h-[82%] w-[82%] place-items-center rounded-full border-2 border-white/40 bg-black/15">
              <Icon className="h-16 w-16 text-white drop-shadow-lg" strokeWidth={2.2} />
            </span>
          )}
          {!reduceMotion && (
            <motion.span
              aria-hidden
              className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/60 to-transparent"
              initial={{ x: '-150%', skewX: -20 }}
              animate={{ x: '320%', skewX: -20 }}
              transition={{ delay: 1.1, duration: 0.8, ease: 'easeInOut', repeat: Infinity, repeatDelay: 2.4 }}
            />
          )}
        </div>
      </motion.div>
    </div>
  );
}

/** Pełnoekranowe świętowanie: jedna zdobycz na ekran, przycisk prowadzi do następnej. */
export function CelebrationPopup({
  items,
  hiddenCount,
  onClose,
}: {
  items: CelebrationItem[];
  /** Zdobycze ponad limit ekranów — tylko policzone na ostatnim. */
  hiddenCount: number;
  onClose: () => void;
}) {
  const reduceMotion = useReducedMotion() ?? false;
  const [index, setIndex] = useState(0);
  const item = items[index];
  const isLast = index === items.length - 1;
  const color = colorOf(item);

  useEffect(() => {
    const timer = window.setTimeout(() => haptic('celebrate'), reduceMotion ? 0 : IMPACT_MS);
    return () => window.clearTimeout(timer);
  }, [item.key, reduceMotion]);

  const rise = (delay: number) => ({
    initial: reduceMotion ? (false as const) : { opacity: 0, y: 22 },
    animate: { opacity: 1, y: 0 },
    transition: reduceMotion ? { duration: 0 } : { delay, duration: 0.45, ease: [0.22, 1, 0.36, 1] as const },
  });

  return (
    <DialogPrimitive.Root open onOpenChange={open => !open && onClose()}>
      <DialogPrimitive.Portal>
        {/* Zawsze ciemna scena, także w jasnym motywie; data-accent zachowuje wybrany schemat kolorów. */}
        <DialogPrimitive.Content
          // Fokus na całym oknie, a nie na przycisku — bez obwódki od razu po otwarciu.
          onOpenAutoFocus={event => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          data-accent={document.documentElement.dataset.accent}
          className="dark fixed inset-0 z-50 overflow-hidden bg-background/95 text-foreground backdrop-blur-md duration-300 animate-in fade-in-0 focus:outline-none"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{ background: `radial-gradient(circle at 50% 36%, ${tint(color, 32)}, transparent 62%)` }}
          />

          <div
            key={item.key}
            className="relative mx-auto flex h-full max-w-[480px] flex-col items-center overflow-y-auto px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(4rem+env(safe-area-inset-top))] text-center"
          >
            <div className="my-auto flex w-full flex-col items-center py-6">
              <Medal item={item} color={color} reduceMotion={reduceMotion} />

              <motion.p {...rise(0.5)} className="font-label relative mt-8 text-sm font-bold" style={{ color }}>
                {item.kind === 'goal' ? t('Cel osiągnięty!') : t('Nowe osiągnięcie!')}
              </motion.p>
              <motion.div {...rise(0.58)} className="relative mt-3 w-full">
                <DialogPrimitive.Title className="font-poster text-balance break-words text-5xl">{item.name}</DialogPrimitive.Title>
              </motion.div>
              <motion.div {...rise(0.66)} className="relative mt-4 space-y-3">
                <DialogPrimitive.Description className="text-balance text-base text-muted-foreground">
                  {item.description ?? t('„{title}” — brawo!', { title: item.name })}
                </DialogPrimitive.Description>
                {item.kind === 'achievement' && item.rarity && (
                  <p className="text-sm font-semibold" style={{ color }}>
                    {rarityOf(item.rarity).label}
                    {item.badgeName && ` · ${t('Odznaka: {name}', { name: item.badgeName })}`}
                  </p>
                )}
              </motion.div>
              {item.xp > 0 && (
                <motion.div {...rise(0.74)} className="relative mt-6">
                  <XpCounter xp={item.xp} reduceMotion={reduceMotion} />
                </motion.div>
              )}
            </div>

            <motion.div {...rise(0.85)} className="relative w-full space-y-3">
              {items.length > 1 && (
                <div aria-hidden className="flex justify-center gap-1.5 pb-1">
                  {items.map((entry, position) => (
                    <span
                      key={entry.key}
                      className={cn('h-1.5 rounded-full transition-all', position === index ? 'w-6' : 'w-1.5 bg-foreground/25')}
                      style={position === index ? { background: color } : undefined}
                    />
                  ))}
                </div>
              )}
              {isLast && hiddenCount > 0 && (
                <p className="text-sm text-muted-foreground">
                  {t('…i jeszcze {count} {achievements}', {
                    count: hiddenCount,
                    achievements: pluralForm(hiddenCount, 'osiągnięcie', 'osiągnięcia', 'osiągnięć'),
                  })}
                </p>
              )}
              <Button className="w-full" onClick={() => (isLast ? onClose() : setIndex(index + 1))}>
                {isLast ? t('Super') : t('Dalej')}
              </Button>
              {isLast && (
                <Link
                  to="/athlete/goals?tab=achievements"
                  onClick={onClose}
                  className="press block py-2 text-sm font-semibold text-muted-foreground"
                >
                  {t('Zobacz wszystkie osiągnięcia')}
                </Link>
              )}
            </motion.div>
          </div>

          {!reduceMotion && <ConfettiBurst key={`confetti:${item.key}`} delayMs={IMPACT_MS} />}

          <DialogPrimitive.Close className="press absolute right-4 top-[calc(1rem+env(safe-area-inset-top))] grid h-10 w-10 place-items-center rounded-full bg-secondary text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="h-5 w-5" />
            <span className="sr-only">{t('Zamknij')}</span>
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
