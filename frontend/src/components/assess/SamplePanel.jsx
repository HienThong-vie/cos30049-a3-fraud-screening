/**
 * Side panel of the form (FR001, T16): overall progress and the five sections with their status,
 * each a button that opens and scrolls to its section. Sticky on wide screens so the analyst
 * always sees what is left; hidden on phones, where the sections themselves show their status.
 */
import { cn } from '@/lib/utils';
import { CircleCheck } from '../icons.js';

/**
 * @param {object} props
 * @param {number} props.filled Fields answered.
 * @param {number} props.total Total fields.
 * @param {Array<{id: string, title: string, status: string, bad: boolean, complete: boolean}>} props.nav Section links.
 * @param {(id: string) => void} props.onNav Open and scroll to a section.
 * @returns {JSX.Element} The panel.
 */
export default function SamplePanel({ filled, total, nav, onNav }) {
  const pct = total ? Math.round((filled / total) * 100) : 0;
  return (
    <aside
      aria-label="Progress"
      className="flex flex-col gap-5 lg:sticky lg:top-[calc(var(--topbar-h)+1.5rem)]"
    >
      <div className="flex flex-col gap-2">
        <p className="flex items-baseline justify-between text-ui text-ink-2">
          Fields filled <strong className="font-mono font-medium text-foreground">{filled}/{total}</strong>
        </p>
        {/* Decorative bar; the figure above carries the value. */}
        <div aria-hidden className="h-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-foreground transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <nav aria-label="Form sections" className="hidden flex-col border-l lg:flex">
        {nav.map((n, i) => (
          <button
            key={n.id}
            type="button"
            onClick={() => onNav(n.id)}
            className={cn(
              '-ml-px flex items-center gap-2.5 border-l-2 border-transparent py-2 pr-2 pl-4 text-left text-ui transition-colors hover:border-line-strong hover:text-foreground',
              n.bad ? 'text-error-fg' : 'text-ink-2',
            )}
          >
            <span aria-hidden className="font-mono text-2xs text-muted-foreground">{String(i + 1).padStart(2, '0')}</span>
            <span className="flex-1 truncate">{n.title}</span>
            {n.complete ? (
              <>
                <CircleCheck aria-hidden weight="fill" className="size-4 text-foreground" />
                <span className="sr-only">complete</span>
              </>
            ) : <span className="font-mono text-xs">{n.status}</span>}
          </button>
        ))}
      </nav>
    </aside>
  );
}
