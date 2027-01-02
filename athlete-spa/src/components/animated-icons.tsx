import { forwardRef, useEffect, useRef } from 'react';
import * as Icons from '@/components/icons';
import type { AppIcon, IconProps } from '@/components/icons';

/** Same call shape as a plain icon, so `icon: AppIcon` call sites can take either. */
export type AnimatedIcon = AppIcon;

/** How the solid accent of an icon moves; the soft body stays still. */
const MOTIONS = {
  pop: [{ transform: 'scale(1)' }, { transform: 'scale(0.72)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }],
  hop: [{ transform: 'translateY(0)' }, { transform: 'translateY(-3px)' }, { transform: 'translateY(1px)' }, { transform: 'translateY(0)' }],
  nudge: [{ transform: 'translateX(0)' }, { transform: 'translateX(2.5px)' }, { transform: 'translateX(-1px)' }, { transform: 'translateX(0)' }],
  swing: [{ transform: 'rotate(0)' }, { transform: 'rotate(-14deg)' }, { transform: 'rotate(10deg)' }, { transform: 'rotate(0)' }],
  turn: [{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }],
} satisfies Record<string, Keyframe[]>;

/**
 * Adds a short accent animation to an icon.
 *
 * The icon itself is a tiny hover target and there is no hover on touch, so
 * the animation is driven by the nearest link/button instead: it plays when
 * that control is clicked (or hovered, with a mouse).
 */
function animated(Base: AppIcon, motion: keyof typeof MOTIONS = 'pop'): AnimatedIcon {
  const Wrapped = forwardRef<SVGSVGElement, IconProps>(function AnimatedIconImpl(props, ref) {
    const svg = useRef<SVGSVGElement | null>(null);

    useEffect(() => {
      const control = svg.current?.closest('a, button, [role="button"]') ?? svg.current;
      if (!control) return;
      const play = () => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        // A turning shape moves as one; otherwise only the accent does.
        const parts = motion === 'turn' ? [svg.current] : svg.current?.querySelectorAll<SVGElement>('[data-tone="solid"]');
        parts?.forEach((part, index) => {
          if (!part || part.getAnimations().length > 0) return;
          part.style.transformBox = motion === 'turn' ? 'border-box' : 'fill-box';
          part.style.transformOrigin = 'center';
          part.animate(MOTIONS[motion], { duration: 480, delay: index * 50, easing: 'ease-out' });
        });
      };
      const hover = (event: Event) => {
        if ((event as PointerEvent).pointerType === 'mouse') play();
      };
      control.addEventListener('click', play);
      control.addEventListener('pointerenter', hover);
      return () => {
        control.removeEventListener('click', play);
        control.removeEventListener('pointerenter', hover);
      };
    }, []);

    return (
      <Base
        ref={(node) => {
          svg.current = node;
          if (typeof ref === 'function') ref(node);
          else if (ref) ref.current = node;
        }}
        {...props}
      />
    );
  });
  Wrapped.displayName = `Animated(${Base.displayName})`;
  return Wrapped;
}

export const Activity = animated(Icons.Activity);
export const Award = animated(Icons.Award, 'swing');
export const BarChart3 = animated(Icons.BarChart3, 'hop');
export const Bike = animated(Icons.Bike, 'nudge');
export const BookOpen = animated(Icons.BookOpen, 'nudge');
export const Calendar = animated(Icons.Calendar);
export const CalendarDumbbell = animated(Icons.CalendarDumbbell);
export const Check = animated(Icons.Check);
export const CheckSquare = animated(Icons.CheckSquare);
export const ClipboardList = animated(Icons.ClipboardList);
export const Compass = animated(Icons.Compass, 'swing');
export const Droplets = animated(Icons.Droplets, 'hop');
export const Dumbbell = animated(Icons.Dumbbell, 'hop');
export const Eye = animated(Icons.Eye);
export const EyeOff = animated(Icons.EyeOff);
export const Flag = animated(Icons.Flag, 'swing');
export const Footprints = animated(Icons.Footprints, 'nudge');
export const GripVertical = animated(Icons.GripVertical);
export const History = animated(Icons.History);
export const IdCard = animated(Icons.IdCard);
export const Images = animated(Icons.Images);
export const Layers = animated(Icons.Layers, 'hop');
export const LayoutDashboard = animated(Icons.LayoutDashboard);
export const LayoutGrid = animated(Icons.LayoutGrid);
export const Map = animated(Icons.Map);
export const MessageSquare = animated(Icons.MessageSquare);
export const Newspaper = animated(Icons.Newspaper);
export const NotebookPen = animated(Icons.NotebookPen, 'swing');
export const PawPrint = animated(Icons.PawPrint, 'hop');
export const Play = animated(Icons.Play, 'nudge');
export const PushUp = animated(Icons.PushUp, 'hop');
export const Recap = animated(Icons.Recap);
export const RotateCcw = animated(Icons.RotateCcw, 'turn');
export const Ruler = animated(Icons.Ruler, 'nudge');
export const ShoppingBag = animated(Icons.ShoppingBag, 'hop');
export const ShoppingCart = animated(Icons.ShoppingCart, 'nudge');
export const SlidersHorizontal = animated(Icons.SlidersHorizontal, 'nudge');
export const Sparkles = animated(Icons.Sparkles);
export const SquarePen = animated(Icons.SquarePen, 'swing');
export const SquarePlus = animated(Icons.SquarePlus);
export const Sunrise = animated(Icons.Sunrise, 'hop');
export const Target = animated(Icons.Target);
export const TrendingUp = animated(Icons.TrendingUp, 'hop');
export const Trophy = animated(Icons.Trophy, 'hop');
export const UserCheck = animated(Icons.UserCheck);
export const UserPlus = animated(Icons.UserPlus);
export const Users = animated(Icons.Users);
export const Users2 = animated(Icons.Users2);
export const UtensilsCrossed = animated(Icons.UtensilsCrossed, 'hop');
export const Whistle = animated(Icons.Whistle, 'swing');
