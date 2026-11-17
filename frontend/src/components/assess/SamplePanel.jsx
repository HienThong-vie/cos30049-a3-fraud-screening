/**
 * Side panel of the Assess screen: progress, section navigation and the sample loader
 * (FR001). Samples are synthetic reference cases; the buttons say "expected" because the
 * model, not the label, decides the outcome.
 */
import { Box, Button, Paper, TextField, Typography } from '@mui/material';

import { T } from '../../theme/tokens.js';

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
  return (
    <Paper
      variant="outlined"
      component="aside"
      aria-label="Progress and samples"
      sx={{ p: 2, position: { lg: 'sticky' }, top: { lg: 72 }, alignSelf: 'start' }}
    >
      <Typography variant="body2" sx={{ color: T.ink2 }}>
        Fields filled <strong className="mono">{filled}/{total}</strong>
      </Typography>
      <Box component="nav" aria-label="Form sections" sx={{ display: { xs: 'none', lg: 'block' }, my: 1.5 }}>
        {nav.map((n) => (
          <Button
            key={n.id}
            onClick={() => onNav(n.id)}
            size="small"
            fullWidth
            sx={{ justifyContent: 'space-between', gap: 1, color: n.bad ? T.error.fg : T.ink2, textTransform: 'none' }}
          >
            <span>{n.title}</span>
            <span className="mono">{n.status}</span>
          </Button>
        ))}
      </Box>
      <Typography variant="subtitle2" component="h2" sx={{ mt: 1.5, mb: 1 }}>Load a sample</Typography>
      <Box sx={{ display: 'flex', gap: 1, flexDirection: { xs: 'row', lg: 'column' } }}>
        <Button variant="outlined" size="small" disabled={disabled} onClick={() => onSample('V01')} sx={{ flex: 1 }}>
          Expected below threshold
        </Button>
        <Button variant="outlined" size="small" disabled={disabled} onClick={() => onSample('V02')} sx={{ flex: 1 }}>
          Expected needs review
        </Button>
      </Box>
      <TextField
        select
        size="small"
        fullWidth
        label="More reference cases"
        value=""
        disabled={disabled}
        onChange={(e) => e.target.value && onSample(e.target.value)}
        SelectProps={{ native: true }}
        InputLabelProps={{ shrink: true }}
        sx={{ mt: 1.5 }}
      >
        <option value="">Choose…</option>
        {samples.map((s) => (
          <option key={s.id} value={s.id}>{s.id}: {s.purpose}</option>
        ))}
      </TextField>
      <Typography variant="caption" component="p" sx={{ color: T.ink3, mt: 1 }}>
        Synthetic values for testing. Nothing you enter is stored.
      </Typography>
    </Paper>
  );
}
