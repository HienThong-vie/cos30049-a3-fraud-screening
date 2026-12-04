/**
 * Key-figure strip of S01 (FR006): applications, confirmed fraud, model inputs, months covered,
 * fraud cases found and PR-AUC. Values come from the API; skeletons show while they load.
 */
import { Skeleton } from '../ui/skeleton.jsx';
import { fmtInt, fmtPercent } from '../../utils/overviewStats.js';

/**
 * One cell: label, figure and a note.
 *
 * @param {{label: string, value: import('react').ReactNode, note: string, loading: boolean}} props Cell content.
 * @returns {JSX.Element} A term and its description inside the definition list.
 */
function Cell({ label, value, note, loading }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card px-3.5 py-3 shadow-xs sm:px-4">
      <dt className="text-xs font-semibold text-ink-2">{label}</dt>
      <dd className="font-mono text-lg leading-tight font-medium text-foreground tabular-nums sm:text-xl xl:text-2xl">
        {loading ? <Skeleton aria-label={`Loading ${label}`} className="h-7 w-3/5" /> : value}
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
      className="mb-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 min-[1280px]:grid-cols-6"
    >
      <Cell
        label="Applications"
        loading={loadingStats}
        value={totals ? fmtInt(totals.all.n) : '–'}
        note={totals ? `${fmtInt(totals.dev.n)} development, ${fmtInt(totals.test.n)} test` : 'Not available'}
      />
      <Cell
        label="Confirmed fraud"
        loading={loadingStats}
        value={totals ? fmtInt(totals.all.frauds) : '–'}
        note={totals ? `${fmtPercent(totals.all.ratePct)} of applications` : 'Not available'}
      />
      <Cell
        label="Model inputs"
        loading={loadingSchema}
        value={schema ? fmtInt(schema.fields.length) : '–'}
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
        value={head ? `${fmtInt(head.tp)} of ${fmtInt(head.fraud_cases)}` : '–'}
        note={head ? `at the ${head.label}, test months 6–7` : 'Not available'}
      />
      <Cell
        label="PR-AUC"
        loading={loadingModel}
        value={head ? head.pr_auc.toFixed(4) : '–'}
        note={head ? 'test months 6–7, exploratory' : 'Not available'}
      />
    </dl>
  );
}
