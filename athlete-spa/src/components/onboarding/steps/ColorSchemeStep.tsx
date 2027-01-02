import { motion } from 'framer-motion';
import { Check } from '@/components/icons';
import { SchemeArt, SchemeDotsChip } from '@/components/color-scheme-picker';
import { COLOR_SCHEMES, useColorScheme } from '@/lib/color-scheme';
import { haptic } from '@/lib/haptics';
import { t } from '@/i18n';
import { PRESS_SCALE, springPress } from '@/components/motion';
import { Rise } from '../motion';

/**
 * The one question with nothing to save: the scheme applies the moment a card
 * is tapped, so the whole wizard around it (button, progress, glows) is the
 * preview. Each card shows the scheme's picture and carries its own
 * `data-accent`, so its dots, ring and tick wear that scheme's colours.
 */
export function ColorSchemeStep() {
  const [scheme, setScheme] = useColorScheme();
  return (
    <div role="radiogroup" aria-label={t('Kolory aplikacji')} className="grid grid-cols-2 gap-3">
      {COLOR_SCHEMES.map(({ id, label, hint }) => {
        const selected = scheme === id;
        return (
          <Rise key={id}>
            <motion.button
              type="button"
              role="radio"
              aria-checked={selected}
              data-accent={id}
              onClick={() => {
                haptic('tap');
                setScheme(id);
              }}
              whileTap={{ scale: PRESS_SCALE }}
              transition={springPress}
              className="onb-card relative flex h-[7.5rem] w-full flex-col items-start justify-between overflow-hidden rounded-2xl p-3 text-left text-white"
            >
              <SchemeArt id={id} />
              {selected && (
                <motion.span
                  layoutId="scheme-selected"
                  className="onb-select-ring"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                />
              )}
              <SchemeDotsChip className="relative text-[1.375rem]" />
              <span className="relative min-w-0">
                <span className="block font-display text-xl font-bold uppercase leading-none">{label}</span>
                <span className="mt-1 block text-xs text-white/75">{hint}</span>
              </span>
              {selected && (
                <motion.span
                  initial={{ scale: 0, rotate: -45 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 18 }}
                  className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                </motion.span>
              )}
            </motion.button>
          </Rise>
        );
      })}
    </div>
  );
}
