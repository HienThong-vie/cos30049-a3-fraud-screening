/**
 * Small caption shown only on narrow screens under a table that scrolls sideways, so the
 * hidden columns are discoverable (NFR006, UX).
 */

/**
 * @returns {JSX.Element} A caption that is hidden from 600 px up.
 */
export default function ScrollHint() {
  return <p className="mt-1 text-xs text-muted-foreground sm:hidden">Scroll sideways to see every column.</p>;
}
