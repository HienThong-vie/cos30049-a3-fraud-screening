/**
 * Decision-support and synthetic-data notices of S03 (FR005, NFR004, OOS03). The API `notice`
 * text is shown when present.
 */
import { InfoOutlined as InfoIcon, PersonOutline as PersonIcon } from '@mui/icons-material';
import { Alert } from '@mui/material';

/**
 * @param {object} props
 * @param {string} [props.notice] Notice string from the PredictResponse.
 * @returns {JSX.Element} Two notices.
 */
export default function ResultNotices({ notice }) {
  return (
    <>
      <Alert severity="info" icon={<PersonIcon />} sx={{ mb: 2 }}>
        {notice || 'Decision support only. This tool never approves, rejects or blocks an application. A fraud analyst reviews the case and makes the decision.'}
      </Alert>
      <Alert severity="info" icon={<InfoIcon />} variant="outlined">
        Synthetic data only. The service keeps only the score, label and top factors for this session; your entries are kept in memory on this page only and are cleared when you reload or start a New application.
      </Alert>
    </>
  );
}
