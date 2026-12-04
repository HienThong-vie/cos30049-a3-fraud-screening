/**
 * S01 Dataset overview (FR006, FR009, NFR004, OOS03). Loads the model card, the monthly stats
 * and the input schema from the API and shows the key-figure strip, the monthly fraud-rate
 * chart, the model thresholds and metrics, the limits and fairness note, and the input groups.
 * Every number comes from a response. Each request fails on its own; when all three fail the
 * page body becomes one "service not reachable" notice with Retry.
 */
import { ArrowRight, ListFilter, MessageSquareText, ScanLine } from 'lucide-react';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { predict } from '../api/predict.js';
import { getMonthlyStats } from '../api/stats.js';
import { getModelCard } from '../api/model.js';
import { getSchema } from '../api/schema.js';
import ChartBoundary from '../charts/ChartBoundary.jsx';
import { MonthlyChart } from '../charts/lazy.jsx';
import ErrorNotice from '../components/ErrorNotice.jsx';
import AboutPanel from '../components/overview/AboutPanel.jsx';
import FactStrip from '../components/overview/FactStrip.jsx';
import InputGroups from '../components/overview/InputGroups.jsx';
import LimitsPanel from '../components/overview/LimitsPanel.jsx';
import ModelPanel from '../components/overview/ModelPanel.jsx';
import PeriodTable from '../components/overview/PeriodTable.jsx';
import { Button } from '../components/ui/button.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';
import samples from '../data/sampleApplications.json';
import useApiResource from '../hooks/useApiResource.js';
import { setDraft } from '../utils/draftStore.js';
import { applicationToForm } from '../utils/formModel.js';
import { summariseMonthlyTotals } from '../utils/overviewStats.js';

const reviewSample = samples.find(({ id }) => id === 'V02').application;

const resultDetails = [
  { Icon: ScanLine, title: 'Screening outcome', detail: 'See whether the score meets the review cutoff.' },
  { Icon: ListFilter, title: 'What influenced the score', detail: 'See which inputs raised or lowered it.' },
  { Icon: MessageSquareText, title: 'Questions about the result', detail: 'Ask FraudLM to explain the screening.' },
];

/**
 * @returns {JSX.Element} The overview page.
 */
export default function OverviewPage() {
  const navigate = useNavigate();
  const model = useApiResource(getModelCard);
  const monthly = useApiResource(getMonthlyStats);
  const schema = useApiResource(getSchema);
  const totals = useMemo(() => (monthly.data ? summariseMonthlyTotals(monthly.data) : null), [monthly.data]);
  const [scoringSample, setScoringSample] = useState(false);
  const [sampleError, setSampleError] = useState(null);
  const sampleRequest = useRef(null);

  useEffect(() => () => sampleRequest.current?.abort(), []);

  async function trySample() {
    if (sampleRequest.current) return;
    const controller = new AbortController();
    sampleRequest.current = controller;
    const { signal } = controller;
    setScoringSample(true);
    setSampleError(null);
    try {
      const { fields } = schema.data ?? await getSchema({ signal });
      if (signal.aborted) return;
      const budget = model.data?.headline_budget ?? 0.05;
      const result = await predict(reviewSample, budget, { signal });
      if (signal.aborted) return;
      setDraft({ ...applicationToForm(fields, reviewSample), budget });
      navigate('/result', { state: { result, fprBudget: budget } });
    } catch (error) {
      if (!signal.aborted) setSampleError(error);
    } finally {
      sampleRequest.current = null;
      if (!signal.aborted) setScoringSample(false);
    }
  }

  const allFailed = [model, monthly, schema].every((r) => r.status === 'error');
  /** Retry every request that failed. */
  const retryAll = () => [model, monthly, schema].forEach((r) => r.status === 'error' && r.retry());

  const header = (
    <header className="overview-hero mb-7 grid items-center gap-7 rounded-2xl bg-hero p-5 text-white sm:p-8 md:gap-9 min-[1040px]:grid-cols-[minmax(0,1fr)_minmax(290px,0.75fr)] lg:p-9">
      <div className="min-w-0">
        <h1 tabIndex={-1} className="max-w-[16ch] text-[clamp(2rem,4.3vw,3.75rem)] leading-[1.04] font-semibold tracking-[-0.045em] outline-none">
          Screen a bank account application
        </h1>
        <p className="mt-4 max-w-[45ch] text-body leading-relaxed text-hero-muted">
          Use synthetic data to see which applications need a closer look and understand what the model found.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button
            size="lg"
            className="h-11 bg-hero-accent px-4 font-semibold text-hero hover:bg-hero-accent-hover"
            onClick={trySample}
            disabled={scoringSample}
          >
            {scoringSample ? 'Scoring sample…' : 'Try a sample'}
            <ArrowRight data-icon="inline-end" aria-hidden />
          </Button>
          <Button asChild size="lg" variant="outline" className="h-11 border-hero-line bg-transparent px-4 text-white hover:bg-hero-panel hover:text-white">
            <Link to="/assess">Enter an application</Link>
          </Button>
        </div>
      </div>
      <section className="rounded-xl border border-hero-line bg-hero-panel px-4 py-4 sm:px-5" aria-labelledby="screening-preview-title">
        <h2 id="screening-preview-title" className="mb-1 text-sm font-semibold">What you’ll see</h2>
        <ul className="divide-y divide-hero-line">
          {resultDetails.map(({ Icon, title, detail }) => (
            <li key={title} className="flex items-start gap-3 py-3 last:pb-0">
              <span className="grid size-8 shrink-0 place-items-center rounded-md bg-hero text-hero-accent">
                <Icon aria-hidden className="size-4" />
              </span>
              <div>
                <p className="text-ui font-semibold">{title}</p>
                <p className="text-xs leading-relaxed text-hero-muted">{detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </header>
  );
  const sampleNotice = sampleError && (
    <ErrorNotice error={sampleError} what="score the sample" onRetry={trySample} className="mb-4" />
  );

  if (allFailed) {
    return (
      <>
        {header}
        {sampleNotice}
        <ErrorNotice error={model.error} what="load the overview" onRetry={retryAll} />
      </>
    );
  }

  return (
    <>
      {header}
      {sampleNotice}
      <h2 className="mb-3 text-xl font-semibold tracking-tight">About the dataset and model</h2>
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
        <div className="flex min-w-0 flex-col gap-4">
          <AboutPanel />
          <LimitsPanel status={model.status} model={model.data} error={model.error} onRetry={model.retry} />
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-4">
        <ModelPanel status={model.status} model={model.data} error={model.error} onRetry={model.retry} />
        <InputGroups status={schema.status} schema={schema.data} error={schema.error} onRetry={schema.retry} />
      </div>
    </>
  );
}
