/**
 * S04 Data insights (FR006-FR008). Hosts three of the four charts. Each is lazy-loaded so the
 * Plotly bundle is only downloaded when this page is opened. Chart 4 (T11, the factor bar)
 * lives on the Result page, where the case is scored.
 */
import { Suspense } from 'react';

import ChartBoundary from '../charts/ChartBoundary.jsx';
import { CategoryChart, MonthlyChart, ScoreChart } from '../charts/lazy.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';

/**
 * @returns {JSX.Element} The insights page.
 */
export default function InsightsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Step 4 of 4"
        title="Data insights"
        description="Explore the dataset and the model with interactive charts. Hover for exact figures, drag to zoom, and switch any chart to a table."
      />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <ChartBoundary what="The monthly chart">
          <Suspense fallback={<Skeleton className="h-[420px] rounded-lg" />}>
            <MonthlyChart />
          </Suspense>
        </ChartBoundary>
        <ChartBoundary what="The category chart">
          <Suspense fallback={<Skeleton className="h-[420px] rounded-lg" />}>
            <CategoryChart />
          </Suspense>
        </ChartBoundary>
        {/* The live score chart spans both columns so its markers and thresholds have room. */}
        <div className="min-w-0 lg:col-span-2">
          <ChartBoundary what="The score chart">
            <Suspense fallback={<Skeleton className="h-[420px] rounded-lg" />}>
              <ScoreChart />
            </Suspense>
          </ChartBoundary>
        </div>
      </div>
    </>
  );
}
