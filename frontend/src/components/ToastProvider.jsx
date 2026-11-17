/**
 * Toast host (T08, NFR005): renders one short confirmation at a time in a polite live region,
 * so screen-reader users hear "Scored", "Deleted" and "Exported" without losing focus. It
 * hides itself after a few seconds and sits above the bottom navigation on small screens.
 */
import { CheckCircleOutline } from '@mui/icons-material';
import { Alert, Snackbar } from '@mui/material';
import { useCallback, useMemo, useState } from 'react';

import { ToastContext } from '../hooks/useToast.js';
import { LAYOUT } from '../theme/tokens.js';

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
  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Snackbar
        key={toast?.key}
        open={Boolean(toast)}
        autoHideDuration={SHOW_MS}
        onClose={(_e, reason) => reason !== 'clickaway' && setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: LAYOUT.bottomNavHeight + 12, md: 24 } }}
      >
        <Alert
          role="status"
          aria-live="polite"
          severity={toast?.severity ?? 'success'}
          icon={toast?.severity === 'success' || !toast ? <CheckCircleOutline fontSize="inherit" /> : undefined}
          onClose={() => setToast(null)}
          sx={{ alignItems: 'center' }}
        >
          {toast?.message}
        </Alert>
      </Snackbar>
    </ToastContext.Provider>
  );
}
