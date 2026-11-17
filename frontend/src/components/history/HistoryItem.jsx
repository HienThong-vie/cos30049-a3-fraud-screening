/**
 * One row of the History panel (T06, NFR004): label badge with icon and text, model score,
 * time, short id, budget, up to three factor chips and a delete button with an inline confirm
 * step (no browser dialog). It shows result summaries only, never application values.
 */
import {
  ArrowDownwardOutlined, ArrowUpwardOutlined, DeleteOutline, FlagOutlined, RemoveCircleOutline,
} from '@mui/icons-material';
import { Box, Button, Chip, IconButton, Typography } from '@mui/material';
import { useState } from 'react';

import { MONO, T } from '../../theme/tokens.js';

/**
 * @param {string} iso ISO timestamp.
 * @returns {string} Local HH:mm, or the raw text when unparsable.
 */
function timeOf(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? String(iso)
    : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

/**
 * @param {object} props
 * @param {object} props.item History item from the API.
 * @param {(id: string) => Promise<void>} props.onDelete Called after the user confirms.
 * @returns {JSX.Element} The list item.
 */
export default function HistoryItem({ item, onDelete }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const review = item.label === 'Needs review';
  const tone = review ? T.review : T.below;
  const Icon = review ? FlagOutlined : RemoveCircleOutline;
  const short = String(item.id).slice(0, 8);

  /** Delete after the user confirmed; the row disappears when the list reloads. */
  const confirm = async () => {
    setDeleting(true);
    await onDelete(item.id);
    setDeleting(false);
    setConfirming(false);
  };

  return (
    <Box component="li" sx={{ listStyle: 'none', p: 1.5, border: `1px solid ${T.line}`, borderRadius: 1.5, bgcolor: T.surface }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <Box
          sx={{
            display: 'inline-flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.25, borderRadius: 1,
            bgcolor: tone.bg, color: tone.fg, border: `1px solid ${tone.border}`, fontSize: 13, fontWeight: 600,
          }}
        >
          <Icon sx={{ fontSize: 16 }} aria-hidden />
          {item.label}
        </Box>
        <Typography sx={{ fontFamily: MONO, fontWeight: 500 }} aria-label={`Model score ${Number(item.score).toFixed(3)}`}>
          {Number(item.score).toFixed(3)}
        </Typography>
        <Box sx={{ flex: 1 }} />
        {!confirming && (
          <IconButton size="small" aria-label={`Delete prediction ${short}`} onClick={() => setConfirming(true)}>
            <DeleteOutline fontSize="small" />
          </IconButton>
        )}
      </Box>
      <Typography variant="caption" component="p" sx={{ color: T.ink3, mt: 0.5 }}>
        {timeOf(item.scored_at)} · <span className="mono">{short}</span> · {Math.round(item.fpr_budget * 100)}% FPR budget
      </Typography>
      {item.factors?.length > 0 && (
        <Box component="ul" sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, p: 0, m: 0, mt: 0.75, listStyle: 'none' }}>
          {item.factors.slice(0, 3).map((f) => (
            <Chip
              key={f.field}
              component="li"
              size="small"
              variant="outlined"
              icon={f.direction === 'increases' ? <ArrowUpwardOutlined /> : <ArrowDownwardOutlined />}
              label={`${f.label} (${f.direction === 'increases' ? 'raises' : 'lowers'})`}
              sx={{ maxWidth: '100%' }}
            />
          ))}
        </Box>
      )}
      {confirming && (
        <Box role="group" aria-label={`Confirm delete ${short}`} sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="body2">Remove this prediction from the history?</Typography>
          <Button size="small" color="error" variant="contained" disabled={deleting} onClick={confirm}>
            {deleting ? 'Removing…' : 'Remove'}
          </Button>
          <Button size="small" variant="outlined" disabled={deleting} onClick={() => setConfirming(false)}>Cancel</Button>
        </Box>
      )}
    </Box>
  );
}
