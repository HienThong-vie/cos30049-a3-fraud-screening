/**
 * Model limitations and fairness figures from GET /api/model.
 */
import { TriangleAlert } from 'lucide-react';

import ErrorNotice from '../ErrorNotice.jsx';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card.jsx';
import { Skeleton } from '../ui/skeleton.jsx';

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
          <AlertTitle>False alarms by age group</AlertTitle>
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
        <CardTitle id="limits-heading" role="heading" aria-level={2}>Model limits</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-ui text-ink-2">
          A fraud analyst makes the final decision. The app cannot approve, reject, or block an application.
        </p>
        {dynamic}
      </CardContent>
    </Card>
  );
}
