/**
 * "Start from an example" block at the top of the form (FR001, T16). Three plain-language
 * examples fill every field in one click, so nobody has to invent 26 values; the other synthetic
 * reference cases stay one select away. Values can be changed after loading. Nothing is stored.
 */
import { cn } from '@/lib/utils';
import { EXAMPLES } from '../../data/examples.js';
import { Field, FieldLabel } from '../ui/field.jsx';
import { NativeSelect, NativeSelectOption } from '../ui/native-select.jsx';

/**
 * @param {object} props
 * @param {Array<{id: string, purpose: string}>} props.samples All reference cases, for the select.
 * @param {(id: string) => void} props.onSample Load a sample by id.
 * @param {string|null} props.loaded Id of the sample loaded last, shown as selected.
 * @param {boolean} props.disabled Disable while a request runs.
 * @returns {JSX.Element} The block.
 */
export default function ExampleBar({ samples, onSample, loaded, disabled }) {
  return (
    <section aria-labelledby="examples-heading" className="flex flex-col gap-4 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="examples-heading" className="text-base font-semibold tracking-[-0.01em]">Start from an example</h2>
        <p className="text-ui text-muted-foreground">Fills all 26 fields with synthetic values you can then change.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {EXAMPLES.map((ex) => {
          const active = loaded === ex.id;
          return (
            <button
              key={ex.id}
              type="button"
              onClick={() => onSample(ex.id)}
              disabled={disabled}
              aria-pressed={active}
              className={cn(
                'flex flex-col items-start gap-0.5 rounded-xl border px-4 py-3 text-left transition-[border-color,background-color,transform] duration-200 active:scale-[0.99] disabled:opacity-50',
                active ? 'border-foreground bg-background' : 'border-line-strong hover:border-input hover:bg-background',
              )}
            >
              <span className="font-medium">{ex.title}</span>
              <span className="text-xs text-muted-foreground">{ex.tag}</span>
            </button>
          );
        })}
      </div>
      <Field className="max-w-md">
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
    </section>
  );
}
