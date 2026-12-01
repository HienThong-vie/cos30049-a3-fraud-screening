/**
 * Floating "Ask the assistant" bar (T16). It sits at the bottom of the window on wide screens so
 * the assistant is one click (or the "/" key) away from any page, and opens the assistant drawer
 * over the current page. Phones reach the assistant from the bottom nav instead.
 */
import { Sparkle } from './icons.js';

/**
 * @param {{onOpen: () => void, modelReady: boolean}} props Open handler and whether FraudLM is ready.
 * @returns {JSX.Element} The bar.
 */
export default function AskBar({ onOpen, modelReady }) {
  return (
    // Slides up into place each time it appears (a page change or a closed drawer), T17.
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex animate-in justify-center px-4 duration-500 ease-glide fade-in-0 slide-in-from-bottom-4">
      <button
        type="button"
        onClick={onOpen}
        aria-keyshortcuts="/"
        className="group pointer-events-auto flex h-12 w-full max-w-[34rem] items-center gap-3 rounded-xl border border-line-strong bg-card/95 pr-2 pl-4 text-left text-[0.9375rem] text-muted-foreground shadow-[0_10px_30px_-12px_rgba(26,25,23,0.18)] backdrop-blur-md transition-[border-color,transform] duration-200 hover:border-input active:scale-[0.99]"
      >
        <Sparkle aria-hidden weight="fill" className="size-4 shrink-0 text-review" />
        {/* The space sits between the spans, not inside one, so the accessible name keeps it. */}
        <span className="flex-1 truncate">
          <span className="text-foreground">Ask the assistant</span>{' '}
          <span className="max-sm:hidden">about fraud, the model or a result</span>
        </span>
        {modelReady && <span className="type-eyebrow rounded-sm bg-muted px-1.5 py-0.5 text-ink-2 max-sm:hidden">FraudLM</span>}
        <kbd aria-hidden className="rounded-md border border-line-strong bg-background px-2 py-0.5 font-mono text-xs text-ink-2">/</kbd>
      </button>
    </div>
  );
}
