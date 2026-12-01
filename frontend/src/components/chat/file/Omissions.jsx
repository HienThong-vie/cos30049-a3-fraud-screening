/**
 * Collapsible notes on what the analysis left out (T18, OOS07, FR010): columns that were ignored
 * (protected ones are named as never used) and rows that could not be scored, with the field and
 * the allowed range from the service. Closed by default so the card stays short.
 */
import { ChevronDown } from '../../icons.js';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../../ui/collapsible.jsx';

/**
 * @param {{title: string, children: import('react').ReactNode}} props Heading and body.
 * @returns {JSX.Element} A disclosure with a text trigger.
 */
function Disclosure({ title, children }) {
  return (
    <Collapsible className="rounded-lg border">
      <CollapsibleTrigger className="group flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-ui font-medium">
        {title}
        <ChevronDown aria-hidden className="size-4 transition-transform group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t px-3 py-2 text-ui">{children}</CollapsibleContent>
    </Collapsible>
  );
}

/**
 * @param {object} props
 * @param {Array<{name: string, reason: string, note: string}>} props.ignored Ignored columns.
 * @param {number} props.invalidCount Total rows that could not be scored.
 * @param {Array<{where: string, errors: Array<{field: string, msg: string}>}>} props.invalidRows Listed rows.
 * @returns {JSX.Element|null} The notes, or null when there is nothing to report.
 */
export default function Omissions({ ignored = [], invalidCount = 0, invalidRows = [] }) {
  const protectedFound = ignored.some((c) => c.reason === 'protected');
  return (
    <>
      {ignored.length > 0 && (
        <Disclosure title={`Columns left out (${ignored.length})`}>
          {protectedFound && (
            <p className="mb-2">Age, income and employment status are not model inputs. They are never used and never a reason for a score.</p>
          )}
          <ul className="flex flex-col gap-1">
            {ignored.map((c) => (
              <li key={c.name}><span className="font-mono">{c.name}</span>: {c.note}</li>
            ))}
          </ul>
        </Disclosure>
      )}
      {invalidCount > 0 && (
        <Disclosure title={`Rows that could not be scored (${invalidCount})`}>
          <ul className="flex flex-col gap-2">
            {invalidRows.map((r) => (
              <li key={r.where}>
                <span className="font-medium">{r.where}</span>
                <ul className="list-disc pl-4">
                  {r.errors.map((e) => <li key={`${e.field}-${e.msg}`}><span className="font-mono">{e.field}</span>: {e.msg}</li>)}
                </ul>
              </li>
            ))}
          </ul>
          {invalidCount > invalidRows.length && (
            <p className="mt-2 text-xs text-muted-foreground">Showing the first {invalidRows.length} of {invalidCount}.</p>
          )}
        </Disclosure>
      )}
    </>
  );
}
