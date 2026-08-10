import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/utils/cn'

export const cardVariants = cva(
  'rounded-lg border text-ground-100 transition-colors duration-150',
  {
    variants: {
      tone: {
        default: 'border-ground-800 bg-ground-900 shadow-panel',
        raised: 'border-ground-700 bg-ground-850 shadow-panel',
        quiet: 'border-ground-850 bg-ground-950',
        red: 'border-army-red-strong/60 bg-army-red-soft/25',
        blue: 'border-army-blue-strong/60 bg-army-blue-soft/25',
        select: 'border-select/70 bg-select-soft/25',
        danger: 'border-danger/60 bg-danger-soft/25',
      },
      padded: {
        true: 'p-4',
        false: '',
      },
    },
    defaultVariants: { tone: 'default', padded: false },
  },
)

export interface CardProps extends ComponentProps<'div'>, VariantProps<typeof cardVariants> {}

export function Card({ className, tone, padded, ...props }: CardProps) {
  return <div className={cn(cardVariants({ tone, padded }), className)} {...props} />
}

export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-1 p-4 pb-2', className)} {...props} />
}

export function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
  return (
    <h3
      className={cn(
        'text-sm font-semibold uppercase tracking-[0.14em] text-ground-200',
        className,
      )}
      {...props}
    />
  )
}

export function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-sm text-ground-400', className)} {...props} />
}

export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('p-4 pt-2', className)} {...props} />
}

export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-wrap items-center gap-2 border-t border-ground-850 p-4', className)}
      {...props}
    />
  )
}
