import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/utils/cn'

/**
 * The one button. Every clickable affordance in the app routes through it so
 * focus rings, disabled states, and hit areas cannot drift apart.
 */
export const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 whitespace-nowrap',
    'font-semibold tracking-wide',
    'rounded-md border select-none',
    'transition-[background-color,border-color,color,box-shadow,transform] duration-150',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
    'disabled:pointer-events-none disabled:opacity-45',
    'active:translate-y-px',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary:
          'border-select-strong bg-select text-select-ink shadow-token hover:bg-select-strong hover:text-ground-100',
        secondary:
          'border-ground-700 bg-ground-800 text-ground-100 hover:bg-ground-700 hover:border-ground-600',
        outline:
          'border-ground-700 bg-transparent text-ground-200 hover:bg-ground-850 hover:text-ground-100',
        ghost: 'border-transparent bg-transparent text-ground-300 hover:bg-ground-850 hover:text-ground-100',
        danger:
          'border-danger bg-danger-soft text-ground-100 hover:bg-danger hover:border-danger',
        red: 'border-army-red-strong bg-army-red text-army-red-ink hover:bg-army-red-strong',
        blue: 'border-army-blue-strong bg-army-blue text-army-blue-ink hover:bg-army-blue-strong',
      },
      size: {
        sm: 'h-8 px-2.5 text-xs [&_svg]:size-3.5',
        md: 'h-10 px-4 text-sm [&_svg]:size-4',
        lg: 'h-12 px-6 text-base [&_svg]:size-5',
        icon: 'size-10 p-0 [&_svg]:size-4',
        'icon-sm': 'size-8 p-0 [&_svg]:size-3.5',
      },
      block: {
        true: 'w-full',
        false: '',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md', block: false },
  },
)

export interface ButtonProps
  extends ComponentProps<'button'>,
    VariantProps<typeof buttonVariants> {
  /** Render the child element instead of a `<button>`, keeping all styling. */
  asChild?: boolean
}

export function Button({
  className,
  variant,
  size,
  block,
  asChild = false,
  type,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      // A button inside a form defaults to `submit`; that has bitten every
      // codebase at least once.
      type={asChild ? undefined : (type ?? 'button')}
      className={cn(buttonVariants({ variant, size, block }), className)}
      {...props}
    />
  )
}
