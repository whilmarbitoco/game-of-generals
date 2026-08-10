import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/utils/cn'

/**
 * A small status chip. Tones are paired with an icon or a word at every call
 * site — the colour is reinforcement, never the message itself.
 */
export const badgeVariants = cva(
  [
    'inline-flex items-center gap-1.5 rounded-full border font-semibold',
    'uppercase tracking-[0.1em] whitespace-nowrap align-middle',
    '[&_svg]:shrink-0',
  ],
  {
    variants: {
      tone: {
        neutral: 'border-ground-700 bg-ground-850 text-ground-300',
        red: 'border-army-red-strong bg-army-red-soft text-army-red-ink',
        blue: 'border-army-blue-strong bg-army-blue-soft text-army-blue',
        select: 'border-select/70 bg-select-soft text-select',
        success: 'border-success/60 bg-success/15 text-success',
        warning: 'border-warning/60 bg-warning/15 text-warning',
        danger: 'border-danger/70 bg-danger-soft text-ground-100',
      },
      size: {
        sm: 'px-1.5 py-0.5 text-[0.625rem] [&_svg]:size-3',
        md: 'px-2.5 py-1 text-xs [&_svg]:size-3.5',
      },
    },
    defaultVariants: { tone: 'neutral', size: 'md' },
  },
)

export interface BadgeProps extends ComponentProps<'span'>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, size, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone, size }), className)} {...props} />
}
