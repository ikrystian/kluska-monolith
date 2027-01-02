import { Check } from '@/components/icons';
import zarArt from '@/assets/color-schemes/zar.webp';
import zmierzchArt from '@/assets/color-schemes/zmierzch.webp';
import zorzaArt from '@/assets/color-schemes/zorza.webp';
import malinaArt from '@/assets/color-schemes/malina.webp';
import cytrusArt from '@/assets/color-schemes/cytrus.webp';
import kredaArt from '@/assets/color-schemes/kreda.webp';
import { COLOR_SCHEMES, useColorScheme, type ColorSchemeId } from '@/lib/color-scheme';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { inSentence, t } from '@/i18n';

/**
 * One picture per scheme: what its name stands for, shot in its two accents
 * (embers with lime sparks, a cobalt-and-apricot dusk, …). Generated art,
 * 800×597 WebP in assets/color-schemes.
 */
const SCHEME_ART: Record<ColorSchemeId, string> = {
  zar: zarArt,
  zmierzch: zmierzchArt,
  zorza: zorzaArt,
  malina: malinaArt,
  cytrus: cytrusArt,
  kreda: kredaArt,
};

/**
 * A scheme's picture as the background of its tile, darkened towards the
 * bottom so a white label on top stays readable. The parent must be
 * `relative` and clip its corners (`overflow-hidden`).
 */
export function SchemeArt({ id }: { id: ColorSchemeId }) {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 bg-black">
      <img src={SCHEME_ART[id]} alt="" decoding="async" draggable={false} className="h-full w-full object-cover" />
      <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
    </span>
  );
}

// Cuts a thin gap out of the first dot where the second one overlaps it, so
// the pair reads as two dots on any background (card, tinted, photo).
const DOT_GAP_MASK = 'radial-gradient(circle at 1.15em 50%, transparent calc(0.5em + 2px), #000 calc(0.5em + 2.75px))';

/**
 * A scheme's two accents as overlapping dots: action colour, then result
 * colour. Sized by font-size; the colours come from the nearest `data-accent`
 * (see globals.css), so inside a scheme's own tile it previews that scheme.
 */
export function SchemeDots({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('inline-flex shrink-0 items-center', className)}>
      <span
        className="h-[1em] w-[1em] rounded-full bg-primary"
        style={{ maskImage: DOT_GAP_MASK, WebkitMaskImage: DOT_GAP_MASK }}
      />
      <span className="-ml-[0.35em] h-[1em] w-[1em] rounded-full bg-lime" />
    </span>
  );
}

/**
 * The dots on a dark pill, for sitting on top of a scheme's picture: the
 * picture sets the mood, the dots show the exact colours the app will use.
 */
export function SchemeDotsChip({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('inline-flex rounded-full bg-black/55 p-1 backdrop-blur-sm', className)}>
      <SchemeDots />
    </span>
  );
}

/** Compact grid of the colour schemes (settings). Picking one applies it at once. */
export function ColorSchemePicker({ className }: { className?: string }) {
  const [scheme, setScheme] = useColorScheme();
  return (
    <div role="radiogroup" aria-label={t('Kolory aplikacji')} className={cn('grid grid-cols-3 gap-2.5', className)}>
      {COLOR_SCHEMES.map(({ id, label, hint }) => {
        const active = scheme === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={t('{label} — {hint}', { label, hint: inSentence(hint) })}
            data-accent={id}
            onClick={() => {
              haptic('tap');
              setScheme(id);
            }}
            className={cn(
              'press-card relative flex h-[4.75rem] min-w-0 flex-col items-start justify-between overflow-hidden rounded-2xl p-2 text-left text-white transition-shadow',
              // The ring sits outside the picture, in the scheme's own action colour.
              active && 'ring-2 ring-primary ring-offset-2 ring-offset-card'
            )}
          >
            <SchemeArt id={id} />
            <SchemeDotsChip className="relative text-[0.9375rem]" />
            <span className="relative max-w-full truncate text-xs font-semibold leading-none">{label}</span>
            {active && (
              <span className="absolute right-1.5 top-1.5 grid h-[1.125rem] w-[1.125rem] place-items-center rounded-full bg-primary text-primary-foreground">
                <Check className="h-3 w-3" strokeWidth={3.5} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
