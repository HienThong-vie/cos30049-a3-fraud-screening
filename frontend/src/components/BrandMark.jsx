/**
 * The product mark (T16): an ink tile with a white "review line" and an ochre point above it,
 * the same picture the result page draws: a score crossing the review threshold. Decorative;
 * the product name is always written next to it.
 */

/**
 * @param {{className?: string}} props Size and spacing classes.
 * @returns {JSX.Element} The mark as inline SVG.
 */
export default function BrandMark({ className = 'size-7' }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden focusable="false" className={className}>
      <rect width="28" height="28" rx="7" fill="var(--foreground)" />
      <rect x="6" y="16" width="16" height="1.6" rx="0.8" fill="var(--background)" />
      <circle cx="17.5" cy="10.5" r="2.6" fill="var(--review-border)" />
    </svg>
  );
}
