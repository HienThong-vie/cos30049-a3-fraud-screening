/**
 * One collapsible form section (FR001, NFR006). Shows the section title, a "done/total" or
 * "n to fix" status in text, and a two-column grid of fields that collapses to one at 360 px.
 */
import { ExpandMoreOutlined as ExpandMoreIcon } from '@mui/icons-material';
import { Accordion, AccordionDetails, AccordionSummary, Box, Typography } from '@mui/material';

import { T } from '../../theme/tokens.js';
import FieldControl from './FieldControl.jsx';

/**
 * @param {object} props
 * @param {{id: string, title: string, description?: string}} props.section Section from the schema.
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
  section, fields, expanded, onToggle, values, notRecorded, errors, done, disabled, handlers,
}) {
  const errorCount = fields.filter((f) => errors[f.name]).length;
  const status = errorCount ? `${errorCount} to fix` : `${done}/${fields.length}`;
  return (
    <Accordion
      id={`section-${section.id}`}
      expanded={expanded}
      onChange={(_, open) => onToggle(open)}
      disableGutters
      variant="outlined"
      slotProps={{ transition: { unmountOnExit: false } }}
      sx={{ '&:before': { display: 'none' }, mb: 1.5 }}
    >
      <AccordionSummary
        expandIcon={<ExpandMoreIcon />}
        aria-controls={`section-${section.id}-body`}
        id={`section-${section.id}-header`}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', width: '100%', pr: 1, gap: 2 }}>
          <Typography variant="h3" component="h2" sx={{ fontSize: '1rem' }}>{section.title}</Typography>
          <Typography
            variant="body2"
            className="mono"
            sx={{ color: errorCount ? T.error.fg : T.ink3, fontWeight: errorCount ? 600 : 400 }}
          >
            {status}
          </Typography>
        </Box>
      </AccordionSummary>
      <AccordionDetails id={`section-${section.id}-body`}>
        {section.description && (
          <Typography variant="body2" sx={{ color: T.ink3, mb: 2 }}>{section.description}</Typography>
        )}
        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}>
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
        </Box>
      </AccordionDetails>
    </Accordion>
  );
}
