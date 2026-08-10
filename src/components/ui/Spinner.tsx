import { LoaderCircle } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '@/utils/cn'

const SIZES = {
  xs: 'size-3',
  sm: 'size-4',
  md: 'size-6',
  lg: 'size-9',
} as const

export type SpinnerSize = keyof typeof SIZES

export interface SpinnerProps extends Omit<ComponentProps<'span'>, 'children'> {
  size?: SpinnerSize
  /**
   * Announced to assistive tech. Pass `null` when the spinner sits inside a
   * control that already names the pending state, so it is not read twice.
   */
  label?: string | null
}

export function Spinner({ size = 'md', label = 'Loading', className, ...props }: SpinnerProps) {
  return (
    <span
      role={label === null ? 'presentation' : 'status'}
      aria-live={label === null ? undefined : 'polite'}
      className={cn('inline-flex items-center gap-2 text-ground-300', className)}
      {...props}
    >
      <LoaderCircle aria-hidden="true" className={cn('animate-spin', SIZES[size])} />
      {label === null ? null : <span className="sr-only">{label}</span>}
    </span>
  )
}
