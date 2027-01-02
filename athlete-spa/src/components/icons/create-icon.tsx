import { forwardRef, type ForwardRefExoticComponent, type RefAttributes, type SVGProps } from 'react';

/**
 * The app's own icon language, on a 24 px grid: a soft translucent body plus
 * one solid accent, both in `currentColor`, with round corners throughout.
 * Small control glyphs (arrows, check, close) are solid only.
 */
type Tone = 'solid' | 'soft';

interface Layer {
  d: string;
  tone: Tone;
  /** Stroke width; 0 for a plain fill. */
  stroke: number;
  fill: boolean;
  /** Line whose width the `strokeWidth` prop may override. */
  line?: boolean;
}

const SOFT_OPACITY = 0.42;

/** Solid fill. Overlapping subpaths cut a hole. */
export const solid = (d: string): Layer => ({ d, tone: 'solid', stroke: 0, fill: true });
/** Soft fill. */
export const soft = (d: string): Layer => ({ d, tone: 'soft', stroke: 0, fill: true });
/** Solid line. */
export const line = (d: string, width = 2.25): Layer => ({ d, tone: 'solid', stroke: width, fill: false, line: true });
/** Soft line. */
export const softLine = (d: string, width = 2.5): Layer => ({ d, tone: 'soft', stroke: width, fill: false });
/** Solid polygon with its corners rounded by the outline. */
export const block = (d: string): Layer => ({ d, tone: 'solid', stroke: 2, fill: true });
/** Soft polygon with its corners rounded by the outline. */
export const softBlock = (d: string): Layer => ({ d, tone: 'soft', stroke: 2, fill: true });

/** Path of a circle. */
export const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
/** Path of a rounded rectangle. */
export const box = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'ref'> {
  size?: number | string;
}

export type AppIcon = ForwardRefExoticComponent<IconProps & RefAttributes<SVGSVGElement>>;

export function createIcon(name: string, ...layers: Layer[]): AppIcon {
  const Icon = forwardRef<SVGSVGElement, IconProps>(function Icon({ size = 24, strokeWidth, className, children, ...props }, ref) {
    // `fill-current` and friends mark the "on" state (liked, rated): the body turns solid.
    const filled = /(^|\s)fill-/.test(className ?? '');
    const labelled = props['aria-label'] !== undefined || props['aria-labelledby'] !== undefined || props.role !== undefined;
    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden={labelled || children ? undefined : true}
        {...props}
      >
        {children}
        {layers.map((layer, index) => (
          <path
            key={index}
            d={layer.d}
            data-tone={layer.tone}
            fill={layer.fill ? 'currentColor' : 'none'}
            fillRule={layer.tone === 'solid' ? 'evenodd' : undefined}
            stroke={layer.stroke ? 'currentColor' : 'none'}
            strokeWidth={layer.line ? (strokeWidth ?? layer.stroke) : layer.stroke}
            opacity={layer.tone === 'soft' && !filled ? SOFT_OPACITY : undefined}
          />
        ))}
      </svg>
    );
  });
  Icon.displayName = name;
  return Icon;
}
