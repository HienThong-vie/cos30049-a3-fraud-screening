/**
 * S03 "Try a change" panel (T12, stretch; FR004, FR005, NFR004). The analyst picks up to three
 * inputs, changes them with the same controls and rules as the Assess form, and sees the new
 * model score, label and top factors next to the submitted ones, with the score difference.
 * The what-if copy is scored with record:false and never stored.
 */
import {
  ArrowDownwardOutlined, ArrowUpwardOutlined, FlagOutlined, RemoveCircleOutline, TrendingDown, TrendingFlat, TrendingUp,
} from '@mui/icons-material';
import { Box, Button, Paper, Skeleton, TextField, Typography } from '@mui/material';
import { useState } from 'react';

import useWhatIf, { MAX_EDITS } from '../../hooks/useWhatIf.js';
import { MONO, T } from '../../theme/tokens.js';
import FieldControl from '../assess/FieldControl.jsx';
import ErrorNotice from '../ErrorNotice.jsx';

/**
 * Label with icon and text (never colour alone).
 *
 * @param {{label: string}} props The review label from the API.
 * @returns {JSX.Element} A small badge.
 */
function LabelBadge({ label }) {
  const review = label === 'Needs review';
  const tone = review ? T.review : T.below;
  const Icon = review ? FlagOutlined : RemoveCircleOutline;
  return (
    <Box
      sx={{
        display: 'inline-flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.25, borderRadius: 1,
        bgcolor: tone.bg, color: tone.fg, border: `1px solid ${tone.border}`, fontSize: 13, fontWeight: 600,
      }}
    >
      <Icon sx={{ fontSize: 16 }} aria-hidden />
      {label}
    </Box>
  );
}

/**
 * Compact top-three list of factors with a direction arrow and word.
 *
 * @param {{factors: Array}} props Factors from a predict response.
 * @returns {JSX.Element} The list.
 */
function TopFactors({ factors }) {
  if (!factors?.length) return <Typography variant="body2" sx={{ color: T.ink3 }}>No single input stood out.</Typography>;
  return (
    <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gap: 0.25 }}>
      {factors.slice(0, 3).map((f) => {
        const up = f.direction === 'increases';
        const Arrow = up ? ArrowUpwardOutlined : ArrowDownwardOutlined;
        return (
          <Typography key={f.field} component="li" variant="body2" sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
            <Arrow sx={{ fontSize: 16 }} aria-hidden />
            {f.label} ({up ? 'raises' : 'lowers'})
          </Typography>
        );
      })}
    </Box>
  );
}

/**
 * One column of the comparison.
 *
 * @param {{title: string, result: object, busy?: boolean}} props Heading and a predict response.
 * @returns {JSX.Element} The column.
 */
function Column({ title, result, busy = false }) {
  return (
    <Box sx={{ opacity: busy ? 0.6 : 1 }}>
      <Typography variant="body2" sx={{ color: T.ink3 }}>{title}</Typography>
      <Typography sx={{ fontFamily: MONO, fontSize: '1.5rem', fontWeight: 500 }} data-testid={`${title}-score`}>
        {Number(result.score).toFixed(3)}
      </Typography>
      <LabelBadge label={result.label} />
      <Box sx={{ mt: 1 }}><TopFactors factors={result.factors} /></Box>
    </Box>
  );
}

/**
 * @param {number} diff New score minus submitted score.
 * @param {number} original The submitted score.
 * @returns {{text: string, Icon: import('react').ElementType}} Delta sentence and icon.
 */
function deltaInfo(diff, original) {
  const size = Math.abs(diff).toFixed(3);
  if (size === '0.000') return { text: `No change from the submitted ${Number(original).toFixed(3)}`, Icon: TrendingFlat };
  return diff > 0
    ? { text: `${size} higher than the submitted ${Number(original).toFixed(3)}`, Icon: TrendingUp }
    : { text: `${size} lower than the submitted ${Number(original).toFixed(3)}`, Icon: TrendingDown };
}

/**
 * @param {object} props
 * @param {object} props.result The submitted result (original side of the comparison).
 * @param {object[]} props.fields Schema fields.
 * @param {{values: Record<string,string>, notRecorded: Record<string,boolean>}|null} props.draft In-memory submitted values.
 * @param {number} [props.delayMs] Debounce delay (tests use a short one).
 * @returns {JSX.Element} The panel.
 */
