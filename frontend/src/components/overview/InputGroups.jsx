/**
 * "Input groups" strip of S01 (FR006, OOS07): the schema sections with their field counts, and
 * the note that age, income and employment status are not model inputs. From GET /api/schema.
 */
import { Box, Paper, Skeleton, Typography } from '@mui/material';

import { T } from '../../theme/tokens.js';
import ErrorNotice from '../ErrorNotice.jsx';

/**
 * @param {object} props
 * @param {'loading'|'ready'|'error'} props.status Schema request state.
 * @param {object|null} props.schema GET /api/schema body.
 * @param {object|null} props.error Normalised error.
 * @param {() => void} props.onRetry Reloads the schema.
 * @returns {JSX.Element} The section.
 */
export default function InputGroups({ status, schema, error, onRetry }) {
  let body;
  if (status === 'loading') body = <Skeleton variant="rounded" height={96} aria-label="Loading input groups" />;
  else if (status === 'error') body = <ErrorNotice error={error} what="load the input groups" onRetry={onRetry} />;
  else {
    body = (
      <Box
        component="ul"
        sx={{
          listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 1.5,
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(5, minmax(0, 1fr))' },
        }}
      >
        {schema.sections.map((s) => {
          const count = schema.fields.filter((f) => f.section === s.id).length;
          return (
            <Box component="li" key={s.id} sx={{ p: 1.5, border: `1px solid ${T.line}`, borderRadius: 1.5 }}>
              <Typography variant="h3" component="h3">{s.title}</Typography>
              <Typography variant="caption" sx={{ color: T.ink3, display: 'block' }}>{count} {count === 1 ? 'input' : 'inputs'}</Typography>
              <Typography variant="body2" sx={{ color: T.ink2, mt: 0.5 }}>{s.description}</Typography>
            </Box>
          );
        })}
      </Box>
    );
  }
  return (
    <Paper component="section" aria-labelledby="inputs-heading" sx={{ p: { xs: 2, sm: 2.5 }, border: `1px solid ${T.line}`, borderRadius: 2 }}>
      <Typography id="inputs-heading" variant="h2" component="h2" sx={{ mb: 1 }}>Input groups</Typography>
      {body}
      <Typography variant="body2" sx={{ color: T.ink3, mt: 1.5 }}>
        Age, income and employment status are not model inputs, so the form does not ask for them.
      </Typography>
    </Paper>
  );
}
