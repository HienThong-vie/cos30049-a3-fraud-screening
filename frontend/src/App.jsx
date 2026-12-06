/**
 * Top-level route table (T16). Every screen renders inside AppShell; unknown paths show the 404
 * page. The old /overview path now leads to the Data and model page, which holds the overview.
 */
import { Route, Routes } from 'react-router-dom';

import AppShell from './components/AppShell.jsx';
import OverviewRedirect from './components/OverviewRedirect.jsx';
import AboutPage from './pages/AboutPage.jsx';
import AssessPage from './pages/AssessPage.jsx';
import AssistantPage from './pages/AssistantPage.jsx';
import HomePage from './pages/HomePage.jsx';
import InsightsPage from './pages/InsightsPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import ResultPage from './pages/ResultPage.jsx';
import StatesPage from './pages/StatesPage.jsx';

/** Render the page that matches the current URL, inside the shell. */
export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="overview" element={<OverviewRedirect />} />
        <Route path="assess" element={<AssessPage />} />
        <Route path="result" element={<ResultPage />} />
        <Route path="result/:id" element={<ResultPage />} />
        <Route path="assistant" element={<AssistantPage />} />
        <Route path="insights" element={<InsightsPage />} />
        <Route path="states" element={<StatesPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
