/**
 * Sticky top bar: brand, synthetic-data tag, health indicator and the History and Ask
 * buttons that open the side panels (NFR004 notice, FR010 health, D1 history).
 */
import { ChatBubbleOutlineOutlined, HistoryOutlined } from '@mui/icons-material';
import { AppBar, Box, Button, IconButton, Toolbar, Typography, useMediaQuery } from '@mui/material';
import { Link } from 'react-router-dom';

import { LAYOUT, T } from '../theme/tokens.js';
import HealthIndicator from './HealthIndicator.jsx';

/**
 * @param {object} props
 * @param {{state: string, retry: () => void}} props.health Result of useHealth().
 * @param {(panel: 'history'|'chat') => void} props.onOpenPanel Opens a side panel.
 * @param {number|null} [props.historyCount] Predictions in this session, or null when unknown.
 * @returns {JSX.Element} The top bar.
 */
export default function TopBar({ health, onOpenPanel, historyCount = null }) {
  const countText = historyCount === null ? '' : ` (${historyCount})`;
  const wide = useMediaQuery((t) => t.breakpoints.up('md'));
  const medium = useMediaQuery((t) => t.breakpoints.up('sm'));

  return (
    <AppBar
      position="sticky"
      color="inherit"
      sx={{ height: LAYOUT.topBarHeight, bgcolor: T.surface, borderBottom: `1px solid ${T.line}`, boxShadow: 'none' }}
    >
      <Toolbar sx={{ minHeight: `${LAYOUT.topBarHeight}px !important`, gap: 1.5, px: { xs: 2, md: 3 } }}>
        <Typography
          component={Link}
          to="/"
          variant="h2"
          sx={{ color: T.primary, textDecoration: 'none', whiteSpace: 'nowrap' }}
        >
          Screening
        </Typography>
        {medium && (
          <Box
            sx={{
              border: `1px solid ${T.review.border}`, bgcolor: T.review.bg, color: T.review.fg,
              borderRadius: '4px', px: 1, py: 0.25, fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap',
            }}
          >
            Synthetic data only
          </Box>
        )}
        <Box sx={{ flex: 1 }} />
        <HealthIndicator state={health.state} onRetry={health.retry} showText={medium} />
        {wide ? (
          <>
            <Button variant="outlined" size="small" startIcon={<HistoryOutlined />} onClick={() => onOpenPanel('history')}>
              History{countText}
            </Button>
            <Button variant="outlined" size="small" startIcon={<ChatBubbleOutlineOutlined />} onClick={() => onOpenPanel('chat')}>
              Ask
            </Button>
          </>
        ) : (
          <>
            <IconButton aria-label={`History${countText}`} onClick={() => onOpenPanel('history')}>
              <HistoryOutlined />
            </IconButton>
            <IconButton aria-label="Ask about the tool" onClick={() => onOpenPanel('chat')}>
              <ChatBubbleOutlineOutlined />
            </IconButton>
          </>
        )}
      </Toolbar>
    </AppBar>
  );
}
