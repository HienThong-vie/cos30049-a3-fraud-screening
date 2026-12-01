/**
 * 404 page: tells the user the path does not exist and offers a way back (FR010).
 */
import { Link } from 'react-router-dom';

import PageHeader from '../components/PageHeader.jsx';
import { Button } from '../components/ui/button.jsx';

/**
 * @returns {JSX.Element} The not-found page.
 */
export default function NotFoundPage() {
  return (
    <PageHeader
      eyebrow="Error 404"
      title="Page not found"
      description="This page does not exist. The home page has every way into the tool."
      action={(
        <Button asChild>
          <Link to="/">Go to the home page</Link>
        </Button>
      )}
    />
  );
}
