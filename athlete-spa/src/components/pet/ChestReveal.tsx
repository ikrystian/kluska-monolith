import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { haptic } from '@/lib/haptics';
import type { ChestLoot } from '@/models/types/pet';
import { t, tv, plural } from '@/i18n';
import { ChestArt, type ChestState } from './ChestArt';
import { CoinStackArt, ItemArt } from './ItemArt';
import { FurnitureThumb, RoomThumb } from './PetRoom';

function LootArt({ loot }: { loot: ChestLoot }) {
  if (loot.kind === 'coins') return <CoinStackArt size={104} />;
  if (loot.itemKey.startsWith('bg_')) return <RoomThumb id={loot.itemKey} className="h-[84px] w-[120px] rounded-2xl" />;
  if (loot.itemKey.startsWith('decor_')) return <FurnitureThumb id={loot.itemKey} className="h-[104px] w-[104px]" />;
  return <ItemArt itemKey={loot.itemKey} size={104} />;
}

/** Otwarcie skrzyni: drży, wieko odskakuje, a łup wyskakuje ze światła. */
export function ChestReveal({ loot, onClose }: { loot: ChestLoot; onClose: () => void }) {
  const [phase, setPhase] = useState<ChestState>('shake');
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const open = window.setTimeout(() => {
      setPhase('open');
      haptic('celebrate');
    }, 750);
    const reveal = window.setTimeout(() => setShown(true), 1150);
    return () => {
      window.clearTimeout(open);
      window.clearTimeout(reveal);
    };
  }, []);

  // Portal: ekran siedzi w przewijanym, animowanym kontenerze, który zamknąłby `fixed` w sobie.
  return createPortal(
    <motion.div
      className="on-photo fixed inset-0 z-[100] grid place-items-center bg-black/[0.92] p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={shown ? onClose : undefined}
      role="dialog"
      aria-modal="true"
      aria-label={t('Zawartość skrzyni')}
    >
      <div className="flex w-full max-w-xs flex-col items-center text-center" onClick={event => event.stopPropagation()}>
        <div className="relative mt-24 grid h-52 w-56 place-items-end justify-center">
          <ChestArt state={phase} size={200} />
          <AnimatePresence>
            {shown && (
              <motion.div
                className="absolute left-1/2 top-0"
                initial={{ opacity: 0, y: 60, x: '-50%', scale: 0.3 }}
                animate={{ opacity: 1, y: -92, x: '-50%', scale: 1 }}
                transition={{ type: 'spring', stiffness: 220, damping: 13 }}
              >
                <LootArt loot={loot} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <motion.div className="mt-6 w-full" initial={false} animate={{ opacity: shown ? 1 : 0, y: shown ? 0 : 12 }} transition={{ delay: shown ? 0.25 : 0 }}>
          <p className="eyebrow">{t('W skrzyni było')}</p>
          <p className="font-poster mt-2 text-[2.5rem]">
            {loot.kind === 'coins' ? plural(loot.amount, 'FitCoin', 'FitCoiny', 'FitCoinów') : `${tv(loot.name)}${loot.qty > 1 ? ` ×${loot.qty}` : ''}`}
          </p>
          <Button className="mt-5 w-full" onClick={onClose} disabled={!shown}>
            {loot.kind === 'coins' ? t('Super') : t('Zobacz na półce')}
          </Button>
        </motion.div>
      </div>
    </motion.div>,
    document.body
  );
}
