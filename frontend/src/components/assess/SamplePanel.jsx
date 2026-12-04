/**
 * Side panel of the Assess screen: progress, section navigation and the sample loader
 * (FR001). Samples are synthetic reference cases; the buttons say "expected" because the
 * model, not the label, decides the outcome.
 */
import { ClipboardList } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Button } from '../ui/button.jsx';
import { Field, FieldLabel } from '../ui/field.jsx';
import { NativeSelect, NativeSelectOption } from '../ui/native-select.jsx';
import { Separator } from '../ui/separator.jsx';

/**
 * @param {object} props
 * @param {number} props.filled Fields answered.
 * @param {number} props.total Total fields.
 * @param {Array<{id: string, title: string, status: string, bad: boolean}>} props.nav Section links.
 * @param {(id: string) => void} props.onNav Open and scroll to a section.
 * @param {Array<{id: string, purpose: string}>} props.samples Reference cases for the select.
 * @param {(id: string) => void} props.onSample Load a sample by id.
 * @param {boolean} props.disabled Disable while a request runs.
 * @returns {JSX.Element} The panel.
 */
export default function SamplePanel({ filled, total, nav, onNav, samples, onSample, disabled }) {
  const pct = total ? Math.round((filled / total) * 100) : 0;
  return (
    <aside
      aria-label="Progress and samples"
      className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-xs md:sticky md:top-[calc(var(--topbar-h)+1rem)]"
    >
      <div className="flex flex-col gap-1.5">
        <p className="flex items-baseline justify-between text-ui text-ink-2">
          Fields filled <strong className="font-mono font-medium text-foreground">{filled}/{total}</strong>
        </p>
        {/* Decorative bar; the figure above carries the value. */}
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <nav aria-label="Form sections" className="hidden flex-col md:flex">
        {nav.map((n) => (
          <Button
            key={n.id}
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onNav(n.id)}
            className={cn('justify-between font-normal', n.bad && 'text-error-fg')}
          >
            <span className="truncate">{n.title}</span>
            <span className="font-mono text-xs">{n.status}</span>
          </Button>
        ))}
      </nav>
      <Separator />
      <div className="flex flex-col gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <ClipboardList aria-hidden className="size-4 text-primary" />
          Load a sample
        </h2>
        <div className="flex flex-wrap gap-2 md:flex-col">
          <Button variant="outline" size="sm" disabled={disabled} onClick={() => onSample('V01')} className="flex-1">
            Expected below threshold
          </Button>
          <Button variant="outline" size="sm" disabled={disabled} onClick={() => onSample('V02')} className="flex-1">
            Expected needs review
          </Button>
        </div>
        <Field className="mt-1">
          <FieldLabel htmlFor="sample-select" className="text-xs text-ink-2">More reference cases</FieldLabel>
          <NativeSelect
            id="sample-select"
            size="sm"
            value=""
            disabled={disabled}
            onChange={(e) => e.target.value && onSample(e.target.value)}
          >
            <NativeSelectOption value="">Choose…</NativeSelectOption>
            {samples.map((s) => (
              <NativeSelectOption key={s.id} value={s.id}>{s.id}: {s.purpose}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <p className="text-xs text-muted-foreground">Synthetic values for testing. Nothing you enter is stored.</p>
      </div>
    </aside>
  );
}
