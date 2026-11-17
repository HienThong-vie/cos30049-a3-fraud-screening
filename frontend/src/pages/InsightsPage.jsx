/**
 * S04 Data insights (FR006-FR008). Hosts the four charts. Charts 1 and 2 (T03, T04) are
 * lazy-loaded so the Plotly bundle is only downloaded when this page is opened; chart 3 (T05) is
 * lazy-loaded too. Chart 4 (T11, the factor bar) lives on the Result page, where the case is scored.
 */
import { Box, Skeleton } from '@mui/material';
import { Suspense } from 'react';

import ChartBoundary from '../charts/ChartBoundary.jsx';
import { CategoryChart, MonthlyChart, ScoreChart } from '../charts/lazy.jsx';
import PageHeader from '../components/PageHeader.jsx';


/**
 * @returns {JSX.Element} The insights page.
 */
export default function InsightsPage() {
  return (
    <>
      <PageHeader title="Data insights" description="Explore the dataset and the model with interactive charts." />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <ChartBoundary what="The monthly chart">
          <Suspense fallback={<Skeleton variant="rounded" height={420} />}>
            <MonthlyChart />
          </Suspense>
        </ChartBoundary>
        <ChartBoundary what="The category chart">
          <Suspense fallback={<Skeleton variant="rounded" height={420} />}>
            <CategoryChart />
          </Suspense>
        </ChartBoundary>
        <ChartBoundary what="The score chart">
          <Suspense fallback={<Skeleton variant="rounded" height={420} />}>
            <ScoreChart />
          </Suspense>
        </ChartBoundary>
      </Box>
    </>
  );
}
