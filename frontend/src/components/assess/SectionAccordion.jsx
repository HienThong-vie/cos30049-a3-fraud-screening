/**
 * One collapsible form section (FR001, NFR006). Shows the section title, a "done/total" or
 * "n to fix" status in text, and a two-column grid of fields that collapses to one at 360 px.
 */
import { ChevronDown } from 'lucide-react';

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
      className={cn('rounded-lg border bg-card', errorCount > 0 && 'border-error-border')}
    >
      <CollapsibleTrigger
        id={`section-${section.id}-header`}
        aria-controls={`section-${section.id}-body`}
        className="group flex min-h-13 w-full items-center gap-3 rounded-lg px-4 text-left hover:bg-background"
      >
        <span aria-hidden className="font-mono text-2xs text-muted-foreground">{String(index + 1).padStart(2, '0')}</span>
        <h2 className="flex-1 text-sm font-semibold">{section.title}</h2>
        <span
          className={cn(
            'font-mono text-ui tabular-nums',
            errorCount ? 'font-semibold text-error-fg' : complete ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          {status}
        </span>
        <ChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      {/* forceMount keeps closed sections in the DOM (hidden), so the error summary can find every field. */}
      <CollapsibleContent forceMount id={`section-${section.id}-body`} className="border-t px-4 pt-3 pb-4">
        {section.description && <p className="mb-4 max-w-prose text-ui text-muted-foreground">{section.description}</p>}
        <FieldGroup className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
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
