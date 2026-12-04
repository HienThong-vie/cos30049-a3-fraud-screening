/**
 * App shell: skip link, top bar, navigation (sidebar or bottom nav), main landmark, footer
 * and the History and Chat side panels. Serves NFR005, NFR006 and the S01-S05 layout.
 */
import { useEffect, useRef } from 'react';
import { Outlet, useLocation, useSearchParams } from 'react-router-dom';

import useChat from '../hooks/useChat.js';
import useHealth from '../hooks/useHealth.js';
import useHistory from '../hooks/useHistory.js';
import useMediaQuery from '../hooks/useMediaQuery.js';
import { useCurrentResult } from '../utils/currentResult.js';
import ChatPanel from './chat/ChatPanel.jsx';
import HistoryPanel from './history/HistoryPanel.jsx';
import BottomNav from './BottomNav.jsx';
import Footer from './Footer.jsx';
import SideNav from './SideNav.jsx';
import SkipLink from './SkipLink.jsx';
import SlotDrawer from './SlotDrawer.jsx';
import ToastProvider from './ToastProvider.jsx';
import TopBar from './TopBar.jsx';
import { TooltipProvider } from './ui/tooltip.jsx';

/**
 * Lay out the shell around the routed page (`<Outlet />`).
 *
 * @returns {JSX.Element} The shell.
 */
export default function AppShell() {
  const health = useHealth();
  // Count for the top-bar "History (n)" label; it refreshes when a prediction is recorded or deleted.
  const history = useHistory();
  const historyCount = history.status === 'ready' ? history.items.length : null;
  // Held here, not in the panel, so the conversation survives closing and reopening the panel.
  const chat = useChat();
  const openResult = useCurrentResult();
  // Why JS and not CSS for the two navs: both are landmarks named "Main", so only one may exist.
  const wide = useMediaQuery('(min-width: 900px)');
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const panel = params.get('panel');
  const predictionId = panel === 'chat' ? params.get('prediction') : null;
  const chatResult = predictionId ? history.items.find((item) => item.id === predictionId) : openResult;
  const first = useRef(true);

  // Move focus to the page h1 after a route change so keyboard and screen-reader users
  // land on the new content. Skipped on first load so the skip link stays the first tab stop.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    document.querySelector('main h1')?.focus();
  }, [pathname]);

  const openPanel = (name, id) => setParams((p) => {
    p.set('panel', name);
    if (id) p.set('prediction', id);
    else p.delete('prediction');
    return p;
  });
  const openHistoryChat = (id) => openPanel('chat', id);
  const closePanel = () => setParams((p) => {
    p.delete('panel');
    p.delete('prediction');
    return p;
  });

  return (
    <TooltipProvider delayDuration={300}>
      <ToastProvider>
        <div className="min-h-screen bg-background">
          <SkipLink />
          <TopBar health={health} onOpenPanel={openPanel} historyCount={historyCount} />
          <aside aria-label="Data notice" className="border-b bg-muted px-4 py-1 text-xs text-ink-2 md:hidden">
            Synthetic data only · decision support, not a decision
          </aside>
          <div className="flex">
            {wide && <SideNav />}
            <main
              id="main"
              className="mx-auto w-full max-w-[1360px] min-w-0 flex-1 px-4 pt-5 pb-[calc(var(--bottomnav-h)+2.5rem)] sm:px-6 sm:pt-7 md:px-8 md:pb-8"
            >
              {/* Keyed by path so each page fades in on navigation (T08). */}
              <div key={pathname} className="animate-page-in">
                <Outlet />
              </div>
              <Footer />
            </main>
          </div>
          {!wide && <BottomNav />}
          <SlotDrawer
            open={panel === 'history'}
            title="Session history"
            description="Kept in service memory for this session only. Input values are never stored."
            onClose={closePanel}
          >
            <HistoryPanel onNavigate={closePanel} onAskResult={openHistoryChat} />
          </SlotDrawer>
          <SlotDrawer open={panel === 'chat'} title="Ask about the tool" onClose={closePanel} flush>
            <ChatPanel
              chat={chat}
              result={chatResult}
              predictionId={predictionId}
              onSelectPrediction={openHistoryChat}
              fraudlm={health.fraudlm}
            />
          </SlotDrawer>
        </div>
      </ToastProvider>
    </TooltipProvider>
  );
}
