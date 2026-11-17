/**
 * "The model" panel of S01 (FR005, FR006): model name, review thresholds and test-month metrics
 * at both false-positive budgets, all from GET /api/model. Has its own loading and error
 * states so the rest of the page still renders when only the model card fails.
 */
import { Box, Paper, Skeleton, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';

import { MONO, T } from '../../theme/tokens.js';
import ScrollHint from './ScrollHint.jsx';
import ErrorNotice from '../ErrorNotice.jsx';

/** @param {number} v Fraction. @param {number} d Decimals. @returns {string} Percent text. */
const pct = (v, d) => `${(v * 100).toFixed(d)}%`;

/**
 * @param {object} props
 * @param {'loading'|'ready'|'error'} props.status Request state.
 * @param {object|null} props.model GET /api/model body.
 * @param {object|null} props.error Normalised error.
 * @param {() => void} props.onRetry Reloads the model card.
 * @returns {JSX.Element} The panel.
 */
export default function ModelPanel({ status, model, error, onRetry }) {
  let body;
  if (status === 'loading') {
    body = (
      <Box role="status" aria-label="Loading the model card">
        {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} height={28} />)}
      </Box>
    );
  } else if (status === 'error') {
    body = <ErrorNotice error={error} what="load the model card" onRetry={onRetry} />;
  } else {
    // Headline budget row: tp and fraud_cases give "found of total"; PR-AUC and ROC-AUC are shared by every budget.
    const head = model.budgets.find((b) => b.fpr_budget === model.headline_budget) ?? model.budgets[0];
    body = (
      <>
        <Typography variant="body2" sx={{ color: T.ink2 }}>
          {model.name}, {model.experiment.replace(/_/g, ' ')} (Assignment 2 champion). The model score ranks
          applications. An application at or above the review threshold is labelled &quot;Needs review&quot;.
        </Typography>
        <TableContainer tabIndex={0} role="region" aria-label="Thresholds and test-month results, scrollable" sx={{ mt: 1.5 }}>
          <Table size="small" aria-label="Review threshold and test-month results by budget" sx={{ minWidth: 520 }}>
            <caption style={{ captionSide: 'bottom', textAlign: 'left', padding: '8px 0', color: T.ink3, fontSize: 12 }}>
              PR-AUC {head.pr_auc.toFixed(4)}, ROC-AUC {head.roc_auc.toFixed(4)}. At the {head.label}, {head.tp.toLocaleString('en-US')} of{' '}
              {head.fraud_cases.toLocaleString('en-US')} fraud cases were found. Test months 6 to 7. These months were inspected during development, so treat the figures as exploratory.
            </caption>
            <TableHead>
              <TableRow>
                {['Budget', 'Review threshold', 'Recall', 'False-positive rate', 'Precision'].map((h, i) => (
                  <TableCell key={h} align={i === 0 ? 'left' : 'right'}>{h}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {model.budgets.map((b) => (
                <TableRow key={b.fpr_budget}>
                  <TableCell component="th" scope="row">
                    {b.label}{b.fpr_budget === model.headline_budget ? ' (default)' : ''}
                  </TableCell>
                  <TableCell align="right" sx={{ fontFamily: MONO }}>{b.threshold.toFixed(3)}</TableCell>
                  <TableCell align="right" sx={{ fontFamily: MONO }}>{pct(b.test_recall, 2)}</TableCell>
                  <TableCell align="right" sx={{ fontFamily: MONO }}>{pct(b.test_fpr, 3)}</TableCell>
                  <TableCell align="right" sx={{ fontFamily: MONO }}>{pct(b.test_precision, 2)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <ScrollHint />
      </>
    );
  }
  return (
    <Paper component="section" aria-labelledby="model-heading" sx={{ p: { xs: 2, sm: 2.5 }, border: `1px solid ${T.line}`, borderRadius: 2 }}>
      <Typography id="model-heading" variant="h2" component="h2" sx={{ mb: 1 }}>The model</Typography>
      {body}
    </Paper>
  );
}
