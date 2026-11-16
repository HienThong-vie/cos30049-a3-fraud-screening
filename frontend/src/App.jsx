/**
 * Top-level route table. The full shell (navigation, layout, breakpoints) arrives with task T13;
 * for now there is one placeholder page and a fallback that sends unknown paths home.
 */
import { Navigate, Route, Routes } from 'react-router-dom';

import HomePage from './pages/HomePage.jsx';

/**
 * Render the page that matches the current URL.
 *
 * @returns {JSX.Element} The routed page.
 */
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
