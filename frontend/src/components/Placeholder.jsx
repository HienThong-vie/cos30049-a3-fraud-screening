/**
 * Panel placeholder used by pages whose content arrives in later tasks (K07, K08, T03-T05).
 * It names the task that fills it so the structure is clear.
 */
import { Paper, Typography } from '@mui/material';

import { T } from '../theme/tokens.js';

/**
 * @param {object} props
 * @param {string} props.title Panel heading (h2).
 * @param {string} props.task Task or screen that will fill the panel.
 * @returns {JSX.Element} A hairline panel with a short note.
 */
export default function Placeholder({ title, task }) {
  return (
    <Paper component="section" aria-label={title} sx={{ p: { xs: 2, sm: 2.5 }, border: `1px solid ${T.line}`, borderRadius: 2 }}>
      <Typography variant="h2" component="h2">{title}</Typography>
      <Typography variant="body2" sx={{ color: T.ink3, mt: 0.5 }}>
        Content arrives with {task}.
      </Typography>
    </Paper>
  );
}
