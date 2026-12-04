/**
 * Error summary shown after a failed submit (FR002, FR010, NFR005). Each item links to its
 * field; the box receives focus so keyboard and screen-reader users land on it first.
 */
import { CircleAlert } from '@/components/icons.js';
import { forwardRef } from 'react';

import { Alert, AlertDescription, AlertTitle } from '../ui/alert.jsx';

/**
 * Summary box listing every problem with a link to its field. `items` are `{name, text}` (name null
 * for general messages); `onJump(name)` focuses a field; `role` is "alert", or "note" for the S05 example.
 */
const ErrorSummary = forwardRef(function ErrorSummary({ title, items, onJump, role = 'alert' }, ref) {
  return (
    <Alert ref={ref} tabIndex={-1} role={role} variant="destructive" className="mb-4 outline-none">
      <CircleAlert aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <ul className="flex list-disc flex-col gap-0.5 pl-4">
          {items.map((it, i) => (
            <li key={`${it.name}-${i}`}>
              {it.name ? (
                <a
                  href={`#field-${it.name}`}
                  className="inline-block py-0.5 text-error-fg underline underline-offset-2 hover:decoration-2"
                  onClick={(e) => { e.preventDefault(); onJump(it.name); }}
                >
                  {it.text}
                </a>
              ) : it.text}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
});

export default ErrorSummary;
