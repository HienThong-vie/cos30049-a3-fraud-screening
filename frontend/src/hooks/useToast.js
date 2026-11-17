/**
 * Toast context and hook (T08). Screens call `useToast()` to confirm a quick action such as
 * "Scored", "Deleted" or "Exported". Outside a provider (for example in a unit test of one
 * component) the hook returns a no-op, so components never need to guard against a missing host.
 */
import { createContext, useContext } from 'react';

/** Default value: a function that does nothing. */
export const ToastContext = createContext(() => {});

/**
 * @returns {(message: string, severity?: 'success'|'info'|'error') => void} Function that shows a toast.
 */
export default function useToast() {
  return useContext(ToastContext);
}
