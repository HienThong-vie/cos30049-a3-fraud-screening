/**
 * "About the data" panel of S01 (FR006, NFR004): target, split, source, licence, why plain
 * accuracy misleads on rare fraud, and the synthetic-data and nothing-stored notice.
 * Copy only; the counts live in the fact strip and period table.
 */
import { DatabaseZap } from '@/components/icons.js';

import { Alert, AlertDescription } from '../ui/alert.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card.jsx';

const FACTS = [
  ['Target', 'fraud_bool: the application was later confirmed as fraud.'],
  ['Split', 'The development months trained the model. The test months were held back to test it.'],
  ['Source', 'Jesus et al. 2022, Bank Account Fraud (BAF) suite, Base variant.'],
  ['Licence', 'CC BY-NC-SA 4.0, non-commercial educational use.'],
];

/**
 * @returns {JSX.Element} The panel.
 */
export default function AboutPanel() {
  return (
    <Card role="region" aria-labelledby="about-heading">
      <CardHeader>
        <CardTitle id="about-heading" role="heading" aria-level={3}>About the data</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-ui">
          {FACTS.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-semibold text-muted-foreground">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col gap-1">
          <h3 className="text-ui font-semibold">Why accuracy misleads here</h3>
          <p className="text-ui text-ink-2">
            Fraud is rare, so a tool that flagged nothing would still look accurate. The model is judged by how many
            fraud cases it finds at a fixed false-alarm budget instead.
          </p>
        </div>
        <Alert role="note" variant="muted">
          <DatabaseZap aria-hidden />
          <AlertDescription>
            <p>
              All data is synthetic. Nothing you enter is stored: the session history keeps only the score, label and
              top factors, and it is cleared when the service restarts.
            </p>
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  );
}
