/**
 * 404 page: tells the user the path does not exist and offers a way back (FR010).
 */
import { Button } from '@mui/material';
import { Link } from 'react-router-dom';

import PageHeader from '../components/PageHeader.jsx';

/**
 * @returns {JSX.Element} The not-found page.
 */
export default function NotFoundPage() {
  return (
    <PageHeader
      title="Page not found"
      description="This page does not exist."
      action={<Button component={Link} to="/" variant="contained">Go to overview</Button>}
    />
  );
}
