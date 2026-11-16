/**
 * Error summary shown after a failed submit (FR002, FR010, NFR005). Each item links to its
 * field; the box receives focus so keyboard and screen-reader users land on it first.
 */
import { ErrorOutlineOutlined as ErrorOutlineIcon } from '@mui/icons-material';
import { Alert, AlertTitle, Link } from '@mui/material';
import { forwardRef } from 'react';

/**
 * Summary box listing every problem with a link to its field.
 *
 * @param {object} props
 * @param {string} props.title Summary heading, e.g. "Fix 3 fields before you submit".
 * @param {Array<{name: string|null, text: string}>} props.items Messages; `name` is the field to focus (null for general).
 * @param {(name: string) => void} props.onJump Called with a field name when its link is used.
 * @param {import('react').Ref<HTMLElement>} ref Ref used to move focus here.
 * @returns {JSX.Element} The summary.
 */
const ErrorSummary = forwardRef(function ErrorSummary({ title, items, onJump }, ref) {
  return (
    <Alert
      ref={ref}
      tabIndex={-1}
      severity="error"
      icon={<ErrorOutlineIcon />}
      role="alert"
      sx={{ mb: 2, outline: 'none', '&:focus-visible': { outline: '2px solid currentColor' } }}
    >
      <AlertTitle>{title}</AlertTitle>
      <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
        {items.map((it, i) => (
          <li key={`${it.name}-${i}`}>
            {it.name ? (
              <Link
                href={`#field-${it.name}`}
                color="inherit"
                onClick={(e) => { e.preventDefault(); onJump(it.name); }}
              >
                {it.text}
              </Link>
            ) : it.text}
          </li>
        ))}
      </ul>
    </Alert>
  );
});

export default ErrorSummary;
