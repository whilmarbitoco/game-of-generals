import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * Merge conditional class names, resolving Tailwind conflicts left-to-right.
 *
 * The single place class names are composed, so a component's own classes can
 * always be overridden by a caller's `className` without specificity games.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
