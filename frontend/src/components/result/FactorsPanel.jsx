/**
 * "Why this score" panel of S03 (FR005): the factor chart (T11) when there are factors, or a
 * plain list and an empty state otherwise. Only model inputs appear here; age, income and
 * employment are never model inputs (OOS07).
 */
import { ArrowDown, ArrowUp } from '@/components/icons.js';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card.jsx';

/**
 * @param {object} props
 * @param {Array<{field: string, label: string, direction: string, contribution: number}>} props.factors Factors from the API.
 * @param {import('react').ReactNode} [props.chartSlot] Optional chart rendered in place of the list.
 * @returns {JSX.Element} The panel.
 */
export default function FactorsPanel({ factors, chartSlot = null }) {
  let body;
  // One presentation only: when the chart is shown it carries the text summary and the table view.
  if (chartSlot) body = chartSlot;
  else if (factors.length === 0) {
    body = <p className="text-ui text-muted-foreground">No single input stood out for this application.</p>;
  } else {
    body = (
      <ul aria-label="Top factors" className="flex flex-col">
        {factors.map((f) => {
          const up = f.direction === 'increases';
          const Icon = up ? ArrowUp : ArrowDown;
          return (
            <li key={f.field} className="flex flex-wrap items-center gap-2 border-t py-2">
              <span className="min-w-0 flex-[1_1_160px]">{f.label}</span>
              <span className={up ? 'inline-flex items-center gap-1 text-ui text-review-fg' : 'inline-flex items-center gap-1 text-ui text-below-fg'}>
                <Icon aria-hidden className="size-4" />
                {up ? 'Raises the score' : 'Lowers the score'}
              </span>
              <span className="min-w-16 text-right font-mono">{f.contribution > 0 ? '+' : ''}{Number(f.contribution).toFixed(2)}</span>
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <Card role="region" aria-labelledby="why-heading">
      <CardHeader>
        <CardTitle id="why-heading" role="heading" aria-level={2} className="text-lg tracking-[-0.01em]">Why this score</CardTitle>
        <CardDescription className="max-w-xl">
          The details that moved this score most. Longer bars moved it more (contributions in log-odds, grouped back
          to the 26 inputs). Age, income and employment status are not model inputs, so they never appear here.
        </CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
