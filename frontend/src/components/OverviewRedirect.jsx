/**
 * Redirects the legacy /overview path to the home page (S01) and keeps the query string and
 * hash, so a link such as /overview?panel=chat still opens the chat drawer (NFR005 navigation).
 */
import { Navigate, useLocation } from 'react-router-dom';

/** @returns {JSX.Element} A replace-navigation to "/" carrying the current search and hash. */
export default function OverviewRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/', search, hash }} replace />;
}
