/**
 * Outcome panel of S03 (FR004, FR005): the API label with icon and text, model score,
 * review threshold, score bar and metadata. The label is shown exactly as returned; it is
 * never recomputed from the rounded numbers (decision support only, OOS03).
 */
import { FlagOutlined as FlagIcon, RemoveCircleOutline as BelowIcon } from '@mui/icons-material';
import { Box, Paper, Typography } from '@mui/material';

import { MONO, T } from '../../theme/tokens.js';

/**
 * @param {number} value A model score or threshold.
 * @returns {string} The value with 3 decimals.
 */
const fmt3 = (value) => Number(value).toFixed(3);

/**
 * @param {string} iso ISO timestamp from the API.
 * @returns {string} Local HH:mm, or the raw text when it cannot be parsed.
 */
function timeOf(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? String(iso)
    : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

/**
 * Horizontal score bar from 0 to 1 with a dashed marker at the review threshold.
 *
 * @param {{score: number, threshold: number}} props Values to draw.
 * @returns {JSX.Element} The bar.
 */
function ScoreBar({ score, threshold }) {
  const pct = (x) => `${Math.min(1, Math.max(0, x)) * 100}%`;
  return (
    <Box
      role="img"
      aria-label={`Score bar from 0 to 1. Model score ${fmt3(score)}. Review threshold ${fmt3(threshold)}.`}
      sx={{ position: 'relative', height: 12, bgcolor: T.subtle, border: `1px solid ${T.lineStrong}`, borderRadius: 1, my: 2 }}
    >
      <Box sx={{ position: 'absolute', inset: 0, width: pct(score), bgcolor: T.primary, borderRadius: 'inherit' }} />
      <Box sx={{ position: 'absolute', top: -5, bottom: -5, left: pct(threshold), width: 0, borderLeft: `2px dashed ${T.ink}` }} />
    </Box>
  );
}

/**
 * @param {object} props
 * @param {object} props.result PredictResponse from the API.
 * @param {boolean} [props.updating] Dim the figures while a budget switch runs.
 * @returns {JSX.Element} The panel.
 */
export default function OutcomePanel({ result, updating = false }) {
  const review = result.label === 'Needs review';
  const tone = review ? T.review : T.below;
  const Icon = review ? FlagIcon : BelowIcon;
  const budgetPct = Math.round(result.fpr_budget * 100);
  return (
    <Paper
      component="section"
      aria-label="Outcome"
      aria-busy={updating}
      sx={{ p: { xs: 2, sm: 2.5 }, border: `1px solid ${T.line}`, borderRadius: 2, opacity: updating ? 0.6 : 1 }}
    >
      <Box
        sx={{
          display: 'inline-flex', alignItems: 'center', gap: 1, px: 1.5, py: 0.75, borderRadius: 1,
          bgcolor: tone.bg, color: tone.fg, border: `1px solid ${tone.border}`,
        }}
      >
        <Icon fontSize="small" aria-hidden />
        <Typography component="span" sx={{ fontWeight: 600, fontSize: '1.125rem' }}>{result.label}</Typography>
      </Box>
      <Typography variant="body2" sx={{ color: T.ink3, mt: 1 }}>
        Scored {timeOf(result.scored_at)} · <span className="mono">{result.model_version}</span> · ID{' '}
        <span className="mono">{String(result.id).slice(0, 8)}</span>
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: { xs: 3, sm: 6 }, mt: 2 }}>
        <Box>
          <Typography variant="body2" sx={{ color: T.ink3 }}>Model score</Typography>
          <Typography sx={{ fontFamily: MONO, fontSize: '2rem', fontWeight: 500 }} data-testid="score">{fmt3(result.score)}</Typography>
        </Box>
        <Box>
          <Typography variant="body2" sx={{ color: T.ink3 }}>Review threshold</Typography>
          <Typography sx={{ fontFamily: MONO, fontSize: '2rem', fontWeight: 500 }} data-testid="threshold">{fmt3(result.threshold)}</Typography>
          <Typography variant="body2" sx={{ color: T.ink3 }}>{budgetPct}% FPR budget</Typography>
        </Box>
      </Box>
      <ScoreBar score={result.score} threshold={result.threshold} />
      <Typography variant="body1">
        {review
          ? 'The model score is at or above the review threshold. Check this application by hand before you decide.'
          : 'The model score is below the review threshold. That does not confirm the application is genuine: the model misses some fraud.'}
      </Typography>
    </Paper>
  );
}
