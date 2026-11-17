/**
 * Top-level route table. Every screen renders inside AppShell; unknown paths show the 404 page.
 */
import { Route, Routes } from 'react-router-dom';

import AppShell from './components/AppShell.jsx';
import OverviewRedirect from './components/OverviewRedirect.jsx';
import AssessPage from './pages/AssessPage.jsx';
import InsightsPage from './pages/InsightsPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import OverviewPage from './pages/OverviewPage.jsx';
import ResultPage from './pages/ResultPage.jsx';
import StatesPage from './pages/StatesPage.jsx';

/**
 * Render the page that matches the current URL.
 *
 * @returns {JSX.Element} The routed page inside the shell.
 */
export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<OverviewPage />} />
        <Route path="overview" element={<OverviewRedirect />} />
        <Route path="assess" element={<AssessPage />} />
        <Route path="result" element={<ResultPage />} />
        <Route path="result/:id" element={<ResultPage />} />
        <Route path="insights" element={<InsightsPage />} />
        <Route path="states" element={<StatesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
