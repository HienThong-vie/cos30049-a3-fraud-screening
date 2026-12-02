/**
 * Lists inside the file analysis card (T18, FR005, OOS03): common factors of the flagged rows,
 * fraud signals found in the text with their locations, and the review steps as a checklist.
 * Ticks live in component state only; nothing is stored (NFR004). Steps are review actions,
 * never an instruction to approve, reject or block.
 */
import { useId, useState } from 'react';

import { ArrowDown, ArrowUp, ListChecks, TriangleAlert } from '../../icons.js';
import { Checkbox } from '../../ui/checkbox.jsx';

/** A titled block labelled by its heading. */
function Block({ title, Icon, id, children }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} className="flex items-center gap-1.5 text-sm font-semibold">
        {Icon && <Icon aria-hidden className="size-4" />}
        {title}
      </h3>
      {children}
    </section>
  );
}

/** The fields that most often moved a flagged row's score. */
export function CommonFactors({ factors }) {
  const id = useId();
  if (!factors?.length) return null;
  return (
    <Block title="Fields that come up most in flagged rows" id={id}>
      <ul className="flex flex-col gap-1 text-ui">
        {factors.map((f) => {
          const Icon = f.direction === 'increases' ? ArrowUp : ArrowDown;
          return (
            <li key={f.field} className="flex flex-wrap items-center gap-2">
              <Icon aria-hidden className="size-3.5" />
              <span>{f.label}</span>
              <span className="sr-only">{f.direction === 'increases' ? 'raises the score' : 'lowers the score'}</span>
              <span className="font-mono text-xs text-muted-foreground">{f.rows} {f.rows === 1 ? 'row' : 'rows'}</span>
            </li>
          );
        })}
      </ul>
    </Block>
  );
}

/** Signals found in the text, each with where to look. */
export function Signals({ signals }) {
  const id = useId();
  if (!signals?.length) return null;
  return (
    <Block title="Signals in the text" Icon={TriangleAlert} id={id}>
      <ul className="flex flex-col gap-1.5 text-ui">
        {signals.map((s) => (
          <li key={s.id} className="flex flex-col">
            <span>{s.label} <span className="font-mono text-xs text-muted-foreground">({s.count})</span></span>
            {s.where?.length > 0 && <span className="text-xs text-muted-foreground">Where: {s.where.join(', ')}</span>}
          </li>
        ))}
      </ul>
    </Block>
  );
}

/** A tick-off list of review steps with the reason for each. */
export function StepsChecklist({ steps }) {
  const id = useId();
  const [done, setDone] = useState({});
  if (!steps?.length) return null;
  return (
    <Block title="Review steps" Icon={ListChecks} id={id}>
      <ul className="flex flex-col gap-2">
        {steps.map((s) => (
          <li key={s.id} className="flex items-start gap-2.5">
            <Checkbox
              id={`${id}-${s.id}`}
              className="mt-1"
              checked={Boolean(done[s.id])}
              onCheckedChange={(v) => setDone((d) => ({ ...d, [s.id]: v === true }))}
            />
            <label htmlFor={`${id}-${s.id}`} className="flex flex-col text-ui">
              <span className={done[s.id] ? 'text-muted-foreground line-through' : undefined}>{s.text}</span>
              {s.why && <span className="text-xs text-muted-foreground">Why: {s.why}</span>}
            </label>
          </li>
        ))}
      </ul>
    </Block>
  );
}
