/**
 * "Skip to main content" link, the first tab stop on every page (NFR005, keyboard use).
 */

/**
 * @returns {JSX.Element} A link that stays off-screen until it receives keyboard focus.
 */
export default function SkipLink() {
  return (
    <a
      href="#main"
      className="fixed -top-12 left-2 z-[60] rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:top-2"
    >
      Skip to main content
    </a>
  );
}
