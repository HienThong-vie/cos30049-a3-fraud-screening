/**
 * "The model" panel of S01 (FR005, FR006): model name, review thresholds and test-month metrics
 * at both false-positive budgets, all from GET /api/model. Has its own loading and error
 * states so the rest of the page still renders when only the model card fails.
 */
import ErrorNotice from '../ErrorNotice.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card.jsx';
import { Skeleton } from '../ui/skeleton.jsx';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '../ui/table.jsx';
import ScrollHint from './ScrollHint.jsx';

/** @param {number} v Fraction. @param {number} d Decimals. @returns {string} Percent text. */
const pct = (v, d) => `${(v * 100).toFixed(d)}%`;

/** Column headings; every column after the first holds figures and is right-aligned. */
const HEADS = ['Budget', 'Review threshold', 'Recall', 'False-positive rate', 'Precision'];

/**
 * @param {object} props
 * @param {'loading'|'ready'|'error'} props.status Request state.
 * @param {object|null} props.model GET /api/model body.
 * @param {object|null} props.error Normalised error.
 * @param {() => void} props.onRetry Reloads the model card.
 * @returns {JSX.Element} The panel.
 */
export default function ModelPanel({ status, model, error, onRetry }) {
  let body;
  if (status === 'loading') {
    body = <Skeleton aria-label="Loading the model card" className="h-40 rounded-md" />;
  } else if (status === 'error') {
    body = <ErrorNotice error={error} what="load the model card" onRetry={onRetry} />;
  } else {
    // Headline budget row: tp and fraud_cases give "found of total"; PR-AUC and ROC-AUC are shared by every budget.
    const head = model.budgets.find((b) => b.fpr_budget === model.headline_budget) ?? model.budgets[0];
    body = (
      <>
        <Table
          aria-label="Review threshold and test-month results by budget"
          className="min-w-[520px]"
          containerProps={{ tabIndex: 0, role: 'region', 'aria-label': 'Thresholds and test-month results, scrollable' }}
          containerClassName="rounded-md border"
        >
          <TableCaption className="px-3 pb-2">
            PR-AUC {head.pr_auc.toFixed(4)}, ROC-AUC {head.roc_auc.toFixed(4)}. At the {head.label}, {head.tp.toLocaleString('en-US')} of{' '}
            {head.fraud_cases.toLocaleString('en-US')} fraud cases were found. Test months 6 to 7. These months were inspected during development, so treat the figures as exploratory.
          </TableCaption>
          <TableHeader>
            <TableRow>
              {HEADS.map((h, i) => <TableHead key={h} className={i ? 'text-right' : ''}>{h}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {model.budgets.map((b) => (
              <TableRow key={b.fpr_budget}>
                <TableHead scope="row" className="h-auto bg-transparent text-ui font-medium text-foreground">
                  {b.label}{b.fpr_budget === model.headline_budget ? ' (default)' : ''}
                </TableHead>
                <TableCell className="text-right font-mono">{b.threshold.toFixed(3)}</TableCell>
                <TableCell className="text-right font-mono">{pct(b.test_recall, 2)}</TableCell>
                <TableCell className="text-right font-mono">{pct(b.test_fpr, 3)}</TableCell>
                <TableCell className="text-right font-mono">{pct(b.test_precision, 2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <ScrollHint />
      </>
    );
  }
  return (
    <Card role="region" aria-labelledby="model-heading">
      <CardHeader>
        <CardTitle id="model-heading" role="heading" aria-level={2}>The model</CardTitle>
        {model && (
          <CardDescription>
            {model.name}, {model.experiment.replace(/_/g, ' ')} (Assignment 2 champion). The model score ranks
            applications. An application at or above the review threshold is labelled &quot;Needs review&quot;.
          </CardDescription>
        )}
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
