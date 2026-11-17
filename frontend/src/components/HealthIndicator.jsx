/**
 * Health indicator for the top bar: a dot or icon plus a text label, never colour alone.
 * Announces changes politely and offers Retry when the service is unreachable (FR010, NFR005).
 */
import { CloudOffOutlined, ReportProblemOutlined } from '@mui/icons-material';
import { Box, Button, CircularProgress, Tooltip, Typography } from '@mui/material';

import { T } from '../theme/tokens.js';

const LABELS = {
  checking: 'Checking service…',
  ready: 'Service ready',
  model_unavailable: 'Model unavailable',
  unreachable: 'Service unreachable',
};

/**
 * @param {object} props
 * @param {'checking'|'ready'|'model_unavailable'|'unreachable'} props.state Current health.
 * @param {() => void} props.onRetry Called when the user presses Retry.
 * @param {boolean} props.showText Show the text label (hidden on very small screens, but
 *   kept as the accessible name).
 * @returns {JSX.Element} The indicator.
 */
export default function HealthIndicator({ state, onRetry, showText }) {
  const icon = {
    checking: <CircularProgress size={12} thickness={5} aria-hidden sx={{ color: T.ink3 }} />,
    ready: <Box aria-hidden sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: T.healthOk }} />,
    model_unavailable: <ReportProblemOutlined aria-hidden sx={{ fontSize: 16, color: T.review.solid }} />,
    unreachable: <CloudOffOutlined aria-hidden sx={{ fontSize: 16, color: T.error.solid }} />,
  }[state];
  const hint = state === 'model_unavailable' ? 'Scoring is off. The charts still work.' : '';

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Tooltip title={hint} disableHoverListener={!hint}>
        <Box
          role="status"
          aria-label={`Service status: ${LABELS[state]}`}
          sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}
        >
          {icon}
          {/* One text node only: visible when there is room, visually hidden otherwise. */}
          <Typography
            variant="body2"
            component="span"
            sx={showText ? { color: T.ink2 } : { position: 'absolute', left: -9999 }}
          >
            {LABELS[state]}
          </Typography>
        </Box>
      </Tooltip>
      {state === 'unreachable' && (
        <Button size="small" onClick={onRetry} aria-label="Retry service check">
          Retry
        </Button>
      )}
    </Box>
  );
}
