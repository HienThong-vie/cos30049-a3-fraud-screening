/**
 * Review-budget switch of S03 (FR005). Changing it re-scores the same draft through the API,
 * so the label always comes from the service (Q11).
 */
import { FieldDescription, FieldLegend, FieldSet } from '../ui/field.jsx';
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group.jsx';

/**
 * @param {object} props
 * @param {number} props.value Current budget (0.05 or 0.01).
 * @param {(b: number) => void} props.onChange Called with the new budget.
 * @param {boolean} props.busy True while a re-score runs; the switch is disabled.
 * @param {boolean} props.unavailable True when no draft is in memory, so re-scoring is impossible.
 * @returns {JSX.Element} The budget choice.
 */
export default function BudgetSwitch({ value, onChange, busy, unavailable }) {
  let note = 'Re-scores the same entries. The re-score is not added to history.';
  if (busy) note = 'Updating…';
  else if (unavailable) note = 'To change the budget, edit and resubmit the application.';
  return (
    <FieldSet className="gap-2">
      <FieldLegend variant="label" className="mb-0 text-ui">Review budget</FieldLegend>
      <p className="max-w-xl text-ui text-muted-foreground">
        How many genuine applications you accept flagging by mistake. The stricter 1% budget raises the threshold, so
        fewer cases are marked for review.
      </p>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={String(value)}
        onValueChange={(v) => { if (v && Number(v) !== value) onChange(Number(v)); }}
        disabled={busy || unavailable}
        aria-label="Review budget"
      >
        {/* aria-label repeats the visible text so the option can be found by its label. */}
        <ToggleGroupItem value="0.05" aria-label="5% FPR">5% FPR</ToggleGroupItem>
        <ToggleGroupItem value="0.01" aria-label="1% FPR">1% FPR</ToggleGroupItem>
      </ToggleGroup>
      <FieldDescription role="status">{note}</FieldDescription>
    </FieldSet>
  );
}
