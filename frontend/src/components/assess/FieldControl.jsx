/**
 * One schema-driven input (FR001, FR002, NFR005). Renders a number, whole-number, category or
 * yes/no control with a visible label, help text, range text and an optional "Not recorded"
 * checkbox that sends null. Serves D3: nothing about a field is hard-coded here.
 */
import {
  Box, Checkbox, FormControl, FormControlLabel, FormHelperText, FormLabel,
  Radio, RadioGroup, TextField, Typography,
} from '@mui/material';

import { T } from '../../theme/tokens.js';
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

  let control;
  if (field.kind === 'binary') {
    control = (
      <FormControl component="fieldset" error={!!error} disabled={disabled} fullWidth>
        <FormLabel component="legend" sx={{ color: T.ink, fontWeight: 500, mb: 0.5 }}>{field.label}</FormLabel>
        <RadioGroup
          row
          name={field.name}
          value={value ?? ''}
          onChange={(e) => onChange(field.name, e.target.value)}
          onBlur={() => onBlur(field.name)}
          aria-describedby={describedBy}
        >
          {field.options.map((o, i) => (
            <FormControlLabel
              key={o.value}
              value={String(o.value)}
              label={o.label}
              // The first radio carries the field id so the error summary can focus it.
              control={<Radio inputProps={i === 0 ? { id } : undefined} />}
            />
          ))}
        </RadioGroup>
      </FormControl>
    );
  } else if (field.kind === 'category') {
    control = (
      <TextField
        select
        id={id}
        label={field.label}
        value={value ?? ''}
        onChange={(e) => onChange(field.name, e.target.value)}
        onBlur={() => onBlur(field.name)}
        error={!!error}
        disabled={disabled}
        fullWidth
        SelectProps={{ native: true }}
        InputLabelProps={{ shrink: true }}
        inputProps={{ 'aria-describedby': describedBy }}
      >
        <option value="">Select…</option>
        {field.options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>{o.label}</option>
        ))}
      </TextField>
    );
  } else {
    control = (
      <TextField
        id={id}
        label={field.label}
        value={locked ? '' : value ?? ''}
        placeholder={locked ? 'Not recorded' : undefined}
        onChange={(e) => onChange(field.name, e.target.value)}
        onBlur={() => onBlur(field.name)}
        error={!!error}
        disabled={disabled || locked}
        fullWidth
        InputLabelProps={{ shrink: true }}
        // Plain text input (not type=number) so our own rules, not the browser's, decide validity;
        // decimals off the step grid are valid, matching the server.
        inputProps={{
          inputMode: field.kind === 'int' ? 'numeric' : 'decimal',
          'aria-describedby': describedBy,
        }}
      />
    );
  }

  return (
    <Box>
      {control}
      {field.nullable && (
        <FormControlLabel
          sx={{ display: 'flex', mt: 0.25 }}
          control={(
            <Checkbox
              size="small"
              checked={!!notRecorded}
              disabled={disabled}
              onChange={(e) => onNotRecorded(field.name, e.target.checked)}
              inputProps={{ 'aria-label': `${field.label}: not recorded` }}
            />
          )}
          label="Not recorded"
          slotProps={{ typography: { variant: 'body2' } }}
        />
      )}
      {help && (
        <Typography id={helpId} variant="caption" component="p" sx={{ color: T.ink3 }}>
          {help}
        </Typography>
      )}
      {error && (
        <FormHelperText id={errId} error sx={{ mx: 0 }}>
          <span aria-hidden="true">Error: </span>{error}
        </FormHelperText>
      )}
    </Box>
  );
}
