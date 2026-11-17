/**
 * One schema-driven input (FR001, FR002, NFR005). Renders a number, whole-number, category or
 * yes/no control with a visible label, help text, range text and an optional "Not recorded"
 * checkbox that sends null. Serves D3: nothing about a field is hard-coded here.
 */
import { Checkbox } from '../ui/checkbox.jsx';
import {
  Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet,
} from '../ui/field.jsx';
import { Input } from '../ui/input.jsx';
import { NativeSelect, NativeSelectOption } from '../ui/native-select.jsx';
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group.jsx';
import { rangeText } from '../../utils/validation.js';

/**
 * Build the always-visible helper line: the field help plus the allowed range.
 *
 * @param {object} field Schema field.
 * @returns {string} Helper text (may be empty).
 */
function helperLine(field) {
  const parts = [];
  if (field.help) parts.push(field.help);
  if (field.kind === 'number') parts.push(`${rangeText(field)}.`);
  if (field.kind === 'int') parts.push(`${rangeText(field)}, whole numbers.`);
  return parts.join(' ');
}

/**
 * @param {object} props
 * @param {object} props.field Schema field.
 * @param {string} props.value Raw value as text.
 * @param {boolean} props.notRecorded True when "Not recorded" is ticked.
 * @param {string|undefined} props.error Message to show, if any.
 * @param {boolean} props.disabled Disable while a request runs.
 * @param {(name: string, raw: string) => void} props.onChange Value change handler.
 * @param {(name: string) => void} props.onBlur Blur handler (validates).
 * @param {(name: string, checked: boolean) => void} props.onNotRecorded Checkbox handler.
 * @returns {JSX.Element} The control.
 */
export default function FieldControl({
  field, value, notRecorded, error, disabled, onChange, onBlur, onNotRecorded,
}) {
  const id = `field-${field.name}`;
  const helpId = `${id}-help`;
  const errId = `${id}-error`;
  const help = helperLine(field);
  const describedBy = [help ? helpId : null, error ? errId : null].filter(Boolean).join(' ') || undefined;
  const locked = field.nullable && notRecorded;
  const invalid = Boolean(error);

  const notes = (
    <>
      {field.nullable && (
        <Field orientation="horizontal" data-disabled={disabled || undefined} className="gap-2">
          <Checkbox
            id={`${id}-nr`}
            checked={!!notRecorded}
            disabled={disabled}
            onCheckedChange={(checked) => onNotRecorded(field.name, checked === true)}
            aria-label={`${field.label}: not recorded`}
          />
          <FieldLabel htmlFor={`${id}-nr`} className="text-ui font-normal text-ink-2">Not recorded</FieldLabel>
        </Field>
      )}
      {help && <FieldDescription id={helpId}>{help}</FieldDescription>}
      {error && (
        // role off: the error summary is the one alert; inline messages are read through aria-describedby.
        <FieldError id={errId} role={undefined}>
          <span aria-hidden="true">Error: </span>{error}
        </FieldError>
      )}
    </>
  );

  if (field.kind === 'binary') {
    return (
      <FieldSet data-invalid={invalid || undefined} className="min-w-0 gap-1.5">
        <FieldLegend variant="label" className="mb-0.5 text-ui">{field.label}</FieldLegend>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={value ?? ''}
          // Why ignore "": a single toggle group lets the pressed item be un-pressed; a yes/no
          // answer behaves like a radio group instead, so a choice can be changed but not cleared.
          onValueChange={(v) => { if (v) onChange(field.name, v); }}
          onBlur={() => onBlur(field.name)}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          aria-label={field.label}
        >
          {field.options.map((o, i) => (
            <ToggleGroupItem
              key={String(o.value)}
              value={String(o.value)}
              // The first option carries the field id so the error summary can focus it.
              id={i === 0 ? id : undefined}
              className="min-w-16"
            >
              {o.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {notes}
      </FieldSet>
    );
  }

  return (
    <Field data-invalid={invalid || undefined} className="min-w-0">
      <FieldLabel htmlFor={id} className="text-ui">{field.label}</FieldLabel>
      {field.kind === 'category' ? (
        <NativeSelect
          id={id}
          value={value ?? ''}
          onChange={(e) => onChange(field.name, e.target.value)}
          onBlur={() => onBlur(field.name)}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        >
          <NativeSelectOption value="">Select…</NativeSelectOption>
          {field.options.map((o) => (
            <NativeSelectOption key={String(o.value)} value={String(o.value)}>{o.label}</NativeSelectOption>
          ))}
        </NativeSelect>
      ) : (
        <Input
          id={id}
          value={locked ? '' : value ?? ''}
          placeholder={locked ? 'Not recorded' : undefined}
          onChange={(e) => onChange(field.name, e.target.value)}
          onBlur={() => onBlur(field.name)}
          disabled={disabled || locked}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          // Plain text input (not type=number) so our own rules, not the browser's, decide validity;
          // decimals off the step grid are valid, matching the server.
          inputMode={field.kind === 'int' ? 'numeric' : 'decimal'}
          autoComplete="off"
          className="font-mono"
        />
      )}
      {notes}
    </Field>
  );
}
