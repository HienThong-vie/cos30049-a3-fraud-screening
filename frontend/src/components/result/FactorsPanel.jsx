/**
 * Explains what raised or lowered the score, with an optional detailed chart.
 */
import { ArrowDown, ArrowUp, ChevronDown } from 'lucide-react';

import { Button } from '../ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card.jsx';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible.jsx';

/**
 * @param {object} props
 * @param {Array<{field: string, label: string, direction: string, contribution: number}>} props.factors Factors from the API.
 * @param {import('react').ReactNode} [props.chartSlot] Optional detailed chart.
 * @returns {JSX.Element} The panel.
 */
export default function FactorsPanel({ factors, chartSlot = null }) {
  let body;
  if (factors.length === 0) {
    body = <p className="text-ui text-muted-foreground">No single input stood out for this application.</p>;
  } else {
    body = (
      <ul aria-label="Top factors" className="flex flex-col">
        {factors.slice(0, 3).map((f) => {
          const up = f.direction === 'increases';
          const Icon = up ? ArrowUp : ArrowDown;
          return (
            <li key={f.field} className="flex flex-wrap items-center gap-2 border-t py-2">
              <span className="min-w-0 flex-[1_1_160px]">{f.label}</span>
              <span className={up ? 'inline-flex items-center gap-1 text-ui text-review-fg' : 'inline-flex items-center gap-1 text-ui text-below-fg'}>
                <Icon aria-hidden className="size-4" />
                {up ? 'Raises the score' : 'Lowers the score'}
              </span>
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <Card role="region" aria-labelledby="why-heading">
      <CardHeader>
        <CardTitle id="why-heading" role="heading" aria-level={2}>Why this score</CardTitle>
        <CardDescription>
          These details had the most influence on the model’s score for this case.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {body}
        {chartSlot && (
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button variant="outline" size="sm">
                View factor chart
                <ChevronDown data-icon="inline-end" aria-hidden />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-3">{chartSlot}</CollapsibleContent>
          </Collapsible>
        )}
      </CardContent>
    </Card>
  );
}
