/**
 * S03 Screening result (FR004, FR005, FR010, NFR004, T16). Shows the POST /api/predict response
 * handed over in router state: the verdict with score, threshold and budget switch first, then
 * the factors behind the score, the assistant beside them for questions about this result, the
 * what-if panel and the notices. A direct visit or refresh has no state, so it shows an empty
 * state: results and form values are never stored. The budget switch re-scores the in-memory
 * draft with record:false (Q2, Q11). The what-if panel (T12) tries changed entries the same way.
 * The blocks rise in one after another under the verdict (T17).
 */
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate, useParams } from 'react-router-dom';

import { predict } from '../api/predict.js';
import ChartBoundary from '../charts/ChartBoundary.jsx';
import { FactorChart } from '../charts/lazy.jsx';
import ChatPanel, { ModeLine } from '../components/chat/ChatPanel.jsx';
import ErrorNotice from '../components/ErrorNotice.jsx';
import { ArrowRight, ClipboardList, FilePlus2, PencilLine, Sparkle } from '../components/icons.js';
import BudgetSwitch from '../components/result/BudgetSwitch.jsx';
import FactorsPanel from '../components/result/FactorsPanel.jsx';
import OutcomePanel from '../components/result/OutcomePanel.jsx';
import ResultNotices from '../components/result/ResultNotices.jsx';
import WhatIfPanel from '../components/result/WhatIfPanel.jsx';
import { Button } from '../components/ui/button.jsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';
import useAssistant from '../hooks/useAssistant.js';
import useSchema from '../hooks/useSchema.js';
import useSlowFlag from '../hooks/useSlowFlag.js';
import { setCurrentResult } from '../utils/currentResult.js';
import { clearDraft, getDraft } from '../utils/draftStore.js';
import { buildApplication } from '../utils/formModel.js';

/** Page title shared by the empty and the filled page. */
const TITLE = 'Screening result';

/**
 * Empty state for a direct visit or refresh (S05.7).
 *
 * @returns {JSX.Element} Message plus a link to the form.
 */
function NoResult() {
  return (
    <div className="flex flex-col gap-8 pt-4 sm:pt-8">
      <h1 tabIndex={-1} className="type-display text-[2.5rem] outline-none sm:text-[3.25rem]">{TITLE}</h1>
      <Empty role="status" className="rounded-2xl border border-dashed bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon"><ClipboardList aria-hidden /></EmptyMedia>
          <EmptyTitle>No result yet</EmptyTitle>
          <EmptyDescription>
            Check an application to see its model score here. Results are not stored, so a refresh clears this page.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row flex-wrap justify-center">
          <Button asChild>
            <RouterLink to="/assess">Check an application</RouterLink>
          </Button>
          <Button asChild variant="outline">
            <RouterLink to="/">Try an example</RouterLink>
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  );
}

/**
 * The assistant beside the result, answering with this result's summary as context. Only shown
 * inside the app shell, which owns the conversation.
 *
 * @param {{result: object}} props The open result.
 * @returns {JSX.Element|null} The panel.
 */
function AskAboutResult({ result }) {
  const assistant = useAssistant();
  if (!assistant) return null;
  return (
    <section aria-labelledby="ask-result-title" className="flex flex-col gap-4 rounded-2xl border bg-card p-6">
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
          <Sparkle weight="fill" className="size-4" />
        </span>
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 id="ask-result-title" className="text-lg font-semibold tracking-[-0.01em]">Ask about this result</h2>
          <ModeLine fraudlm={assistant.fraudlm} compact />
        </div>
      </div>
      <ChatPanel chat={assistant.chat} result={result} fraudlm={assistant.fraudlm} variant="inline" />
    </section>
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
    if (state?.result) navigate(location.pathname, { replace: true, state: null });
  }, [state, navigate, location.pathname]);

  // Share the open result with the assistant; cleared when the page is left.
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
  const budgetControls = (
    <div className="flex flex-col gap-2">
      <BudgetSwitch value={result.fpr_budget} onChange={rescore} busy={busy} unavailable={!canRescore} />
      {busy && slow && (
        <p role="status" className="text-ui text-muted-foreground">Still working. The service is slower than usual…</p>
      )}
      {error && (
        <ErrorNotice error={error} what="update the budget" onRetry={() => rescore(pendingBudget.current)} note="The previous result is still shown." />
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4 pt-2 sm:pt-4">
        <div className="flex flex-col gap-1">
          <p className="type-eyebrow text-muted-foreground">Check an application</p>
          <h1 tabIndex={-1} className="text-xl font-semibold tracking-[-0.01em] outline-none">{TITLE}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => navigate('/assess')}>
            <PencilLine data-icon="inline-start" aria-hidden />
            Edit and resubmit
          </Button>
          <Button variant="outline" onClick={() => { clearDraft(); navigate('/assess'); }}>
            <FilePlus2 data-icon="inline-start" aria-hidden />
            New application
          </Button>
        </div>
      </header>

      <OutcomePanel result={result} updating={busy} controls={budgetControls} />

      {/* Phones read factors, then the assistant, then what-if; wide screens keep the assistant
          in its own column beside the factors and what-if. */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="animate-rise min-w-0 lg:col-start-1 lg:row-start-1" style={{ '--i': 3 }}>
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
        </div>
        <div
          className="animate-rise flex min-w-0 flex-col gap-6 lg:sticky lg:top-[calc(var(--topbar-h)+1.5rem)] lg:col-start-2 lg:row-span-3 lg:row-start-1"
          style={{ '--i': 4 }}
        >
          <AskAboutResult result={result} />
          <ResultNotices notice={result.notice} />
          <Button asChild variant="outline" className="self-start">
            <RouterLink to="/insights#charts">
              See where this score sits
              <ArrowRight data-icon="inline-end" aria-hidden />
            </RouterLink>
          </Button>
        </div>
        {schema && (
          <div className="animate-rise min-w-0 lg:col-start-1 lg:row-start-2" style={{ '--i': 5 }}>
            <WhatIfPanel result={result} fields={schema.fields} draft={getDraft()} />
          </div>
        )}
      </div>
    </div>
  );
}
