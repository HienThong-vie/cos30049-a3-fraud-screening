/**
 * S03 "Try a change" panel (T12, stretch; FR004, FR005, NFR004). The analyst picks up to three
 * inputs, changes them with the same controls and rules as the Assess form, and sees the new
 * model score, label and top factors next to the submitted ones, with the score difference.
 * The what-if copy is scored with record:false and never stored.
 */
import { ArrowDown, ArrowUp, MoveRight, TrendingDown, TrendingUp, Undo2 } from '@/components/icons.js';
import { useState } from 'react';

import { cn } from '@/lib/utils';
import useWhatIf, { MAX_EDITS } from '../../hooks/useWhatIf.js';
import FieldControl from '../assess/FieldControl.jsx';
import ErrorNotice from '../ErrorNotice.jsx';
import LabelBadge from '../LabelBadge.jsx';
import { Button } from '../ui/button.jsx';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../ui/card.jsx';
import { Field, FieldDescription, FieldLabel } from '../ui/field.jsx';
import { NativeSelect, NativeSelectOption } from '../ui/native-select.jsx';
import { Skeleton } from '../ui/skeleton.jsx';

/**
 * Compact top-three list of factors with a direction arrow and word.
 *
 * @param {{factors: Array}} props Factors from a predict response.
 * @returns {JSX.Element} The list.
 */
function TopFactors({ factors }) {
  if (!factors?.length) return <p className="text-ui text-muted-foreground">No single input stood out.</p>;
  return (
    <ul className="flex flex-col gap-0.5">
      {factors.slice(0, 3).map((f) => {
        const up = f.direction === 'increases';
        const Arrow = up ? ArrowUp : ArrowDown;
        return (
          <li key={f.field} className="flex items-center gap-1 text-ui">
            <Arrow aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
            {f.label} ({up ? 'raises' : 'lowers'})
          </li>
        );
      })}
    </ul>
  );
}

/**
 * One column of the comparison.
 *
 * @param {{title: string, result: object, busy?: boolean}} props Heading and a predict response.
 * @returns {JSX.Element} The column.
 */
function Column({ title, result, busy = false }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-2 rounded-md border bg-background p-3 transition-opacity', busy && 'opacity-60')}>
      <p className="text-xs font-semibold tracking-[0.06em] text-muted-foreground uppercase">{title}</p>
      <p className="font-mono text-2xl leading-none font-medium tabular-nums" data-testid={`${title}-score`}>
        {Number(result.score).toFixed(3)}
      </p>
      <LabelBadge label={result.label} />
      <TopFactors factors={result.factors} />
    </div>
  );
}

/**
 * @param {number} diff New score minus submitted score.
 * @param {number} original The submitted score.
 * @returns {{text: string, Icon: import('react').ElementType}} Delta sentence and icon.
 */
function deltaInfo(diff, original) {
  const size = Math.abs(diff).toFixed(3);
  if (size === '0.000') return { text: `No change from the submitted ${Number(original).toFixed(3)}`, Icon: MoveRight };
  return diff > 0
    ? { text: `${size} higher than the submitted ${Number(original).toFixed(3)}`, Icon: TrendingUp }
    : { text: `${size} lower than the submitted ${Number(original).toFixed(3)}`, Icon: TrendingDown };
}

/**
 * @param {object} props
 * @param {object} props.result The submitted result (original side of the comparison).
 * @param {object[]} props.fields Schema fields.
 * @param {{values: Record<string,string>, notRecorded: Record<string,boolean>}|null} props.draft In-memory submitted values.
 * @param {number} [props.delayMs] Debounce delay (tests use a short one).
 * @returns {JSX.Element} The panel.
 */
