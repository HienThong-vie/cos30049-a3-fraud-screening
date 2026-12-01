/**
 * Toast host (T08, NFR005): renders one short confirmation at a time in a polite live region,
 * so screen-reader users hear "Scored", "Deleted" and "Exported" without losing focus. It
 * hides itself after a few seconds and sits above the bottom navigation on small screens.
 */
import { CircleCheck, X } from '@/components/icons.js';
import { useCallback, useEffect, useState } from 'react';

import { ToastContext } from '../hooks/useToast.js';
import { Button } from './ui/button.jsx';

/** How long a toast stays, in ms. Long enough to read one short sentence. */
const SHOW_MS = 4000;

/**
 * @param {{children: import('react').ReactNode}} props App content that can raise toasts.
 * @returns {JSX.Element} The provider plus the toast itself.
 */
export default function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const show = useCallback((message, severity = 'success') => {
    // A new key restarts the timer when two toasts follow each other.
    setToast({ message, severity, key: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), SHOW_MS);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div
          key={toast.key}
          role="status"
          aria-live="polite"
          className="fixed inset-x-4 bottom-[calc(var(--bottomnav-h)+0.75rem)] z-50 mx-auto flex max-w-sm animate-in items-center gap-2.5 rounded-md bg-foreground py-2 pr-1.5 pl-3 text-ui text-secondary fade-in-0 slide-in-from-bottom-2 md:bottom-6"
        >
          <CircleCheck aria-hidden className="size-4 shrink-0" />
          <span className="flex-1">{toast.message}</span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close"
            onClick={() => setToast(null)}
            className="text-secondary hover:bg-ink-2 hover:text-primary-foreground"
          >
            <X aria-hidden />
          </Button>
        </div>
      )}
    </ToastContext.Provider>
  );
}
