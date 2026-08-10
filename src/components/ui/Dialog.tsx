import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '@/utils/cn'

/**
 * Radix Dialog with the game's chrome applied.
 *
 * Radix owns the hard parts — focus trap, restore-on-close, `aria-modal`,
 * escape handling, scroll lock — so nothing here re-implements them. Every
 * `DialogContent` MUST contain a `DialogTitle` (use `srOnly` if the design has
 * no visible heading); Radix logs a warning otherwise, and screen-reader users
 * get an unnamed dialog.
 */
export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogPortal = DialogPrimitive.Portal
export const DialogClose = DialogPrimitive.Close

export function DialogOverlay({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      className={cn(
        'fixed inset-0 z-50 bg-ground-950/80 backdrop-blur-sm',
        className,
      )}
      {...props}
    />
  )
}

export interface DialogContentProps
  extends ComponentProps<typeof DialogPrimitive.Content> {
  /** Hide the built-in close affordance (e.g. a forced end-of-game overlay). */
  hideClose?: boolean
  closeLabel?: string
}

export function DialogContent({
  className,
  children,
  hideClose = false,
  closeLabel = 'Close dialog',
  ...props
}: DialogContentProps) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        className={cn(
          'fixed left-1/2 top-1/2 z-50 w-[calc(100vw-1.5rem)] max-w-lg -translate-x-1/2 -translate-y-1/2',
          'max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain',
          'rounded-xl border border-ground-700 bg-ground-900 shadow-panel',
          'focus:outline-none',
          className,
        )}
        {...props}
      >
        {children}
        {hideClose ? null : (
          <DialogPrimitive.Close
            className={cn(
              'absolute right-3 top-3 inline-flex size-8 items-center justify-center rounded-md',
              'border border-transparent text-ground-400 transition-colors',
              'hover:border-ground-700 hover:bg-ground-850 hover:text-ground-100',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
            )}
          >
            <X aria-hidden="true" className="size-4" />
            <span className="sr-only">{closeLabel}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

export function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-col gap-1.5 border-b border-ground-800 p-5 pr-12', className)}
      {...props}
    />
  )
}

export function DialogBody({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('p-5', className)} {...props} />
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex flex-col-reverse gap-2 border-t border-ground-800 p-5 sm:flex-row sm:justify-end',
        className,
      )}
      {...props}
    />
  )
}

export interface DialogTitleProps
  extends ComponentProps<typeof DialogPrimitive.Title> {
  /** Keep the accessible name but remove it visually. */
  srOnly?: boolean
}

export function DialogTitle({ className, srOnly = false, ...props }: DialogTitleProps) {
  return (
    <DialogPrimitive.Title
      className={cn(
        srOnly
          ? 'sr-only'
          : 'text-lg font-bold uppercase tracking-[0.12em] text-ground-100',
        className,
      )}
      {...props}
    />
  )
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn('text-sm leading-relaxed text-ground-400', className)}
      {...props}
    />
  )
}
