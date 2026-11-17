/**
 * Review-budget switch of S03 (FR005). Changing it re-scores the same draft through the API,
 * so the label always comes from the service (Q11).
 */
import { Box, FormControlLabel, FormLabel, Radio, RadioGroup, Typography } from '@mui/material';

import { T } from '../../theme/tokens.js';

/** Why: MUI draws an unchecked radio in a pale grey that looks disabled; use the body ink instead. */
const RADIO_SX = { color: T.ink2, '&.Mui-checked': { color: T.primary } };

/**
 * @param {object} props
 * @param {number} props.value Current budget (0.05 or 0.01).
 * @param {(b: number) => void} props.onChange Called with the new budget.
 * @param {boolean} props.busy True while a re-score runs; the switch is disabled.
 * @param {boolean} props.unavailable True when no draft is in memory, so re-scoring is impossible.
 * @returns {JSX.Element} The radio group.
 */
export default function BudgetSwitch({ value, onChange, busy, unavailable }) {
  return (
    <Box component="fieldset" sx={{ border: 0, p: 0, m: 0, mt: 2 }}>
      <FormLabel component="legend" sx={{ color: T.ink, fontWeight: 500 }}>Review budget</FormLabel>
      <RadioGroup row value={String(value)} onChange={(e) => onChange(Number(e.target.value))}>
        <FormControlLabel value="0.05" disabled={busy || unavailable} control={<Radio sx={RADIO_SX} />} label="5% FPR" />
        <FormControlLabel value="0.01" disabled={busy || unavailable} control={<Radio sx={RADIO_SX} />} label="1% FPR" />
      </RadioGroup>
      <Typography variant="body2" role="status" sx={{ color: T.ink3 }}>
        {busy && 'Updating…'}
        {!busy && unavailable && 'To change the budget, edit and resubmit the application.'}
        {!busy && !unavailable && 'Re-scores the same entries. The re-score is not added to history.'}
      </Typography>
    </Box>
  );
}
