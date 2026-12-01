/**
 * Key-figure strip of the dataset overview (FR006): applications, confirmed fraud, model inputs,
 * months covered, fraud cases found and PR-AUC. One joined strip with hairline dividers, figures
 * in the display serif (T16). Every value is derived from the API responses passed in; skeletons show while
 * they load. The counts and PR-AUC count up to their values when the strip comes into view (T17).
 */
import CountUp from '../CountUp.jsx';
import { Skeleton } from '../ui/skeleton.jsx';
import { fmtInt, fmtPercent } from '../../utils/overviewStats.js';

/** Whole numbers while a figure counts, with thousands separators. */
const fmtCount = (n) => fmtInt(Math.round(n));

/**
 * One cell: label, figure and a note.
 *
 * @param {{label: string, value: import('react').ReactNode, note: string, loading: boolean}} props Cell content.
 * @returns {JSX.Element} A term and its description inside the definition list.
 */
function Cell({ label, value, note, loading }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 bg-card px-5 py-5">
      <dt className="type-eyebrow text-muted-foreground">{label}</dt>
      <dd className="type-display text-3xl text-foreground tabular-nums sm:text-[2.5rem]">
        {loading ? <Skeleton aria-label={`Loading ${label}`} className="h-9 w-3/5" /> : value}
      </dd>
      <dd className="text-xs text-muted-foreground">
        {loading ? <Skeleton className="h-4 w-4/5" /> : note}
      </dd>
    </div>
  );
}

/**
 * @param {object} props
 * @param {object|null} props.totals Result of summariseMonthlyTotals, or null while loading or failed.
 * @param {object|null} props.schema GET /api/schema body, or null.
 * @param {boolean} props.loadingStats True while the monthly stats load.
 * @param {boolean} props.loadingSchema True while the schema loads.
 * @param {object|null} [props.model] GET /api/model body, or null while loading or failed.
 * @param {boolean} [props.loadingModel] True while the model card loads.
 * @returns {JSX.Element} The six cells.
 */
export default function FactStrip({ totals, schema, loadingStats, loadingSchema, model = null, loadingModel = false }) {
  // Headline budget row: its tp and fraud_cases give "found of total"; PR-AUC is the same at every budget.
  const head = model?.budgets.find((b) => b.fpr_budget === model.headline_budget) ?? null;
  const range = (r) => `${r[0]}–${r[1]}`;
  return (
    <dl
      aria-label="Dataset facts"
      // gap-px over a border-coloured background draws the hairline dividers between cells.
      className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-3 lg:grid-cols-6"
    >
      <Cell
        label="Applications"
        loading={loadingStats}
        value={totals ? <CountUp value={totals.all.n} format={fmtCount} /> : '–'}
        note={totals ? `${fmtInt(totals.dev.n)} development, ${fmtInt(totals.test.n)} test` : 'Not available'}
      />
      <Cell
        label="Confirmed fraud"
        loading={loadingStats}
        value={totals ? <CountUp value={totals.all.frauds} format={fmtCount} /> : '–'}
        note={totals ? `${fmtPercent(totals.all.ratePct)} of applications` : 'Not available'}
      />
      <Cell
        label="Model inputs"
        loading={loadingSchema}
        value={schema ? <CountUp value={schema.fields.length} format={fmtCount} /> : '–'}
        note={schema ? `in ${schema.sections.length} groups` : 'Not available'}
      />
      <Cell
        label="Months covered"
        loading={loadingStats}
        value={totals ? range([totals.devRange[0], totals.testRange[1]]) : '–'}
        note={totals ? `Development ${range(totals.devRange)}, test ${range(totals.testRange)}` : 'Not available'}
      />
      <Cell
        label="Fraud cases found"
        loading={loadingModel}
        value={head ? <CountUp value={head.tp} format={(v) => `${fmtCount(v)} of ${fmtInt(head.fraud_cases)}`} /> : '–'}
        note={head ? `at the ${head.label}, test months 6–7` : 'Not available'}
      />
      <Cell
        label="PR-AUC"
        loading={loadingModel}
        value={head ? <CountUp value={head.pr_auc} format={(v) => v.toFixed(4)} /> : '–'}
        note={head ? 'test months 6–7, exploratory' : 'Not available'}
      />
    </dl>
  );
}
