/**
 * S01 Dataset overview (FR006, FR009, NFR004, OOS03). Loads the model card, the monthly stats
 * and the input schema from the API and shows KPI tiles, the monthly fraud-rate chart, the
 * model thresholds and metrics, the limits and fairness note, and the input groups. Every
 * number comes from a response. Each request fails on its own; when all three fail the page
 * body becomes one "service not reachable" notice with Retry.
 */
import { ArrowForwardOutlined } from '@mui/icons-material';
import { Box, Button, Link as MuiLink, Skeleton, Typography } from '@mui/material';
import { Suspense, lazy, useMemo } from 'react';
import { Link } from 'react-router-dom';

import { getMonthlyStats } from '../api/stats.js';
import { getModelCard } from '../api/model.js';
import { getSchema } from '../api/schema.js';
import ChartBoundary from '../charts/ChartBoundary.jsx';
import ErrorNotice from '../components/ErrorNotice.jsx';
import PageHeader from '../components/PageHeader.jsx';
import AboutPanel from '../components/overview/AboutPanel.jsx';
import FactStrip from '../components/overview/FactStrip.jsx';
import InputGroups from '../components/overview/InputGroups.jsx';
import LimitsPanel from '../components/overview/LimitsPanel.jsx';
import ModelPanel from '../components/overview/ModelPanel.jsx';
import PeriodTable from '../components/overview/PeriodTable.jsx';
import useApiResource from '../hooks/useApiResource.js';
import { T } from '../theme/tokens.js';
import { summariseMonthlyTotals } from '../utils/overviewStats.js';

/** Chart 1 is lazy-loaded so Plotly is only fetched when it is needed. */
const MonthlyChart = lazy(() => import('../charts/MonthlyChart.jsx'));

/**
 * @returns {JSX.Element} The overview page.
 */
export default function OverviewPage() {
  const model = useApiResource(getModelCard);
  const monthly = useApiResource(getMonthlyStats);
  const schema = useApiResource(getSchema);
  const totals = useMemo(() => (monthly.data ? summariseMonthlyTotals(monthly.data) : null), [monthly.data]);

  const allFailed = [model, monthly, schema].every((r) => r.status === 'error');
  /** Retry every request that failed. */
  const retryAll = () => [model, monthly, schema].forEach((r) => r.status === 'error' && r.retry());

  const header = (
    <PageHeader
      title="Dataset overview"
      description="BAF Base, a synthetic set of bank account applications. Check how the data and the model behave before you assess an application."
      action={(
        <Button component={Link} to="/assess" variant="contained" endIcon={<ArrowForwardOutlined />}>
          Assess an application
        </Button>
      )}
    />
  );

  if (allFailed) {
    return (
      <>
        {header}
        <ErrorNotice error={model.error} what="load the overview" onRetry={retryAll} />
      </>
    );
  }

  return (
    <>
      {header}
      <FactStrip
        totals={totals}
        schema={schema.data}
        loadingStats={monthly.status === 'loading'}
        loadingSchema={schema.status === 'loading'}
      />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.5fr) minmax(0, 1fr)' }, alignItems: 'start' }}>
        <Box sx={{ minWidth: 0 }}>
          <ChartBoundary what="The monthly chart">
            <Suspense fallback={<Skeleton variant="rounded" height={420} />}>
              <MonthlyChart />
            </Suspense>
          </ChartBoundary>
          {totals && (
            <Box sx={{ mt: 1.5 }}>
              <PeriodTable totals={totals} />
            </Box>
          )}
          {monthly.status === 'error' && (
            <Box sx={{ mt: 1.5 }}>
              <ErrorNotice error={monthly.error} what="load the dataset totals" onRetry={monthly.retry} />
            </Box>
          )}
          <Typography variant="body2" sx={{ mt: 1.5 }}>
            <MuiLink component={Link} to="/insights">Explore by month and group in Insights</MuiLink>
          </Typography>
        </Box>
        <AboutPanel />
        <ModelPanel status={model.status} model={model.data} error={model.error} onRetry={model.retry} />
        <LimitsPanel status={model.status} model={model.data} error={model.error} onRetry={model.retry} />
      </Box>
      <Box sx={{ mt: 2 }}>
        <InputGroups status={schema.status} schema={schema.data} error={schema.error} onRetry={schema.retry} />
      </Box>
      <Box sx={{ mt: 2, display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography variant="body2" sx={{ color: T.ink3 }}>Ready to try the model?</Typography>
        <Button component={Link} to="/assess" variant="contained" size="small">Assess an application</Button>
        <Button component={Link} to="/insights" variant="outlined" size="small">Open data insights</Button>
      </Box>
    </>
  );
}
