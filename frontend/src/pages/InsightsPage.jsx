/**
 * S04 Data insights (FR006-FR008). Hosts the four charts. Charts 1 and 2 (T03, T04) are
 * lazy-loaded so the Plotly bundle is only downloaded when this page is opened; charts 3 and 4
 * are placeholders until T05 and T11.
 */
import { Box, Skeleton } from '@mui/material';
import { Suspense, lazy } from 'react';

import PageHeader from '../components/PageHeader.jsx';
import Placeholder from '../components/Placeholder.jsx';

const MonthlyChart = lazy(() => import('../charts/MonthlyChart.jsx'));
const CategoryChart = lazy(() => import('../charts/CategoryChart.jsx'));

/**
 * @returns {JSX.Element} The insights page.
 */
export default function InsightsPage() {
  return (
    <>
      <PageHeader title="Data insights" description="Explore the dataset and the model with interactive charts." />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}>
        <Suspense fallback={<Skeleton variant="rounded" height={420} />}>
          <MonthlyChart />
        </Suspense>
        <Suspense fallback={<Skeleton variant="rounded" height={420} />}>
          <CategoryChart />
        </Suspense>
        <Placeholder title="Score distribution" task="T05" />
        <Placeholder title="Top factors" task="T11" />
      </Box>
    </>
  );
}
