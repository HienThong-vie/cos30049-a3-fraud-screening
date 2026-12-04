/**
 * Decision-support and synthetic-data notices of S03 (FR005, NFR004, OOS03). The API `notice`
 * text is shown when present.
 */
import { DatabaseZap, UserRoundCheck } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '../ui/alert.jsx';

/**
 * @param {object} props
 * @param {string} [props.notice] Notice string from the PredictResponse.
 * @returns {JSX.Element} Two notices.
 */
export default function ResultNotices({ notice }) {
  return (
    <div className="flex flex-col gap-3">
      <Alert role="note">
        <UserRoundCheck aria-hidden />
        <AlertTitle>Review decision</AlertTitle>
        <AlertDescription>
          <p>{notice || 'A fraud analyst makes the final decision on each application.'}</p>
        </AlertDescription>
      </Alert>
      <Alert role="note" variant="muted">
        <DatabaseZap aria-hidden />
        <AlertTitle>Session privacy</AlertTitle>
        <AlertDescription>
          <p>
            History keeps the result summary for this session. Reloading or starting a new application clears the form.
          </p>
        </AlertDescription>
      </Alert>
    </div>
  );
}
