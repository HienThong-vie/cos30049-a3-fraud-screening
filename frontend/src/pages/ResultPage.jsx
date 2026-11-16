/**
 * S03 Screening result (FR004, FR005). The route is /result or /result/:id. Placeholder; the
 * score, threshold, label and factors are task K08.
 */
import { Typography } from '@mui/material';
import { useParams } from 'react-router-dom';

import PageHeader from '../components/PageHeader.jsx';
import Placeholder from '../components/Placeholder.jsx';
import { T } from '../theme/tokens.js';

/**
 * @returns {JSX.Element} The result page.
 */
export default function ResultPage() {
  const { id } = useParams();
  return (
    <>
      <PageHeader title="Screening result" description="Model score, review threshold and top factors." />
      {id ? (
        <Typography variant="body2" sx={{ color: T.ink3, mb: 2 }}>
          Result ID: <span className="mono">{id}</span>
        </Typography>
      ) : (
        <Typography variant="body2" sx={{ color: T.ink3, mb: 2 }}>
          No result yet. Assess an application to see a score here.
        </Typography>
      )}
      <Placeholder title="Score and threshold" task="the result task (K08)" />
    </>
  );
}
