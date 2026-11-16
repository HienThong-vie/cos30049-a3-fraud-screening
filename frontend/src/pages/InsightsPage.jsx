/**
 * S04 Data insights (FR007, FR008). Placeholder; the four charts and filters are T03-T05, T11.
 */
import { Box } from '@mui/material';

import PageHeader from '../components/PageHeader.jsx';
import Placeholder from '../components/Placeholder.jsx';

/**
 * @returns {JSX.Element} The insights page.
 */
export default function InsightsPage() {
  return (
    <>
      <PageHeader title="Data insights" description="Explore the dataset and the model with interactive charts." />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <Placeholder title="Fraud rate by month" task="T03" />
        <Placeholder title="Fraud rate by category" task="T04" />
        <Placeholder title="Score distribution" task="T05" />
        <Placeholder title="Top factors" task="T11" />
      </Box>
    </>
  );
}