export default function WhatIfPanel({ result, fields, draft, delayMs }) {
  const w = useWhatIf({ fields, draft, budget: result.fpr_budget, delayMs });
  const [touched, setTouched] = useState({});
  const byName = Object.fromEntries(fields.map((f) => [f.name, f]));
  const chosen = new Set(w.edits.map((e) => e.name));
  const options = fields.filter((f) => !chosen.has(f.name));
  const full = w.edits.length >= MAX_EDITS;
  const { status, result: next, error } = w.outcome;
  const delta = next ? deltaInfo(next.score - result.score, result.score) : null;

  return (
    <Card role="region" aria-labelledby="whatif-heading">
      <CardHeader>
        <CardTitle id="whatif-heading" role="heading" aria-level={2} className="text-lg tracking-[-0.01em]">Try a change</CardTitle>
        <CardDescription>
          What would the model score be if one of the entries were different? Pick up to {MAX_EDITS} inputs.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!draft ? (
          <p role="status" className="text-ui">
            The submitted entries are no longer in this tab, so a change cannot be tried. Use Edit and resubmit to enter the application again.
          </p>
        ) : (
          <>
            <Field data-disabled={full || undefined}>
              <FieldLabel htmlFor="whatif-pick" className="text-ui">Input to change</FieldLabel>
              <NativeSelect
                id="whatif-pick"
                value=""
                disabled={full}
                onChange={(e) => e.target.value && w.addEdit(e.target.value)}
                aria-describedby={full ? 'whatif-full' : undefined}
              >
                <NativeSelectOption value="">{w.edits.length ? 'Add another input…' : 'Choose an input…'}</NativeSelectOption>
                {options.map((f) => <NativeSelectOption key={f.name} value={f.name}>{f.label}</NativeSelectOption>)}
              </NativeSelect>
              {full && (
                <FieldDescription id="whatif-full">
                  You can change up to {MAX_EDITS} inputs at once. Remove one to pick another.
                </FieldDescription>
              )}
            </Field>

            {w.edits.map((e) => {
              const f = byName[e.name];
              const submitted = draft.notRecorded?.[e.name] ? 'Not recorded' : draft.values?.[e.name];
              return (
                <div key={e.name} className="flex flex-col gap-1.5 border-t pt-3">
                  <FieldControl
                    field={f}
                    value={e.raw}
                    notRecorded={e.notRecorded}
                    error={touched[e.name] ? w.errors[e.name] : undefined}
                    disabled={false}
                    onChange={w.setRaw}
                    onBlur={(name) => setTouched((t) => ({ ...t, [name]: true }))}
                    onNotRecorded={w.setNotRecorded}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs text-muted-foreground">
                      Submitted value: <span className="font-mono text-foreground">{submitted === '' ? 'blank' : submitted}</span>
                    </p>
                    <Button
                      variant="link"
                      size="sm"
                      onClick={() => w.removeEdit(e.name)}
                      aria-label={`Back to submitted value for ${f.label}`}
                    >
                      Back to submitted value
                    </Button>
                  </div>
                </div>
              );
            })}

            <div aria-live="polite" className="flex flex-col gap-2">
              {status === 'pending' && !next && <Skeleton aria-label="Re-scoring" className="h-28 rounded-md" />}
              {status === 'error' && (
                <ErrorNotice error={error} what="re-score" onRetry={w.retry} note="The submitted result is untouched." />
              )}
              {next && status !== 'error' && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Column title="Submitted" result={result} />
                    <Column title="With your change" result={next} busy={status === 'pending'} />
                  </div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold" data-testid="delta">
                    <delta.Icon aria-hidden className="size-4" />
                    {delta.text}
                  </p>
                  {status === 'pending' && <p className="text-xs text-muted-foreground">Updating…</p>}
                </>
              )}
            </div>
          </>
        )}
      </CardContent>
      {draft && (
        <CardFooter className="justify-between border-t">
          <p className="max-w-prose text-xs text-muted-foreground">
            Re-scores shortly after you stop typing. What-if scores are not added to the history and the entries are not stored.
          </p>
          {w.edits.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => { w.reset(); setTouched({}); }}>
              <Undo2 data-icon="inline-start" aria-hidden />
              Reset what-if
            </Button>
          )}
        </CardFooter>
      )}
    </Card>
  );
}
