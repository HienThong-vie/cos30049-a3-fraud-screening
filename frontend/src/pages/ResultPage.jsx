/**
 * S03 Screening result (FR004, FR005, FR010, NFR004). Shows the POST /api/predict response
 * handed over in router state. A direct visit or refresh has no state, so it shows an empty
 * state: results and form values are never stored. The budget switch re-scores the in-memory
 * draft with record:false (Q2, Q11). The what-if panel (T12) tries changed entries the same way.
 */
import { Box, Button, Skeleton, Typography } from '@mui/material';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate, useParams } from 'react-router-dom';

import { predict } from '../api/predict.js';
import ChartBoundary from '../charts/ChartBoundary.jsx';
import { FactorChart } from '../charts/lazy.jsx';
import ErrorNotice from '../components/ErrorNotice.jsx';
import PageHeader from '../components/PageHeader.jsx';
import BudgetSwitch from '../components/result/BudgetSwitch.jsx';
import FactorsPanel from '../components/result/FactorsPanel.jsx';
import OutcomePanel from '../components/result/OutcomePanel.jsx';
import ResultNotices from '../components/result/ResultNotices.jsx';
import WhatIfPanel from '../components/result/WhatIfPanel.jsx';
import useSchema from '../hooks/useSchema.js';
import useSlowFlag from '../hooks/useSlowFlag.js';
import { T } from '../theme/tokens.js';
import { setCurrentResult } from '../utils/currentResult.js';
import { clearDraft, getDraft } from '../utils/draftStore.js';
import { buildApplication } from '../utils/formModel.js';


/**
 * Empty state for a direct visit or refresh (S05.7).
 *
 * @returns {JSX.Element} Message plus a link to Assess.
 */
function NoResult() {
  return (
    <>
      <PageHeader title="Screening result" description="Model score, review threshold and top factors." />
      <Box role="status" sx={{ p: 3, border: `1px solid ${T.line}`, borderRadius: 2, bgcolor: T.surface }}>
        <Typography variant="h2" component="h2">No result yet</Typography>
        <Typography variant="body2" sx={{ color: T.ink3, my: 1 }}>
          Assess an application to see its model score here. Results are not stored, so a refresh clears this page.
        </Typography>
        <Button component={RouterLink} to="/assess" variant="contained">Assess an application</Button>
      </Box>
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
    if (state?.result) navigate(location.pathname, { replace: true, state: null });
  }, [state, navigate, location.pathname]);

  // Share the open result with the chat drawer; cleared when the page is left so a closed result is never sent.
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
  return (
    <>
      <PageHeader
        title="Screening result"
        description="The model score ranks how closely this application resembles past fraud cases. It supports your review and does not replace it."
        action={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button variant="contained" onClick={() => navigate('/assess')}>Edit and resubmit</Button>
            <Button variant="outlined" onClick={() => { clearDraft(); navigate('/assess'); }}>New application</Button>
          </Box>
        }
      />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '3fr 2fr' }, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 2, minWidth: 0 }}>
          <Box>
            <OutcomePanel result={result} updating={busy} />
            <BudgetSwitch value={result.fpr_budget} onChange={rescore} busy={busy} unavailable={!canRescore} />
            {busy && slow && (
              <Typography variant="body2" role="status" sx={{ color: T.ink3 }}>Still working. The service is slower than usual…</Typography>
            )}
            {error && (
              <Box sx={{ mt: 1 }}>
                <ErrorNotice error={error} what="update the budget" onRetry={() => rescore(pendingBudget.current)} note="The previous result is still shown." />
              </Box>
            )}
          </Box>
          <FactorsPanel
            factors={result.factors ?? []}
            chartSlot={(result.factors ?? []).length > 0 && (
              <ChartBoundary what="The factor chart">
                <Suspense fallback={<Skeleton variant="rounded" height={220} sx={{ mt: 1 }} />}>
                  <FactorChart factors={result.factors} />
                </Suspense>
              </ChartBoundary>
            )}
          />
          {schema && <WhatIfPanel result={result} fields={schema.fields} draft={getDraft()} />}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <ResultNotices notice={result.notice} />
          <Button component={RouterLink} to="/insights" variant="outlined" sx={{ mt: 2 }}>See where this score sits</Button>
        </Box>
      </Box>
    </>
  );
}
