/**
 * One collapsible form section (FR001, NFR006, T16). A flat row inside the form panel: number,
 * title and description, a "done/total" or "n to fix" status in text, and a plus/minus toggle;
 * the body is a two-column grid of fields that collapses to one at 360 px.
 */
import { CircleCheck, Minus, Plus } from '@/components/icons.js';

import { cn } from '@/lib/utils';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible.jsx';
import { FieldGroup } from '../ui/field.jsx';
import FieldControl from './FieldControl.jsx';

/**
 * @param {object} props
 * @param {{id: string, title: string, description?: string}} props.section Section from the schema.
 * @param {number} props.index Position of the section, shown as "01", "02"…
 * @param {object[]} props.fields Fields in this section.
 * @param {boolean} props.expanded Whether the section is open.
 * @param {(open: boolean) => void} props.onToggle Open/close handler.
 * @param {Record<string, string>} props.values Raw values.
 * @param {Record<string, boolean>} props.notRecorded Not-recorded flags.
 * @param {Record<string, string>} props.errors Messages by field name (client and server merged).
 * @param {number} props.done Fields answered in this section.
 * @param {boolean} props.disabled Disable inputs while a request runs.
 * @param {object} props.handlers onChange, onBlur, onNotRecorded.
 * @returns {JSX.Element} The section.
 */
export default function SectionAccordion({
  section, index, fields, expanded, onToggle, values, notRecorded, errors, done, disabled, handlers,
}) {
  const errorCount = fields.filter((f) => errors[f.name]).length;
  const status = errorCount ? `${errorCount} to fix` : `${done}/${fields.length}`;
  const complete = !errorCount && done === fields.length;
  return (
    <Collapsible
      id={`section-${section.id}`}
      open={expanded}
      onOpenChange={onToggle}
      className={cn('scroll-mt-24 border-t first:border-t-0', errorCount > 0 && 'bg-error-bg/40')}
    >
      <CollapsibleTrigger
        id={`section-${section.id}-header`}
        aria-controls={`section-${section.id}-body`}
        className="group flex w-full items-start gap-4 px-5 py-5 text-left transition-colors hover:bg-background focus-visible:-outline-offset-2 sm:px-7"
      >
        <span aria-hidden className="type-display w-7 shrink-0 text-2xl leading-7 text-muted-foreground">{index + 1}</span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="text-base leading-7 font-semibold tracking-[-0.01em]">{section.title}</h2>
          {section.description && <span className="text-ui text-muted-foreground">{section.description}</span>}
        </span>
        <span
          className={cn(
            'mt-1 flex items-center gap-1.5 font-mono text-ui whitespace-nowrap tabular-nums',
            errorCount ? 'font-semibold text-error-fg' : complete ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          {complete && <CircleCheck aria-hidden weight="fill" className="size-4" />}
          {status}
        </span>
        <span aria-hidden className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border border-line-strong text-ink-2 transition-transform duration-300 ease-glide group-data-[state=open]:rotate-180">
          <Plus className="size-3.5 group-data-[state=open]:hidden" />
          <Minus className="hidden size-3.5 group-data-[state=open]:block" />
        </span>
      </CollapsibleTrigger>
      {/* forceMount keeps closed sections in the DOM so the error summary can find every field.
          Why the class: with forceMount Radix never sets `hidden`, so a closed section is hidden here.
          Opening switches it from hidden to shown, which plays the short fade-down (T17). */}
      <CollapsibleContent
        forceMount
        id={`section-${section.id}-body`}
        className="px-5 pt-1 pb-7 data-[state=closed]:hidden data-[state=open]:animate-in data-[state=open]:duration-300 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-1 sm:pr-7 sm:pl-[4.75rem]"
      >
        <FieldGroup className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
          {fields.map((f) => (
            <FieldControl
              key={f.name}
              field={f}
              value={values[f.name] ?? ''}
              notRecorded={!!notRecorded[f.name]}
              error={errors[f.name]}
              disabled={disabled}
              {...handlers}
            />
          ))}
        </FieldGroup>
      </CollapsibleContent>
    </Collapsible>
  );
}
