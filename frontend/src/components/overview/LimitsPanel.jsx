/**
 * "Limits to keep in mind" panel of S01 (OOS03, OOS07, NFR004): what the tool does and does not
 * do, then the fairness note and limitations list from GET /api/model.
 */
import { TriangleAlert } from '@/components/icons.js';

import ErrorNotice from '../ErrorNotice.jsx';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card.jsx';
import { Skeleton } from '../ui/skeleton.jsx';

const DOES = ['Scores one synthetic application at a time.', 'Shows the review threshold and the top factors behind the score.'];
const DOES_NOT = ['It never approves, rejects or blocks an application.', 'A person makes every decision.'];

/**
 * A titled bullet list.
 *
 * @param {{title: string, items: string[]}} props Heading and bullets.
 * @returns {JSX.Element} The list block.
 */
function Bullets({ title, items }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-ui font-semibold">{title}</h3>
      <ul className="flex list-disc flex-col gap-0.5 pl-4 text-ui text-ink-2">
        {items.map((t) => <li key={t}>{t}</li>)}
      </ul>
    </div>
  );
}

/**
 * @param {object} props
 * @param {'loading'|'ready'|'error'} props.status Model card request state.
 * @param {object|null} props.model GET /api/model body.
 * @param {object|null} props.error Normalised error.
 * @param {() => void} props.onRetry Reloads the model card.
 * @returns {JSX.Element} The panel.
 */
export default function LimitsPanel({ status, model, error, onRetry }) {
  let dynamic;
  if (status === 'loading') dynamic = <Skeleton aria-label="Loading limits" className="h-32 rounded-md" />;
  else if (status === 'error') dynamic = <ErrorNotice error={error} what="load the limits" onRetry={onRetry} />;
  else {
    dynamic = (
      <>
        <Alert role="note" variant="warning">
          <TriangleAlert aria-hidden />
          <AlertTitle>Unequal false alarms by age</AlertTitle>
          <AlertDescription><p>{model.fairness_note}</p></AlertDescription>
        </Alert>
        <ul className="flex list-disc flex-col gap-1 pl-4 text-ui text-ink-2">
          {model.limitations.map((l) => <li key={l}>{l}</li>)}
        </ul>
      </>
    );
  }
  return (
    <Card role="region" aria-labelledby="limits-heading">
      <CardHeader>
        <CardTitle id="limits-heading" role="heading" aria-level={3}>Limits to keep in mind</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <Bullets title="What this tool does" items={DOES} />
          <Bullets title="What it does not do" items={DOES_NOT} />
        </div>
        {dynamic}
      </CardContent>
    </Card>
  );
}
