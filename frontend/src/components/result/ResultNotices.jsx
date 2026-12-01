/**
 * Decision-support and synthetic-data notices of S03 (FR005, NFR004, OOS03). The API `notice`
 * text is shown when present.
 */
import { DatabaseZap, UserRoundCheck } from '@/components/icons.js';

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
        <AlertTitle>A person decides</AlertTitle>
        <AlertDescription>
          <p>{notice || 'Decision support only. This tool never approves, rejects or blocks an application. A fraud analyst reviews the case and makes the decision.'}</p>
        </AlertDescription>
      </Alert>
      <Alert role="note" variant="muted">
        <DatabaseZap aria-hidden />
        <AlertTitle>Synthetic data, nothing stored</AlertTitle>
        <AlertDescription>
          <p>
            The service keeps only the score, label and top factors for this session; your entries are kept in
            memory on this page only and are cleared when you reload or start a New application.
          </p>
        </AlertDescription>
      </Alert>
    </div>
  );
}
