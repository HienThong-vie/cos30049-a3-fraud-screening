/**
 * One row of the History panel (T06, NFR004): label badge with icon and text, model score,
 * time, short id, budget, up to three factor tags and a delete button with an inline confirm
 * step (no browser dialog). It shows result summaries only, never application values.
 */
import { ArrowDown, ArrowUp, MessageSquare, Trash2 } from 'lucide-react';
import { useState } from 'react';

import LabelBadge from '../LabelBadge.jsx';
import { Badge } from '../ui/badge.jsx';
import { Button } from '../ui/button.jsx';

/**
 * @param {string} iso ISO timestamp.
 * @returns {string} Local HH:mm, or the raw text when unparsable.
 */
function timeOf(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? String(iso)
    : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

/**
 * @param {object} props
 * @param {object} props.item History item from the API.
 * @param {(id: string) => Promise<void>} props.onDelete Called after the user confirms.
 * @param {(id: string) => void} [props.onAskResult] Opens chat about this screening.
 * @returns {JSX.Element} The list item.
 */
export default function HistoryItem({ item, onDelete, onAskResult }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const short = String(item.id).slice(0, 8);
  const score = Number(item.score).toFixed(3);

  /** Delete after the user confirmed; the row disappears when the list reloads. */
  const confirm = async () => {
    setDeleting(true);
    await onDelete(item.id);
    setDeleting(false);
    setConfirming(false);
  };

  return (
    <li className="flex flex-col gap-2 border-b py-3 first:pt-0 last:border-b-0">
      <div className="flex items-center gap-2">
        <span className="w-14 font-mono text-base font-medium tabular-nums" aria-label={`Model score ${score}`}>{score}</span>
        <LabelBadge label={item.label} />
        <div className="flex-1" />
        {!confirming && (
          <Button variant="ghost" size="icon-sm" aria-label={`Delete prediction ${short}`} onClick={() => setConfirming(true)}>
            <Trash2 aria-hidden />
          </Button>
        )}
      </div>
      <p className="font-mono text-xs text-muted-foreground">
        {timeOf(item.scored_at)} · {short} · <span className="font-sans">{Math.round(item.fpr_budget * 100)}% FPR budget</span>
      </p>
      {item.factors?.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {item.factors.slice(0, 3).map((f) => {
            const up = f.direction === 'increases';
            const Arrow = up ? ArrowUp : ArrowDown;
            return (
              <li key={f.field} className="max-w-full">
                <Badge variant="outline" className="max-w-full font-normal">
                  <Arrow aria-hidden />
                  <span className="truncate">{f.label} ({up ? 'raises' : 'lowers'})</span>
                </Badge>
              </li>
            );
          })}
        </ul>
      )}
      {onAskResult && !confirming && (
        <Button variant="outline" size="xs" className="self-start" onClick={() => onAskResult(item.id)}>
          <MessageSquare data-icon="inline-start" aria-hidden />
          Ask about this result
        </Button>
      )}
      {confirming && (
        <div role="group" aria-label={`Confirm delete ${short}`} className="flex flex-wrap items-center gap-2 rounded-md bg-muted px-3 py-2">
          <p className="flex-1 text-ui">Remove this prediction from the history?</p>
          <Button size="sm" variant="destructive" disabled={deleting} onClick={confirm}>
            {deleting ? 'Removing…' : 'Remove'}
          </Button>
          <Button size="sm" variant="outline" disabled={deleting} onClick={() => setConfirming(false)}>Cancel</Button>
        </div>
      )}
    </li>
  );
}
