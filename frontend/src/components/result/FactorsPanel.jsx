/**
 * "Why this score" panel of S03 (FR005): the top factors as a list (field label, direction,
 * contribution) with an empty state. The `chartSlot` prop is where the factor chart (T11) goes.
 * Only model inputs appear here; age, income and employment are never model inputs (OOS07).
 */
import { ArrowDownward as DownIcon, ArrowUpward as UpIcon } from '@mui/icons-material';
import { Box, Paper, Typography } from '@mui/material';

import { MONO, T } from '../../theme/tokens.js';

/**
 * @param {object} props
 * @param {Array<{field: string, label: string, direction: string, contribution: number}>} props.factors Factors from the API.
 * @param {import('react').ReactNode} [props.chartSlot] Optional chart rendered above the list.
 * @returns {JSX.Element} The panel.
 */
export default function FactorsPanel({ factors, chartSlot = null }) {
  return (
    <Paper component="section" aria-labelledby="why-heading" sx={{ p: { xs: 2, sm: 2.5 }, border: `1px solid ${T.line}`, borderRadius: 2 }}>
      <Typography id="why-heading" variant="h2" component="h2">Why this score</Typography>
      {chartSlot}
      {/* One presentation only: when the chart is shown it carries the text summary and the table view. */}
      {chartSlot ? null : factors.length === 0 ? (
        <Typography variant="body2" sx={{ color: T.ink3, mt: 1 }}>No single input stood out for this application.</Typography>
      ) : (
        <Box component="ul" aria-label="Top factors" sx={{ listStyle: 'none', p: 0, m: 0, mt: 1 }}>
          {factors.map((f) => {
            const up = f.direction === 'increases';
            const Icon = up ? UpIcon : DownIcon;
            return (
              <Box
                component="li"
                key={f.field}
                sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1, borderTop: `1px solid ${T.line}`, flexWrap: 'wrap' }}
              >
                <Typography sx={{ flex: '1 1 160px', minWidth: 0 }}>{f.label}</Typography>
                <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, color: up ? T.review.fg : T.below.fg }}>
                  <Icon fontSize="small" aria-hidden />
                  <Typography component="span" variant="body2">{up ? 'Raises the score' : 'Lowers the score'}</Typography>
                </Box>
                <Typography sx={{ fontFamily: MONO, minWidth: 64, textAlign: 'right' }}>
                  {f.contribution > 0 ? '+' : ''}{Number(f.contribution).toFixed(2)}
                </Typography>
              </Box>
            );
          })}
        </Box>
      )}
      <Typography variant="body2" sx={{ color: T.ink3, mt: 1.5 }}>
        Contributions to the model output (log-odds), grouped back to the 26 inputs. Age, income and employment status are not model inputs, so they never appear here.
      </Typography>
    </Paper>
  );
}
