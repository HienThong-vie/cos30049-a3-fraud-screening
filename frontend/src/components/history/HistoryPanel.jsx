/**
 * Body of the History drawer (T06, NFR004, FR010): lists this session's predictions, offers
 * Export CSV, Refresh and per-item delete, and shows loading, empty and error states with a
 * recovery action. Values from the form are never shown or exported.
 */
import { DownloadOutlined, RefreshOutlined } from '@mui/icons-material';
import { Alert, Box, Button, Skeleton, Typography } from '@mui/material';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';

import useHistory from '../../hooks/useHistory.js';
import useToast from '../../hooks/useToast.js';
import { T } from '../../theme/tokens.js';
import { buildHistoryCsv, csvFileName, downloadText } from '../../utils/historyCsv.js';
import ErrorNotice from '../ErrorNotice.jsx';
import HistoryItem from './HistoryItem.jsx';

/**
 * @param {object} props
 * @param {() => void} [props.onNavigate] Called when a link inside the panel is used (closes the drawer).
 * @returns {JSX.Element} The panel body.
 */
export default function HistoryPanel({ onNavigate }) {
  const { status, items, error, reload, remove } = useHistory();
  const [notice, setNotice] = useState(null);
  const toast = useToast();

  /** Delete one item and report the outcome in the live notice. */
  const onDelete = async (id) => {
    const outcome = await remove(id);
    if (outcome === 'removed') {
      setNotice({ severity: 'success', text: 'Prediction removed.' });
      toast('Prediction deleted.');
    }
    else if (outcome === 'gone') setNotice({ severity: 'info', text: 'That prediction is no longer in the session history.' });
    else setNotice({ severity: 'error', text: 'Could not remove that prediction. Try again.' });
  };

  /** Build the CSV from the summaries already on screen and download it. */
  const exportCsv = () => {
    downloadText(buildHistoryCsv(items), csvFileName());
    toast('History exported as CSV.');
  };

  return (
    <Box>
      <Typography variant="body2" sx={{ color: T.ink3 }}>
        Kept in service memory for this session only and cleared when the service restarts. Input values are never stored.
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, my: 2, flexWrap: 'wrap' }}>
        <Button variant="contained" size="small" startIcon={<DownloadOutlined />} onClick={exportCsv} disabled={status !== 'ready' || items.length === 0}>
          Export CSV
        </Button>
        <Button variant="outlined" size="small" startIcon={<RefreshOutlined />} onClick={reload} disabled={status === 'loading'}>
          Refresh
        </Button>
      </Box>
      <Box aria-live="polite">
        {notice && (
          <Alert severity={notice.severity} onClose={() => setNotice(null)} sx={{ mb: 1.5 }}>{notice.text}</Alert>
        )}
      </Box>

      {status === 'loading' && (
        <Box role="status" aria-label="Loading history" sx={{ display: 'grid', gap: 1 }}>
          {[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={72} />)}
        </Box>
      )}
      {status === 'error' && <ErrorNotice error={error} what="load the history" onRetry={reload} />}
      {status === 'ready' && items.length === 0 && (
        <Box role="status" sx={{ p: 2, border: `1px solid ${T.line}`, borderRadius: 1.5, bgcolor: T.surface }}>
          <Typography variant="h3" component="h3" sx={{ fontSize: '1rem' }}>No predictions yet in this session</Typography>
          <Typography variant="body2" sx={{ color: T.ink3, my: 1 }}>Scored applications will be listed here, newest first.</Typography>
          <Button component={RouterLink} to="/assess" size="small" variant="contained" onClick={onNavigate}>Assess an application</Button>
        </Box>
      )}
      {status === 'ready' && items.length > 0 && (
        <Box component="ul" aria-label="Session predictions" sx={{ display: 'grid', gap: 1, p: 0, m: 0 }}>
          {items.map((it) => <HistoryItem key={it.id} item={it} onDelete={onDelete} />)}
        </Box>
      )}
      <Typography variant="caption" component="p" sx={{ color: T.ink3, mt: 2 }}>
        The CSV holds ID, time, budget, score, threshold, label and top factors only.
      </Typography>
    </Box>
  );
}
