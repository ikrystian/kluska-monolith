"use client"

import * as React from "react"
import * as ProgressPrimitive from "@radix-ui/react-progress"

import { cn } from "@/lib/utils"

const SIZES = { sm: "h-1", md: "h-1.5", lg: "h-2" }

/** The one progress bar of the app; values outside 0–100 are clamped. */
const Progress = React.forwardRef<
  React.ElementRef<typeof ProgressPrimitive.Root>,
  Omit<React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root>, "color"> & {
    /** `sm` 4px in rows, `md` 6px, `lg` 8px where the bar is the main thing. */
    size?: keyof typeof SIZES
    /** Colour of a discipline or a macro; lime (a result) by default. */
    color?: string
    indicatorClassName?: string
  }
>(({ className, value, size = "md", color, indicatorClassName, ...props }, ref) => (
  <ProgressPrimitive.Root
    ref={ref}
    className={cn(
      "relative w-full overflow-hidden rounded-full bg-secondary in-[.on-photo]:bg-white/25",
      SIZES[size],
      className
    )}
    {...props}
  >
    <ProgressPrimitive.Indicator
      className={cn("h-full w-full flex-1 rounded-full bg-volt transition-transform duration-300", indicatorClassName)}
      style={{
        transform: `translateX(-${100 - Math.min(100, Math.max(0, value || 0))}%)`,
        ...(color && { backgroundColor: color }),
      }}
    />
  </ProgressPrimitive.Root>
))
Progress.displayName = ProgressPrimitive.Root.displayName

export { Progress }
