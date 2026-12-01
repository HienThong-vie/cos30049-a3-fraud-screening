/**
 * Home (T16, FR006, FR009, NFR004, OOS03). Answers the first-visit questions in order: what this
 * is, how to try it in one click, how to ask the assistant, how it works, what the words mean
 * and what the model learned from. Scoring an example posts it to /api/predict and opens the
 * result; a question typed here starts the conversation on the Assistant page. Every figure
 * comes from an API response.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { getModelCard } from '../api/model.js';
import { getMonthlyStats } from '../api/stats.js';
import { predict } from '../api/predict.js';
import ChatInput from '../components/chat/ChatInput.jsx';
import { ModeLine } from '../components/chat/ChatPanel.jsx';
import ErrorNotice from '../components/ErrorNotice.jsx';
import { ArrowRight, ArrowUpRight, Sparkle } from '../components/icons.js';
import { Button } from '../components/ui/button.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';
import { Spinner } from '../components/ui/spinner.jsx';
import { EXAMPLES } from '../data/examples.js';
import useApiResource from '../hooks/useApiResource.js';
import useAssistant from '../hooks/useAssistant.js';
import useSchema from '../hooks/useSchema.js';
import { setDraft } from '../utils/draftStore.js';
import { applicationToForm } from '../utils/formModel.js';
import { fmtInt, fmtPercent, summariseMonthlyTotals } from '../utils/overviewStats.js';

/** Quick questions under the home composer; each matches an intent the service answers. */
const QUICK_QUESTIONS = ['What does this tool not do?', 'What does my score mean?', 'How well does the model perform?'];

/** The three steps of a check, in plain words. */
const STEPS = [
  {
    title: 'Describe an application',
    text: 'Fill in the 26 details recorded when someone applies, such as time at their address, the device used and how busy their email has been. Age, income and job are left out on purpose.',
  },
  {
    title: 'Get a model score',
    text: 'The model compares the application with patterns from past fraud and gives a score from 0 to 1. At or above the review threshold it is marked "Needs review".',
  },
  {
    title: 'Understand it, then decide',
    text: 'See which details pushed the score up or down, ask the assistant to explain, and make the call yourself. The tool never approves or rejects anyone.',
  },
];

/** Words used across the app, defined once in plain English. */
const TERMS = [
  ['Model score', 'A number from 0 to 1 that ranks how closely an application resembles past fraud. Higher means more alike. It is not a probability.'],
  ['Review threshold', 'The score at which an application is marked for a person to check. It is set from the FPR budget below.'],
  ['Needs review / Below review threshold', 'The two labels. "Below" does not mean safe: the model misses some fraud.'],
  ['FPR budget', 'The share of genuine applications we accept flagging by mistake: 5% (default) or 1% (stricter, flags fewer).'],
];

/**
 * One large figure with a caption, used in the "What it learned from" strip.
 *
 * @param {{value: string|null, caption: string, loading: boolean}} props Content.
 * @returns {JSX.Element} The figure.
 */
function Fact({ value, caption, loading }) {
  return (
    <div className="flex flex-col gap-2 border-t border-foreground/80 pt-4">
      <dd className="type-display text-4xl tabular-nums sm:text-5xl">
        {loading ? <Skeleton className="h-11 w-3/4" /> : (value ?? '–')}
      </dd>
      <dt className="max-w-[16rem] text-ui text-ink-2">{caption}</dt>
    </div>
  );
}

/**
 * @returns {JSX.Element} The home page.
 */
