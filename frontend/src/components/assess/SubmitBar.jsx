/**
 * Bottom bar of the Assess form: the review-budget choice, the submit button with its busy
 * status, and Clear form (FR003, FR010). Submit is disabled while the request runs.
 */
import { Box, Button, CircularProgress, FormControlLabel, FormLabel, Radio, RadioGroup, Typography } from '@mui/material';

import { T } from '../../theme/tokens.js';

/**
 * @param {object} props
 * @param {number} props.budget Current FPR budget (0.05 or 0.01).
 * @param {(b: number) => void} props.onBudget Budget change handler.
 * @param {boolean} props.submitting True while the request runs.
 * @param {boolean} props.slow True once the request has run longer than 3 s.
 * @param {() => void} props.onClear Clear the form.
 * @returns {JSX.Element} The bar.
 */
export default function SubmitBar({ budget, onBudget, submitting, slow, onClear }) {
  let status = 'The result supports your review. You make the final decision.';
  if (submitting) status = slow ? 'Still working. The service is slower than usual…' : 'Scoring… usually under 3 seconds.';
  return (
    <Box sx={{ mt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
        <FormLabel component="legend" sx={{ color: T.ink, fontWeight: 500 }}>Review budget</FormLabel>
        <RadioGroup row value={String(budget)} onChange={(e) => onBudget(Number(e.target.value))}>
          <FormControlLabel value="0.05" disabled={submitting} control={<Radio />} label="5% FPR budget (default)" />
          <FormControlLabel value="0.01" disabled={submitting} control={<Radio />} label="1% FPR budget" />
        </RadioGroup>
      </Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
        <Button
          type="submit"
          variant="contained"
          disabled={submitting}
          startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : null}
        >
          {submitting ? 'Scoring…' : 'Get model score'}
        </Button>
        <Button type="button" variant="text" onClick={onClear} disabled={submitting}>Clear form</Button>
        <Typography variant="body2" role="status" sx={{ color: T.ink3, flex: '1 1 240px' }}>{status}</Typography>
      </Box>
    </Box>
  );
}
