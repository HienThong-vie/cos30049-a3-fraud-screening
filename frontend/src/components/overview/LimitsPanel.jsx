/**
 * "Limits to keep in mind" panel of S01 (OOS03, OOS07, NFR004): what the tool does and does not
 * do, then the fairness note and limitations list from GET /api/model.
 */
import { ReportProblemOutlined } from '@mui/icons-material';
import { Alert, AlertTitle, Box, Paper, Skeleton, Typography } from '@mui/material';

import { T } from '../../theme/tokens.js';
import ErrorNotice from '../ErrorNotice.jsx';

const DOES = ['Scores one synthetic application at a time.', 'Shows the review threshold and the top factors behind the score.'];
const DOES_NOT = ['It never approves, rejects or blocks an application.', 'A person makes every decision.'];

/**
 * A titled bullet list.
 *
 * @param {{title: string, items: string[]}} props Heading and bullets.
 * @returns {JSX.Element} The list block.
 */
function Bullets({ title, items }) {
  return (
    <Box>
      <Typography variant="h3" component="h3">{title}</Typography>
      <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
        {items.map((t) => <Typography key={t} component="li" variant="body2" sx={{ color: T.ink2 }}>{t}</Typography>)}
      </Box>
    </Box>
  );
}

/**
 * @param {object} props
 * @param {'loading'|'ready'|'error'} props.status Model card request state.
 * @param {object|null} props.model GET /api/model body.
 * @param {object|null} props.error Normalised error.
 * @param {() => void} props.onRetry Reloads the model card.
 * @returns {JSX.Element} The panel.
 */
export default function LimitsPanel({ status, model, error, onRetry }) {
  let dynamic;
  if (status === 'loading') dynamic = <Skeleton variant="rounded" height={120} aria-label="Loading limits" />;
  else if (status === 'error') dynamic = <ErrorNotice error={error} what="load the limits" onRetry={onRetry} />;
  else {
    dynamic = (
      <>
        <Alert
          severity="warning"
          role="note"
          icon={<ReportProblemOutlined />}
          // Why: the default warning text is pale on the tint; the review ink on the review tint is about 7:1.
          sx={{ bgcolor: T.review.bg, color: T.review.fg, border: `1px solid ${T.review.border}`, '& .MuiAlert-icon': { color: T.review.fg } }}
        >
          <AlertTitle>Unequal false alarms by age</AlertTitle>
          {model.fairness_note}
        </Alert>
        <Box component="ul" sx={{ mt: 1.5, mb: 0, pl: 2.5 }}>
          {model.limitations.map((l) => (
            <Typography key={l} component="li" variant="body2" sx={{ color: T.ink2, mb: 0.5 }}>{l}</Typography>
          ))}
        </Box>
      </>
    );
  }
  return (
    <Paper component="section" aria-labelledby="limits-heading" sx={{ p: { xs: 2, sm: 2.5 }, border: `1px solid ${T.line}`, borderRadius: 2 }}>
      <Typography id="limits-heading" variant="h2" component="h2" sx={{ mb: 1 }}>Limits to keep in mind</Typography>
      <Box sx={{ display: 'grid', gap: 1.5, mb: 2 }}>
        <Bullets title="What this tool does" items={DOES} />
        <Bullets title="What it does not do" items={DOES_NOT} />
      </Box>
      {dynamic}
    </Paper>
  );
}
