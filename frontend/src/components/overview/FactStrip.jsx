/**
 * KPI tiles of S01 (FR006): applications, confirmed fraud, model inputs and months covered.
 * Every value is derived from the API responses passed in; while they load, skeletons show.
 */
import { Box, Skeleton, Typography } from '@mui/material';

import { MONO, T } from '../../theme/tokens.js';
import { fmtInt, fmtPercent } from '../../utils/overviewStats.js';

/**
 * One tile: label, big figure and a note.
 *
 * @param {{label: string, value: import('react').ReactNode, note: string, loading: boolean}} props Tile content.
 * @returns {JSX.Element} A tile inside the definition list.
 */
function Tile({ label, value, note, loading }) {
  return (
    <Box sx={{ p: 2, bgcolor: T.surface, border: `1px solid ${T.line}`, borderRadius: 2, minWidth: 0 }}>
      <Typography component="dt" variant="overline" sx={{ color: T.ink3, display: 'block' }}>{label}</Typography>
      <Typography component="dd" sx={{ m: 0, fontFamily: MONO, fontSize: { xs: '1.125rem', sm: '1.5rem' }, fontWeight: 500, color: T.ink }}>
        {loading ? <Skeleton width="60%" aria-label={`Loading ${label}`} /> : value}
      </Typography>
      <Typography component="dd" variant="body2" sx={{ m: 0, color: T.ink3 }}>
        {loading ? <Skeleton width="80%" /> : note}
      </Typography>
    </Box>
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
 * @returns {JSX.Element} The four tiles.
 */
export default function FactStrip({ totals, schema, loadingStats, loadingSchema, model = null, loadingModel = false }) {
  // Headline budget row: its tp and fraud_cases give "found of total"; PR-AUC is the same at every budget.
  const head = model?.budgets.find((b) => b.fpr_budget === model.headline_budget) ?? null;
  const range = (r) => `${r[0]}–${r[1]}`;
  return (
    <Box
      component="dl"
      aria-label="Dataset facts"
      sx={{ display: 'grid', gap: 1.5, m: 0, mb: 2, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(6, minmax(0, 1fr))' } }}
    >
      <Tile
        label="Applications"
        loading={loadingStats}
        value={totals ? fmtInt(totals.all.n) : '–'}
        note={totals ? `${fmtInt(totals.dev.n)} development, ${fmtInt(totals.test.n)} test` : 'Not available'}
      />
      <Tile
        label="Confirmed fraud"
        loading={loadingStats}
        value={totals ? fmtInt(totals.all.frauds) : '–'}
        note={totals ? `${fmtPercent(totals.all.ratePct)} of applications` : 'Not available'}
      />
      <Tile
        label="Model inputs"
        loading={loadingSchema}
        value={schema ? fmtInt(schema.fields.length) : '–'}
        note={schema ? `in ${schema.sections.length} groups` : 'Not available'}
      />
      <Tile
        label="Months covered"
        loading={loadingStats}
        value={totals ? range([totals.devRange[0], totals.testRange[1]]) : '–'}
        note={totals ? `Development ${range(totals.devRange)}, test ${range(totals.testRange)}` : 'Not available'}
      />
      <Tile
        label="Fraud cases found"
        loading={loadingModel}
        value={head ? `${fmtInt(head.tp)} of ${fmtInt(head.fraud_cases)}` : '–'}
        note={head ? `at the ${head.label}, test months 6–7` : 'Not available'}
      />
      <Tile
        label="PR-AUC"
        loading={loadingModel}
        value={head ? head.pr_auc.toFixed(4) : '–'}
        note={head ? 'test months 6–7, exploratory' : 'Not available'}
      />
    </Box>
  );
}
