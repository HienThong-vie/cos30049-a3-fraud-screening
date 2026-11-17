/**
 * "Input groups" panel of S01 (FR006, OOS07): the schema sections with their field counts, and
 * the note that age, income and employment status are not model inputs. From GET /api/schema.
 */
import ErrorNotice from '../ErrorNotice.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card.jsx';
import { Skeleton } from '../ui/skeleton.jsx';

/**
 * @param {object} props
 * @param {'loading'|'ready'|'error'} props.status Schema request state.
 * @param {object|null} props.schema GET /api/schema body.
 * @param {object|null} props.error Normalised error.
 * @param {() => void} props.onRetry Reloads the schema.
 * @returns {JSX.Element} The section.
 */
export default function InputGroups({ status, schema, error, onRetry }) {
  let body;
  if (status === 'loading') body = <Skeleton aria-label="Loading input groups" className="h-24 rounded-md" />;
  else if (status === 'error') body = <ErrorNotice error={error} what="load the input groups" onRetry={onRetry} />;
  else {
    body = (
      // A ruled list rather than cards: each group reads as a row of a reference sheet.
      <ol className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
        {schema.sections.map((s, i) => {
          const count = schema.fields.filter((f) => f.section === s.id).length;
          return (
            <li key={s.id} className="flex gap-3 border-t py-3">
              <span aria-hidden className="pt-0.5 font-mono text-2xs text-muted-foreground">{String(i + 1).padStart(2, '0')}</span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <h3 className="flex items-baseline gap-2 text-ui font-semibold">
                  {s.title}
                  <span className="font-mono text-xs font-normal text-muted-foreground">{count} {count === 1 ? 'input' : 'inputs'}</span>
                </h3>
                <p className="text-ui text-ink-2">{s.description}</p>
              </div>
            </li>
          );
        })}
      </ol>
    );
  }
  return (
    <Card role="region" aria-labelledby="inputs-heading">
      <CardHeader>
        <CardTitle id="inputs-heading" role="heading" aria-level={2}>Input groups</CardTitle>
        <CardDescription>
          Age, income and employment status are not model inputs, so the form does not ask for them.
        </CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
