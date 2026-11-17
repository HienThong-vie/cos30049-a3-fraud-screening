/**
 * Class-name helper shared by every component: joins conditional classes with clsx and lets
 * tailwind-merge drop the earlier of two conflicting utilities (for example two paddings).
 */
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * @param {...import('clsx').ClassValue} inputs Class names, arrays or condition maps.
 * @returns {string} One merged class string.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
