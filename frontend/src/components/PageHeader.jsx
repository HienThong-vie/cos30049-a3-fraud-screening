/**
 * Page header: the single h1 of each screen, an optional eyebrow line and a one-paragraph
 * description, with actions on the right. The h1 takes focus on route change (see AppShell),
 * so it has tabIndex -1 (NFR005).
 */

/**
 * @param {object} props
 * @param {import('react').ReactNode} props.title Page title (h1).
 * @param {string} [props.eyebrow] Short context line above the title.
 * @param {string} [props.description] Short description under the title.
 * @param {import('react').ReactNode} [props.action] Optional actions, e.g. a primary button.
 * @returns {JSX.Element} The header.
 */
export default function PageHeader({ title, eyebrow, description, action }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 max-w-3xl flex-[1_1_320px] flex-col gap-2">
        {eyebrow && (
          <p className="font-mono text-2xs font-medium uppercase tracking-[0.08em] text-muted-foreground">{eyebrow}</p>
        )}
        <h1 tabIndex={-1} className="text-3xl leading-tight font-semibold tracking-[-0.035em] outline-none sm:text-4xl">
          {title}
        </h1>
        {description && <p className="text-body text-ink-2">{description}</p>}
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </header>
  );
}
