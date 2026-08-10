import { TriangleAlert, X } from 'lucide-react'
import type { ComponentProps } from 'react'
import { messageForError, type AppErrorCode } from '@/lib/contracts'
import { cn } from '@/utils/cn'

export interface ErrorBannerProps extends ComponentProps<'div'> {
  readonly code: AppErrorCode
  /** Renders a dismiss control when provided. */
  readonly onDismiss?: () => void
}

/**
 * The one place an `AppErrorCode` becomes a sentence.
 *
 * Components should never render raw Firebase errors; the code is translated
 * here through `ERROR_MESSAGES`, the same vocabulary the server uses.
 */
export function ErrorBanner({ code, onDismiss, className, ...props }: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-3 rounded-md border border-danger/60 bg-danger-soft/25 p-3',
        'text-sm text-ground-100',
        className,
      )}
      {...props}
    >
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
      <p className="flex-1 leading-snug">{messageForError(code)}</p>
      {onDismiss !== undefined ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="rounded-md p-1 text-ground-300 transition-colors hover:bg-ground-850 hover:text-ground-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  )
}