export default function WhatIfPanel({ result, fields, draft, delayMs }) {
  const w = useWhatIf({ fields, draft, budget: result.fpr_budget, delayMs });
  const [touched, setTouched] = useState({});
  const byName = Object.fromEntries(fields.map((f) => [f.name, f]));
  const chosen = new Set(w.edits.map((e) => e.name));
  const options = fields.filter((f) => !chosen.has(f.name));
  const full = w.edits.length >= MAX_EDITS;
  const { status, result: next, error } = w.outcome;
  const delta = next ? deltaInfo(next.score - result.score, result.score) : null;

  return (
    <Paper component="section" aria-label="Try a change" sx={{ p: { xs: 2, sm: 2.5 }, border: `1px solid ${T.line}`, borderRadius: 2 }}>
      <Typography variant="h2" component="h2">Try a change</Typography>
      <Typography variant="body2" sx={{ color: T.ink3, mt: 0.5 }}>
        What would the model score be if one of the entries were different? Pick up to {MAX_EDITS} inputs.
      </Typography>

      {!draft ? (
        <Typography variant="body2" role="status" sx={{ mt: 1.5 }}>
          The submitted entries are no longer in this tab, so a change cannot be tried. Use Edit and resubmit to enter the application again.
        </Typography>
      ) : (
        <>
          <TextField
            select
            fullWidth
            size="small"
            label="Input to change"
            value=""
            disabled={full}
            onChange={(e) => e.target.value && w.addEdit(e.target.value)}
            SelectProps={{ native: true }}
            InputLabelProps={{ shrink: true }}
            helperText={full ? `You can change up to ${MAX_EDITS} inputs at once. Remove one to pick another.` : undefined}
            sx={{ mt: 1.5 }}
          >
            <option value="">{w.edits.length ? 'Add another input…' : 'Choose an input…'}</option>
            {options.map((f) => <option key={f.name} value={f.name}>{f.label}</option>)}
          </TextField>

          {w.edits.map((e) => {
            const f = byName[e.name];
            const submitted = draft.notRecorded?.[e.name] ? 'Not recorded' : draft.values?.[e.name];
            return (
              <Box key={e.name} sx={{ mt: 2, pt: 1.5, borderTop: `1px solid ${T.line}` }}>
                <FieldControl
                  field={f}
                  value={e.raw}
                  notRecorded={e.notRecorded}
                  error={touched[e.name] ? w.errors[e.name] : undefined}
                  disabled={false}
                  onChange={w.setRaw}
                  onBlur={(name) => setTouched((t) => ({ ...t, [name]: true }))}
                  onNotRecorded={w.setNotRecorded}
                />
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                  <Typography variant="caption" sx={{ color: T.ink3 }}>
                    Submitted value: <span className="mono">{submitted === '' ? 'blank' : submitted}</span>
                  </Typography>
                  <Button size="small" variant="text" onClick={() => w.removeEdit(e.name)} aria-label={`Back to submitted value for ${f.label}`}>
                    Back to submitted value
                  </Button>
                </Box>
              </Box>
            );
          })}

          {w.edits.length > 0 && (
            <Box sx={{ mt: 2 }}>
              <Button variant="outlined" size="small" onClick={() => { w.reset(); setTouched({}); }}>Reset what-if</Button>
            </Box>
          )}

          <Box aria-live="polite" sx={{ mt: 2 }}>
            {status === 'pending' && !next && <Skeleton variant="rounded" height={96} aria-label="Re-scoring" />}
            {status === 'error' && (
              <ErrorNotice error={error} what="re-score" onRetry={w.retry} note="The submitted result is untouched." />
            )}
            {next && status !== 'error' && (
              <Box>
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                  <Column title="Submitted" result={result} />
                  <Column title="With your change" result={next} busy={status === 'pending'} />
                </Box>
                <Typography sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1.5, fontWeight: 600 }} data-testid="delta">
                  <delta.Icon fontSize="small" aria-hidden />
                  {delta.text}
                </Typography>
                {status === 'pending' && <Typography variant="caption" sx={{ color: T.ink3 }}>Updating…</Typography>}
              </Box>
            )}
          </Box>
          <Typography variant="caption" component="p" sx={{ color: T.ink3, mt: 1.5 }}>
            Re-scores shortly after you stop typing. What-if scores are not added to the history and the entries are not stored.
          </Typography>
        </>
      )}
    </Paper>
  );
}
