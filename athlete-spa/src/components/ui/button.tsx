import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "@/components/icons"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-[15px] font-semibold tracking-[0.005em] ring-offset-background press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground active:bg-primary/85 disabled:bg-secondary disabled:text-muted-foreground",
        // Lime is a result: use it only for a button that shows something as done.
        volt: "bg-lime text-lime-foreground active:bg-lime/85 disabled:bg-secondary disabled:text-muted-foreground",
        destructive:
          "bg-destructive text-destructive-foreground active:bg-destructive/85 disabled:bg-secondary disabled:text-muted-foreground",
        outline:
          "border border-foreground/25 bg-transparent active:bg-accent active:text-accent-foreground disabled:text-muted-foreground",
        secondary:
          "bg-secondary text-secondary-foreground active:bg-secondary/70 disabled:text-muted-foreground",
        ghost: "active:bg-accent active:text-accent-foreground disabled:text-muted-foreground/70",
        link: "text-primary underline-offset-4 active:opacity-70 disabled:text-muted-foreground",
        // On a photo or a saturated tile, where the theme's own fills would not read.
        onPhoto: "border border-white/30 bg-black/40 text-white backdrop-blur-sm active:bg-black/60 disabled:text-white/60",
      },
      size: {
        default: "h-12 px-5 py-2",
        sm: "hit h-10 px-4 text-sm",
        lg: "h-14 px-6 text-base",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  /** The action is running: a spinner, and no second tap. Ignored with `asChild`. */
  loading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading, disabled, children, ...props }, ref) => {
    const classes = cn(buttonVariants({ variant, size, className }))
    if (asChild) {
      return (
        <Slot className={classes} ref={ref} {...props}>
          {children}
        </Slot>
      )
    }
    return (
      <button className={classes} ref={ref} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
        {loading && <Loader2 className="animate-spin" />}
        {children}
      </button>
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
