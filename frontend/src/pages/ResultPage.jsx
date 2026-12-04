/**
 * S03 Screening result (FR004, FR005, FR010, NFR004). Shows the POST /api/predict response
 * handed over in router state. A direct visit or refresh has no state, so it shows an empty
 * state: results and form values are never stored. The budget switch re-scores the in-memory
 * draft with record:false (Q2, Q11). The what-if panel (T12) tries changed entries the same way.
 */
import { ArrowRight, ClipboardList, FilePlus2, MessageSquare, PencilLine } from 'lucide-react';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate, useParams } from 'react-router-dom';

import { predict } from '../api/predict.js';
import ChartBoundary from '../charts/ChartBoundary.jsx';
import { FactorChart } from '../charts/lazy.jsx';
import ErrorNotice from '../components/ErrorNotice.jsx';
import LabelBadge from '../components/LabelBadge.jsx';
import PageHeader from '../components/PageHeader.jsx';
import BudgetSwitch from '../components/result/BudgetSwitch.jsx';
import FactorsPanel from '../components/result/FactorsPanel.jsx';
import OutcomePanel from '../components/result/OutcomePanel.jsx';
import ResultNotices from '../components/result/ResultNotices.jsx';
import WhatIfPanel from '../components/result/WhatIfPanel.jsx';
import { Button } from '../components/ui/button.jsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';
import useSchema from '../hooks/useSchema.js';
import useSlowFlag from '../hooks/useSlowFlag.js';
import { setCurrentResult } from '../utils/currentResult.js';
import { clearDraft, getDraft } from '../utils/draftStore.js';
import { buildApplication } from '../utils/formModel.js';

/** Header text shared by the empty and the filled page. */
const TITLE = 'Screening result';

/**
 * Empty state for a direct visit or refresh (S05.7).
 *
 * @returns {JSX.Element} Message plus a link to Assess.
 */
function NoResult() {
  return (
    <>
      <PageHeader title={TITLE} description="See the score, review cutoff and the inputs that influenced the result." />
      <Empty role="status" className="rounded-lg border border-dashed bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon"><ClipboardList aria-hidden /></EmptyMedia>
          <EmptyTitle>No result yet</EmptyTitle>
          <EmptyDescription>
            Assess an application to see its model score here. Results are not stored, so a refresh clears this page.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <RouterLink to="/assess">Assess an application</RouterLink>
          </Button>
        </EmptyContent>
      </Empty>
    </>
  );
}

/**
 * @returns {JSX.Element} The result page.
 */
export default function ResultPage() {
  const { id } = useParams();
  const location = useLocation();
  const { state } = location;
  const navigate = useNavigate();
  const { schema } = useSchema();
  const initial = state?.result && (!id || state.result.id === id) ? state.result : null;
  const [result, setResult] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const slow = useSlowFlag(busy);
  const abortRef = useRef(null);
  const pendingBudget = useRef(null);

  // Drop the router state once it is captured: the browser keeps history state across a
  // refresh, and a refresh must show the empty state because results are never stored.
  useEffect(() => {
    if (state?.result) {
      navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: null });
    }
  }, [state, navigate, location.pathname, location.search, location.hash]);

  // Share the open result with the chat panel; cleared when the page is left so a closed result is never sent.
  useEffect(() => {
    setCurrentResult(result);
    return () => setCurrentResult(null);
  }, [result]);

  // Cancel a running re-score when the page is left.
  useEffect(() => () => abortRef.current?.abort(), []);

  /** Re-score the in-memory draft under a budget, without adding a history entry. */
  const rescore = useCallback(async (budget) => {
    const draft = getDraft();
    if (!draft || !schema) return;
    pendingBudget.current = budget;
    setError(null);
    setBusy(true);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const application = buildApplication(schema.fields, draft.values, draft.notRecorded);
      const next = await predict(application, budget, { signal: controller.signal, record: false });
      setResult(next);
    } catch (err) {
      if (!controller.signal.aborted) setError(err);
    } finally {
      if (abortRef.current === controller) setBusy(false);
    }
  }, [schema]);

  if (!result) return <NoResult />;

  const canRescore = Boolean(getDraft()) && Boolean(schema);
  const chatParams = new URLSearchParams(location.search);
  chatParams.set('panel', 'chat');
  chatParams.delete('prediction');
  return (
    <>
      <PageHeader
        eyebrow={TITLE}
        title={<LabelBadge label={result.label} size="lg" className="text-2xl [&>svg]:size-5" />}
        action={(
          <>
            <Button variant="outline" onClick={() => navigate('/assess')}>
              <PencilLine data-icon="inline-start" aria-hidden />
              Edit and resubmit
            </Button>
            <Button variant="ghost" onClick={() => { clearDraft(); navigate('/assess'); }}>
              <FilePlus2 data-icon="inline-start" aria-hidden />
              New application
            </Button>
          </>
        )}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <OutcomePanel result={result} updating={busy} />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-accent px-4 py-3.5 sm:px-5">
            <p className="text-ui font-medium text-accent-foreground">Try asking “Which inputs raised the score?”</p>
            <Button asChild>
              <RouterLink to={{ search: chatParams.toString(), hash: location.hash }}>
                <MessageSquare data-icon="inline-start" aria-hidden />
                Ask about this result
              </RouterLink>
            </Button>
          </div>
          <FactorsPanel
            factors={result.factors ?? []}
            chartSlot={(result.factors ?? []).length > 0 && (
              <ChartBoundary what="The factor chart">
                <Suspense fallback={<Skeleton className="h-56 rounded-md" />}>
                  <FactorChart factors={result.factors} />
                </Suspense>
              </ChartBoundary>
            )}
          />
          <div className="rounded-xl border bg-card p-4 shadow-xs">
            <details>
              <summary className="cursor-pointer text-ui font-semibold">Advanced options</summary>
              <div className="mt-3">
                <BudgetSwitch value={result.fpr_budget} onChange={rescore} busy={busy} unavailable={!canRescore} />
              </div>
            </details>
            {busy && slow && (
              <p role="status" className="mt-2 text-ui text-muted-foreground">Still working. The service is slower than usual…</p>
            )}
            {error && (
              <ErrorNotice error={error} what="update the budget" onRetry={() => rescore(pendingBudget.current)} note="The previous result is still shown." className="mt-2" />
            )}
          </div>
          {schema && <WhatIfPanel result={result} fields={schema.fields} draft={getDraft()} />}
        </div>
        <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-[calc(var(--topbar-h)+1.5rem)]">
          <ResultNotices notice={result.notice} />
          <Button asChild variant="outline" className="self-start">
            <RouterLink to="/insights">
              See where this score sits
              <ArrowRight data-icon="inline-end" aria-hidden />
            </RouterLink>
          </Button>
        </div>
      </div>
    </>
  );
}
