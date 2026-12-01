/**
 * Page header (T16): the single h1 of each screen in the display serif, an optional eyebrow and
 * a one-paragraph description, with actions on the right. The h1 takes focus on route change
 * (see AppShell), so it has tabIndex -1 (NFR005).
 */

/**
 * @param {object} props
 * @param {string} props.title Page title (h1).
 * @param {string} [props.eyebrow] Small label above the title.
 * @param {import('react').ReactNode} [props.description] One paragraph under the title.
 * @param {import('react').ReactNode} [props.action] Buttons on the right.
 * @returns {JSX.Element} The header.
 */
export default function PageHeader({ title, eyebrow, description, action }) {
  return (
    <header className="animate-rise mb-10 flex flex-wrap items-end justify-between gap-x-8 gap-y-5 pt-4 sm:pt-8">
      <div className="flex min-w-0 max-w-3xl flex-[1_1_320px] flex-col gap-3">
        {eyebrow && <p className="type-eyebrow text-muted-foreground">{eyebrow}</p>}
        <h1 tabIndex={-1} className="type-display text-[2.5rem] outline-none sm:text-[3.25rem]">
          {title}
        </h1>
        {description && <p className="max-w-2xl text-base leading-7 text-ink-2">{description}</p>}
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </header>
  );
}
