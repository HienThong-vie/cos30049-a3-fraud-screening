/**
 * A titled page section (T16, shared by Data & model and About since T20): an eyebrow number, a
 * display h2 and an optional one-line intro. It rises into view the first time it is scrolled to.
 */
import Reveal from './Reveal.jsx';

/** The section: `id` is its anchor, `index` its eyebrow number, `intro` an optional line under the title. */
export default function PageSection({ id, index, title, intro, children }) {
  return (
    <Reveal as="section" id={id} aria-labelledby={`${id}-title`} className="scroll-mt-28">
      <div className="mb-6 flex flex-col gap-2 border-t pt-8">
        <p className="type-eyebrow text-muted-foreground">{String(index).padStart(2, '0')}</p>
        <h2 id={`${id}-title`} className="type-display text-3xl sm:text-4xl">{title}</h2>
        {intro && <p className="max-w-2xl leading-7 text-ink-2">{intro}</p>}
      </div>
      {children}
    </Reveal>
  );
}
