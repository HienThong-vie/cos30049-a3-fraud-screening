/**
 * S01 Dataset overview (FR006, FR009, NFR004, OOS03). Loads the model card, the monthly stats
 * and the input schema from the API and shows the key-figure strip, the monthly fraud-rate
 * chart, the model thresholds and metrics, the limits and fairness note, and the input groups.
 * Every number comes from a response. Each request fails on its own; when all three fail the
 * page body becomes one "service not reachable" notice with Retry.
 */
import { ArrowRight } from 'lucide-react';
import { Suspense, useMemo } from 'react';
import { Link } from 'react-router-dom';

import { getMonthlyStats } from '../api/stats.js';
import { getModelCard } from '../api/model.js';
import { getSchema } from '../api/schema.js';
import ChartBoundary from '../charts/ChartBoundary.jsx';
import { MonthlyChart } from '../charts/lazy.jsx';
import ErrorNotice from '../components/ErrorNotice.jsx';
import PageHeader from '../components/PageHeader.jsx';
import AboutPanel from '../components/overview/AboutPanel.jsx';
import FactStrip from '../components/overview/FactStrip.jsx';
import InputGroups from '../components/overview/InputGroups.jsx';
import LimitsPanel from '../components/overview/LimitsPanel.jsx';
import ModelPanel from '../components/overview/ModelPanel.jsx';
import PeriodTable from '../components/overview/PeriodTable.jsx';
import { Button } from '../components/ui/button.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';
import useApiResource from '../hooks/useApiResource.js';
import { summariseMonthlyTotals } from '../utils/overviewStats.js';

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
      eyebrow="Step 1 of 4"
      title="Dataset overview"
      description="BAF Base, a synthetic set of bank account applications. Check how the data and the model behave before you assess an application."
      action={(
        <Button asChild>
          <Link to="/assess">
            Assess an application
            <ArrowRight data-icon="inline-end" aria-hidden />
          </Link>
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
        model={model.data}
        loadingModel={model.status === 'loading'}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <ChartBoundary what="The monthly chart">
            <Suspense fallback={<Skeleton className="h-[420px] rounded-lg" />}>
              <MonthlyChart />
            </Suspense>
          </ChartBoundary>
          {totals && <PeriodTable totals={totals} />}
          {monthly.status === 'error' && (
            <ErrorNotice error={monthly.error} what="load the dataset totals" onRetry={monthly.retry} />
          )}
          <p className="text-ui">
            <Link to="/insights" className="text-primary underline underline-offset-4 hover:decoration-2">
              Explore by month and group in Insights
            </Link>
          </p>
        </div>
        <AboutPanel />
        <ModelPanel status={model.status} model={model.data} error={model.error} onRetry={model.retry} />
        <LimitsPanel status={model.status} model={model.data} error={model.error} onRetry={model.retry} />
      </div>
      <div className="mt-4">
        <InputGroups status={schema.status} schema={schema.data} error={schema.error} onRetry={schema.retry} />
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3 border-t pt-4">
        <p className="text-ui text-muted-foreground">Ready to try the model?</p>
        <Button asChild size="sm">
          <Link to="/assess">Assess an application</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/insights">Open data insights</Link>
        </Button>
      </div>
    </>
  );
}
