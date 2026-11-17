/**
 * "About the data" panel of S01 (FR006, NFR004): target, split, source, licence, why plain
 * accuracy misleads on rare fraud, and the synthetic-data and nothing-stored notice.
 * Copy only; the counts live in the fact strip and period table.
 */
import { InfoOutlined } from '@mui/icons-material';
import { Alert, Box, Paper, Typography } from '@mui/material';

import { T } from '../../theme/tokens.js';

const FACTS = [
  ['Target', 'fraud_bool: the application was later confirmed as fraud.'],
  ['Split', 'The development months trained the model. The test months were held back to test it.'],
  ['Source', 'Jesus et al. 2022, Bank Account Fraud (BAF) suite, Base variant.'],
  ['Licence', 'CC BY-NC-SA 4.0, non-commercial educational use.'],
];

/**
 * @returns {JSX.Element} The panel.
 */
export default function AboutPanel() {
  return (
    <Paper component="section" aria-labelledby="about-heading" sx={{ p: { xs: 2, sm: 2.5 }, border: `1px solid ${T.line}`, borderRadius: 2 }}>
      <Typography id="about-heading" variant="h2" component="h2">About the data</Typography>
      <Box component="dl" sx={{ m: 0, mt: 1, display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: 2, rowGap: 0.75 }}>
        {FACTS.map(([k, v]) => (
          <Box key={k} sx={{ display: 'contents' }}>
            <Typography component="dt" variant="body2" sx={{ color: T.ink3, fontWeight: 600 }}>{k}</Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0 }}>{v}</Typography>
          </Box>
        ))}
      </Box>
      <Typography variant="h3" component="h3" sx={{ mt: 2 }}>Why accuracy misleads here</Typography>
      <Typography variant="body2" sx={{ color: T.ink2, mt: 0.5 }}>
        Fraud is rare, so a tool that flagged nothing would still look accurate. The model is judged by how many
        fraud cases it finds at a fixed false-alarm budget instead.
      </Typography>
      <Alert severity="info" role="note" icon={<InfoOutlined />} sx={{ mt: 2 }}>
        All data is synthetic. Nothing you enter is stored: the session history keeps only the score, label and
        top factors, and it is cleared when the service restarts.
      </Alert>
    </Paper>
  );
}