export default function HomePage() {
  const navigate = useNavigate();
  const assistant = useAssistant();
  const { schema } = useSchema();
  const model = useApiResource(getModelCard);
  const monthly = useApiResource(getMonthlyStats);
  const totals = useMemo(() => (monthly.data ? summariseMonthlyTotals(monthly.data) : null), [monthly.data]);
  const head = model.data?.budgets.find((b) => b.fpr_budget === model.data.headline_budget) ?? null;
  const [scoring, setScoring] = useState(null);
  const [failure, setFailure] = useState(null);
  const abortRef = useRef(null);

  // Cancel a running score when the page is left.
  useEffect(() => () => abortRef.current?.abort(), []);

  /**
   * Score one example and open its result. The example also becomes the in-memory draft, so
   * "Edit and resubmit", the budget switch and the what-if panel work on it.
   *
   * @param {(typeof EXAMPLES)[number]} example The example card.
   */
  const scoreExample = async (example) => {
    setFailure(null);
    setScoring(example.id);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await predict(example.application, 0.05, { signal: controller.signal });
      if (schema) setDraft({ ...applicationToForm(schema.fields, example.application), budget: 0.05 });
      navigate('/result', { state: { result } });
    } catch (err) {
      if (!controller.signal.aborted) setFailure({ error: err, example });
    } finally {
      if (abortRef.current === controller) setScoring(null);
    }
  };

  /** Start a conversation and move to the Assistant page, where the answer appears. */
  const askFromHome = (text) => {
    assistant?.chat.ask(text);
    navigate('/assistant');
  };

  return (
    <div className="flex flex-col gap-24 sm:gap-32">
      {/* 1. What this is, and the two ways in. */}
      <section aria-labelledby="home-title" className="grid grid-cols-[minmax(0,1fr)] items-start gap-10 pt-4 sm:pt-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-14">
        <div className="flex flex-col gap-7">
          <p className="type-eyebrow animate-rise text-muted-foreground">Bank account opening · Fraud screening</p>
          <h1 id="home-title" tabIndex={-1} className="type-display animate-rise text-[3.25rem] outline-none sm:text-7xl lg:text-[5.25rem]" style={{ '--i': 1 }}>
            Does this new account need a <em className="text-review">second look?</em>
          </h1>
          <p className="animate-rise max-w-xl text-lg leading-8 text-ink-2" style={{ '--i': 2 }}>
            Score an account application with a fraud model trained on a million synthetic applications. See the
            result in about a second, see why, and ask the assistant anything about it.
          </p>
          <div className="animate-rise flex flex-wrap items-center gap-3" style={{ '--i': 3 }}>
            <Button asChild size="lg">
              <a href="#examples">Try an example</a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/assess">
                Check my own application
                <ArrowRight data-icon="inline-end" aria-hidden />
              </Link>
            </Button>
          </div>
          <p className="animate-rise text-ui text-muted-foreground" style={{ '--i': 4 }}>
            Decision support only: a fraud analyst makes every call. Synthetic data, nothing you enter is stored.
          </p>
        </div>

        {/* The assistant, on the first screen rather than behind a small button. */}
        <aside aria-labelledby="home-ask" className="animate-rise relative overflow-hidden rounded-2xl border bg-card" style={{ '--i': 2 }}>
          <div aria-hidden className="bg-dotgrid absolute inset-x-0 top-0 h-28 opacity-70" />
          <div className="relative flex flex-col gap-5 p-6 sm:p-7">
            <div className="flex items-center gap-3">
              <span aria-hidden className="flex size-10 items-center justify-center rounded-full bg-foreground text-background">
                <Sparkle weight="fill" className="size-5" />
              </span>
              <div>
                <h2 id="home-ask" className="text-lg font-semibold tracking-[-0.01em]">Ask the assistant</h2>
                <p className="text-ui text-muted-foreground">Questions about fraud, the model or your results.</p>
              </div>
            </div>
            <ModeLine fraudlm={assistant?.fraudlm ?? 'off'} compact />
            <div role="group" aria-label="Quick questions" className="flex flex-col">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => askFromHome(q)}
                  className="group flex items-center justify-between gap-3 border-t py-3 text-left text-[0.9375rem] transition-colors hover:text-foreground"
                >
                  {q}
                  <ArrowUpRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
              ))}
            </div>
            <ChatInput id="home-question" onSend={askFromHome} disabled={!assistant} autoFocus={false} placeholder="Or type your own question" />
          </div>
        </aside>
      </section>

      {/* 2. One click to a real result. */}
      <section id="examples" aria-labelledby="examples-title" className="scroll-mt-24">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="flex max-w-2xl flex-col gap-3">
            <p className="type-eyebrow text-muted-foreground">Start here</p>
            <h2 id="examples-title" className="type-display text-4xl sm:text-5xl">Try an example application</h2>
            <p className="text-base leading-7 text-ink-2">
              Three synthetic applications, each built to test a different kind of case. Score one to see the full
              result, then change it to see what moves the score.
            </p>
          </div>
          <Link to="/assess" className="text-ui text-ink-2 underline decoration-line-strong underline-offset-4 hover:decoration-foreground">
            Or fill in the form yourself
          </Link>
        </div>
        <ol className="flex flex-col border-t">
          {EXAMPLES.map((ex, i) => (
            <li key={ex.id} className="grid gap-4 border-b py-6 sm:grid-cols-[3rem_minmax(0,1fr)_auto] sm:items-center sm:gap-8">
              <span aria-hidden className="type-display text-3xl text-muted-foreground">{String(i + 1).padStart(2, '0')}</span>
              <div className="flex min-w-0 flex-col gap-1.5">
                <h3 className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-lg font-semibold tracking-[-0.01em]">
                  {ex.title}
                  <span className="text-ui font-normal text-muted-foreground">{ex.tag}</span>
                </h3>
                <p className="max-w-2xl text-ink-2">{ex.summary}</p>
              </div>
              <Button
                variant={i === 1 ? 'default' : 'outline'}
                onClick={() => scoreExample(ex)}
                disabled={scoring !== null}
                aria-label={`Score example: ${ex.title}`}
                className="justify-self-start sm:justify-self-end"
              >
                {scoring === ex.id ? <Spinner data-icon="inline-start" /> : null}
                {scoring === ex.id ? 'Scoring…' : 'Score this one'}
                {scoring !== ex.id && <ArrowRight data-icon="inline-end" aria-hidden />}
              </Button>
            </li>
          ))}
        </ol>
        {failure && (
          <ErrorNotice
            error={failure.error}
            what="score this example"
            onRetry={() => scoreExample(failure.example)}
            className="mt-6"
          />
        )}
      </section>

      {/* 3. How a check works, then the words the app uses. */}
      <section aria-labelledby="how-title" className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20">
        <div className="flex flex-col gap-3">
          <p className="type-eyebrow text-muted-foreground">How it works</p>
          <h2 id="how-title" className="type-display text-4xl sm:text-5xl">Three steps, one decision that stays yours</h2>
        </div>
        <ol className="flex flex-col">
          {STEPS.map((s, i) => (
            <li key={s.title} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4 border-t py-6 first:border-t-0 first:pt-0">
              <span aria-hidden className="type-display text-3xl leading-none text-review">{i + 1}</span>
              <div className="flex flex-col gap-1.5">
                <h3 className="text-lg font-semibold tracking-[-0.01em]">{s.title}</h3>
                <p className="leading-7 text-ink-2">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="terms-title" className="rounded-2xl border bg-card p-6 sm:p-10">
        <div className="mb-8 flex flex-col gap-3">
          <p className="type-eyebrow text-muted-foreground">Words you will see</p>
          <h2 id="terms-title" className="type-display text-3xl sm:text-4xl">Four terms explain every result</h2>
        </div>
        <dl className="grid gap-x-12 gap-y-8 md:grid-cols-2">
          {TERMS.map(([term, text]) => (
            <div key={term} className="flex flex-col gap-1.5">
              <dt className="font-semibold">{term}</dt>
              <dd className="leading-7 text-ink-2">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 4. What the model learned from, from the API. */}
      <section aria-labelledby="facts-title">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="flex max-w-2xl flex-col gap-3">
            <p className="type-eyebrow text-muted-foreground">What it learned from</p>
            <h2 id="facts-title" className="type-display text-4xl sm:text-5xl">The data behind every score</h2>
          </div>
          <Button asChild variant="outline">
            <Link to="/insights">
              See the data and model
              <ArrowRight data-icon="inline-end" aria-hidden />
            </Link>
          </Button>
        </div>
        <dl className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          <Fact loading={monthly.status === 'loading'} value={totals ? fmtInt(totals.all.n) : null} caption="synthetic bank account applications, months 0 to 7" />
          <Fact
            loading={monthly.status === 'loading'}
            value={totals ? fmtPercent(totals.all.ratePct) : null}
            caption={totals ? `confirmed fraud (${fmtInt(totals.all.frauds)} applications)` : 'confirmed fraud'}
          />
          <Fact loading={!schema} value={schema ? String(schema.fields.length) : null} caption="details the model reads; age, income and job are not among them" />
          <Fact
            loading={model.status === 'loading'}
            value={head ? `${fmtInt(head.tp)}/${fmtInt(head.fraud_cases)}` : null}
            caption={head ? `fraud cases found in test months 6–7 at the ${head.label} (exploratory)` : 'fraud cases found in the test months'}
          />
        </dl>
        {monthly.status === 'error' && model.status === 'error' && (
          <ErrorNotice error={monthly.error} what="load the dataset figures" onRetry={() => { monthly.retry(); model.retry(); }} className="mt-6" />
        )}
      </section>
    </div>
  );
}
