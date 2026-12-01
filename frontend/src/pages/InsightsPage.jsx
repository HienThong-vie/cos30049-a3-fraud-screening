/**
 * Data and model (T16; S01 dataset overview and S04 insights in one place; FR006-FR008, FR009,
 * NFR004, OOS03). Four sections with an in-page index: the dataset in figures, three interactive
 * charts with filters, the model's thresholds and limits, and the input groups. The fourth chart
 * (the factor bar) is on the result page, where a case is scored. Each chart is lazy-loaded so
 * the Plotly bundle is only fetched here. Every number comes from an API response; each request
 * fails on its own with its own Retry. Sections below the first screen rise into view (T17).
 */
import { Suspense, useMemo } from 'react';

import { getModelCard } from '../api/model.js';
import { getSchema } from '../api/schema.js';
import { getMonthlyStats } from '../api/stats.js';
import ChartBoundary from '../charts/ChartBoundary.jsx';
import { CategoryChart, MonthlyChart, ScoreChart } from '../charts/lazy.jsx';
import ErrorNotice from '../components/ErrorNotice.jsx';
import PageHeader from '../components/PageHeader.jsx';
import Reveal from '../components/Reveal.jsx';
import AboutPanel from '../components/overview/AboutPanel.jsx';
import FactStrip from '../components/overview/FactStrip.jsx';
import InputGroups from '../components/overview/InputGroups.jsx';
import LimitsPanel from '../components/overview/LimitsPanel.jsx';
import ModelPanel from '../components/overview/ModelPanel.jsx';
import PeriodTable from '../components/overview/PeriodTable.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';
import useApiResource from '../hooks/useApiResource.js';
import { summariseMonthlyTotals } from '../utils/overviewStats.js';

/** In-page index: anchor id and label of each section, in page order. */
const SECTIONS = [
  ['dataset', 'The dataset'],
  ['charts', 'Explore the data'],
  ['model', 'The model'],
  ['inputs', 'What it reads'],
];

/**
 * A titled page section with an eyebrow number and an optional one-line intro. It rises into
 * view the first time it is scrolled to.
 *
 * @param {{id: string, index: number, title: string, intro?: string, children: import('react').ReactNode}} props Content.
 * @returns {JSX.Element} The section.
 */
function Section({ id, index, title, intro, children }) {
  return (
    <Reveal as="section" id={id} aria-labelledby={`${id}-title`} className="scroll-mt-28">
      <div className="mb-6 flex flex-col gap-2 border-t pt-8">
        <p className="type-eyebrow text-muted-foreground">{String(index).padStart(2, '0')}</p>
        <h2 id={`${id}-title`} className="type-display text-3xl sm:text-4xl">{title}</h2>
        {intro && <p className="max-w-2xl leading-7 text-ink-2">{intro}</p>}
      </div>
      {children}
    </Reveal>
  );
}

/**
 * @returns {JSX.Element} The data and model page.
 */
export default function InsightsPage() {
  const model = useApiResource(getModelCard);
  const monthly = useApiResource(getMonthlyStats);
  const schema = useApiResource(getSchema);
  const totals = useMemo(() => (monthly.data ? summariseMonthlyTotals(monthly.data) : null), [monthly.data]);
  const allFailed = [model, monthly, schema].every((r) => r.status === 'error');
  /** Retry every request that failed. */
  const retryAll = () => [model, monthly, schema].forEach((r) => r.status === 'error' && r.retry());

  return (
    <>
      <PageHeader
        eyebrow="Data & model"
        title="What the model learned, and how well it works"
        description="BAF Base is a synthetic set of one million bank account applications. Look at how fraud is spread across months and groups, where scores fall, and what the model can and cannot do."
      />
      {/* In-page index: plain anchor links, so each section is one keypress away. */}
      <nav aria-label="On this page" className="animate-rise mb-12 flex flex-wrap gap-2" style={{ '--i': 1 }}>
        {SECTIONS.map(([id, label], i) => (
          <a
            key={id}
            href={`#${id}`}
            className="rounded-full border border-line-strong bg-card px-3.5 py-1.5 text-ui text-ink-2 no-underline transition-colors hover:border-input hover:text-foreground"
          >
            <span className="mr-1.5 font-mono text-xs text-muted-foreground">{String(i + 1).padStart(2, '0')}</span>
            {label}
          </a>
        ))}
      </nav>

      {allFailed ? (
        <ErrorNotice error={model.error} what="load the data and model figures" onRetry={retryAll} />
      ) : (
        <div className="flex flex-col gap-20">
          <Section id="dataset" index={1} title="The dataset in figures">
            <div className="flex flex-col gap-4">
              <FactStrip
                totals={totals}
                schema={schema.data}
                loadingStats={monthly.status === 'loading'}
                loadingSchema={schema.status === 'loading'}
                model={model.data}
                loadingModel={model.status === 'loading'}
              />
              {monthly.status === 'error' && (
                <ErrorNotice error={monthly.error} what="load the dataset totals" onRetry={monthly.retry} />
              )}
              <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                <AboutPanel />
                {totals && <div className="flex flex-col gap-2"><PeriodTable totals={totals} /></div>}
              </div>
            </div>
          </Section>

          <Section
            id="charts"
            index={2}
            title="Explore the data"
            intro="Hover for exact figures, drag to zoom, double-click to reset, and switch any chart to a table. The score chart updates as you check applications."
          >
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
              <ChartBoundary what="The monthly chart">
                <Suspense fallback={<Skeleton className="h-[420px] rounded-xl" />}>
                  <MonthlyChart />
                </Suspense>
              </ChartBoundary>
              <ChartBoundary what="The category chart">
                <Suspense fallback={<Skeleton className="h-[420px] rounded-xl" />}>
                  <CategoryChart />
                </Suspense>
              </ChartBoundary>
              {/* The live score chart spans both columns so its markers and thresholds have room. */}
              <div className="min-w-0 lg:col-span-2">
                <ChartBoundary what="The score chart">
                  <Suspense fallback={<Skeleton className="h-[420px] rounded-xl" />}>
                    <ScoreChart />
                  </Suspense>
                </ChartBoundary>
              </div>
            </div>
          </Section>

          <Section
            id="model"
            index={3}
            title="The model and its limits"
            intro="Two review budgets set two thresholds. A stricter budget flags fewer genuine applications but also finds less fraud."
          >
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
              <ModelPanel status={model.status} model={model.data} error={model.error} onRetry={model.retry} />
              <LimitsPanel status={model.status} model={model.data} error={model.error} onRetry={model.retry} />
            </div>
          </Section>

          <Section id="inputs" index={4} title="What the model reads">
            <InputGroups status={schema.status} schema={schema.data} error={schema.error} onRetry={schema.retry} />
          </Section>
        </div>
      )}
    </>
  );
}
