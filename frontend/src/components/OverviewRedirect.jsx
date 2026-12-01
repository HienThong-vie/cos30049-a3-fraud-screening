/**
 * Redirects the legacy /overview path to the Data and model page, which now holds the dataset
 * overview (T16). It keeps the query string and hash, so a link such as /overview?panel=chat
 * still opens the assistant drawer (NFR005 navigation).
 */
import { Navigate, useLocation } from 'react-router-dom';

/** @returns {JSX.Element} A replace-navigation to "/insights" carrying the current search and hash. */
export default function OverviewRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/insights', search, hash }} replace />;
}
