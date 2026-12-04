/**
 * App shell (T16): skip link, top bar with the main navigation (bottom nav on phones), the main
 * landmark, footer, the floating Ask bar and the History and Assistant drawers. It owns the one
 * assistant conversation and shares it through AssistantContext, so the Assistant page, the
 * result page and the drawer all show the same questions and answers. Serves NFR005, NFR006
 * and the S01-S05 layout.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import { AssistantContext } from '../hooks/useAssistant.js';
import useChat from '../hooks/useChat.js';
import useHealth from '../hooks/useHealth.js';
import useHistory from '../hooks/useHistory.js';
import useMediaQuery from '../hooks/useMediaQuery.js';
import { clearLastResult, useCurrentResult, useLastResult } from '../utils/currentResult.js';
import AskBar from './AskBar.jsx';
import ChatPanel from './chat/ChatPanel.jsx';
import HistoryPanel from './history/HistoryPanel.jsx';
import BottomNav from './BottomNav.jsx';
import Footer from './Footer.jsx';
import SkipLink from './SkipLink.jsx';
import SlotDrawer from './SlotDrawer.jsx';
import ToastProvider from './ToastProvider.jsx';
import TopBar from './TopBar.jsx';
import { TooltipProvider } from './ui/tooltip.jsx';

/** Pages that show the assistant in the page itself, so the floating bar would repeat it. */
const ASSISTANT_IN_PAGE = ['/assistant', '/result'];
/** Pages without the floating bar: those above, and the form, whose sticky submit bar uses that spot. */
const NO_ASK_BAR = [...ASSISTANT_IN_PAGE, '/assess'];

/** True when the key press target takes text, so "/" must type a slash. */
function isTyping(target) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Lay out the shell around the routed page (`<Outlet />`). */
export default function AppShell() {
  const health = useHealth();
  // Count for the top-bar "History (n)" label; it refreshes when a prediction is recorded or deleted.
  const history = useHistory();
  const historyCount = history.status === 'ready' ? history.items.length : null;
  // Held here, not in a panel, so the conversation survives closing panels and changing pages.
  const chat = useChat();
  const openResult = useCurrentResult();
  const lastResult = useLastResult();
  // Why JS and not CSS for the two navs: both are landmarks named "Main", so only one may exist.
  const wide = useMediaQuery('(min-width: 900px)');
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const panel = params.get('panel');
  const predictionId = panel === 'chat' ? params.get('prediction') : null;
  const first = useRef(true);
  /** Whether the current path is one of the listed paths or below one. */
  const onPath = (list) => list.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const assistantInPage = onPath(ASSISTANT_IN_PAGE);

  // Move focus to the page h1 after a route change so keyboard and screen-reader users
  // land on the new content. Skipped on first load so the skip link stays the first tab stop.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    document.querySelector('main h1')?.focus();
  }, [pathname]);

  /** Open a panel by setting ?panel=, which keeps the current screen mounted. */
  const openPanel = useCallback((name, id) => setParams((p) => {
    p.set('panel', name);
    if (id) p.set('prediction', id);
    else p.delete('prediction');
    return p;
  }), [setParams]);
  /** Close any panel by removing ?panel=. */
  const closePanel = () => setParams((p) => {
    p.delete('panel');
    p.delete('prediction');
    return p;
  });
  const openDrawer = useCallback(() => openPanel('chat'), [openPanel]);

  // "/" opens the assistant from anywhere (focuses its box on pages that show it), unless the
  // user is typing or a drawer is already open.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || panel) return;
      e.preventDefault();
      const box = document.querySelector('main [data-assistant-input]');
      if (assistantInPage && box) box.focus();
      else if (wide) openDrawer();
      else navigate('/assistant');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [assistantInPage, navigate, openDrawer, panel, wide]);

  const assistant = useMemo(() => ({ chat, fraudlm: health.fraudlm, openDrawer }), [chat, health.fraudlm, openDrawer]);
  // The drawer answers about the open result, or else the latest one, which the analyst can drop.
  const drawerResult = predictionId ? history.items.find((item) => item.id === predictionId) : openResult ?? lastResult;

  return (
    <TooltipProvider delayDuration={300}>
      <ToastProvider>
        <AssistantContext.Provider value={assistant}>
          <div className="min-h-screen bg-background">
            <SkipLink />
            <TopBar health={health} onOpenPanel={openPanel} historyCount={historyCount} wide={wide} />
            <main
              id="main"
              className="mx-auto w-full max-w-[1200px] min-w-0 px-4 pt-6 pb-[calc(var(--bottomnav-h)+2.5rem)] sm:px-6 md:pb-32 lg:px-8"
            >
              {/* Keyed by path so each page fades in on navigation (T08). */}
              <div key={pathname} className="animate-page-in">
                <Outlet />
              </div>
              <Footer />
            </main>
            {wide && !panel && !onPath(NO_ASK_BAR) && <AskBar onOpen={openDrawer} modelReady={health.fraudlm === 'ready'} />}
            {!wide && <BottomNav />}
            <SlotDrawer
              open={panel === 'history'}
              title="Session history"
              description="Result summaries for this session. Form entries aren’t saved."
              onClose={closePanel}
            >
              <HistoryPanel onNavigate={closePanel} onAskResult={(id) => openPanel('chat', id)} />
            </SlotDrawer>
            <SlotDrawer open={panel === 'chat'} title="Ask the assistant" onClose={closePanel} flush>
              <ChatPanel
                chat={chat}
                result={drawerResult}
                predictionId={predictionId}
                fraudlm={health.fraudlm}
                onClearResult={predictionId ? openDrawer : openResult ? undefined : clearLastResult}
              />
            </SlotDrawer>
          </div>
        </AssistantContext.Provider>
      </ToastProvider>
    </TooltipProvider>
  );
}
