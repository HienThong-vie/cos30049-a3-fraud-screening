/**
 * Body of the History panel (T06, NFR004, FR010): lists this session's predictions, offers
 * Export CSV, Refresh and per-item delete, and shows loading, empty and error states with a
 * recovery action. Values from the form are never shown or exported.
 */
import { CircleCheck, Download, History, Info, RefreshCw, X } from 'lucide-react';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';

import useHistory from '../../hooks/useHistory.js';
import useToast from '../../hooks/useToast.js';
import { buildHistoryCsv, csvFileName, downloadText } from '../../utils/historyCsv.js';
import ErrorNotice from '../ErrorNotice.jsx';
import { Alert, AlertDescription } from '../ui/alert.jsx';
import { Button } from '../ui/button.jsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty.jsx';
import { Skeleton } from '../ui/skeleton.jsx';
import HistoryItem from './HistoryItem.jsx';

/** Notice tone per delete outcome. */
const NOTICE_TONE = { success: ['default', CircleCheck], info: ['muted', Info], error: ['destructive', Info] };

/**
 * @param {object} props
 * @param {() => void} [props.onNavigate] Called when a link inside the panel is used (closes the panel).
 * @param {(id: string) => void} [props.onAskResult] Opens chat about the selected screening.
 * @returns {JSX.Element} The panel body.
 */
export default function HistoryPanel({ onNavigate, onAskResult }) {
  const { status, items, error, reload, remove } = useHistory();
  const [notice, setNotice] = useState(null);
  const toast = useToast();

  /** Delete one item and report the outcome in the live notice. */
  const onDelete = async (id) => {
    const outcome = await remove(id);
    if (outcome === 'removed') {
      setNotice({ severity: 'success', text: 'Prediction removed.' });
      toast('Prediction deleted.');
    }
    else if (outcome === 'gone') setNotice({ severity: 'info', text: 'That prediction is no longer in the session history.' });
    else setNotice({ severity: 'error', text: 'Could not remove that prediction. Try again.' });
  };

  /** Build the CSV from the summaries already on screen and download it. */
  const exportCsv = () => {
    downloadText(buildHistoryCsv(items), csvFileName());
    toast('History exported as CSV.');
  };

  const [tone, NoticeIcon] = notice ? NOTICE_TONE[notice.severity] : [];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={exportCsv} disabled={status !== 'ready' || items.length === 0}>
          <Download data-icon="inline-start" aria-hidden />
          Export CSV
        </Button>
        <Button variant="outline" size="sm" onClick={reload} disabled={status === 'loading'}>
          <RefreshCw data-icon="inline-start" aria-hidden />
          Refresh
        </Button>
      </div>
      <div aria-live="polite">
        {notice && (
          <Alert role="status" variant={tone} className="grid-cols-[calc(var(--spacing)*4)_1fr_auto]">
            <NoticeIcon aria-hidden />
            <AlertDescription><p>{notice.text}</p></AlertDescription>
            <Button variant="ghost" size="icon-xs" aria-label="Dismiss" onClick={() => setNotice(null)} className="col-start-3 row-start-1">
              <X aria-hidden />
            </Button>
          </Alert>
        )}
      </div>

      {status === 'loading' && (
        <div role="status" aria-label="Loading history" className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-md" />)}
        </div>
      )}
      {status === 'error' && <ErrorNotice error={error} what="load the history" onRetry={reload} />}
      {status === 'ready' && items.length === 0 && (
        <Empty role="status" className="border border-dashed p-6 md:p-6">
          <EmptyHeader>
            <EmptyMedia variant="icon"><History aria-hidden /></EmptyMedia>
            <EmptyTitle role="heading" aria-level={3}>No predictions yet in this session</EmptyTitle>
            <EmptyDescription>Scored applications will be listed here, newest first.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild size="sm">
              <RouterLink to="/assess" onClick={onNavigate}>Assess an application</RouterLink>
            </Button>
          </EmptyContent>
        </Empty>
      )}
      {status === 'ready' && items.length > 0 && (
        <ul aria-label="Session predictions" className="flex flex-col">
          {items.map((it) => <HistoryItem key={it.id} item={it} onDelete={onDelete} onAskResult={onAskResult} />)}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        The CSV holds ID, time, budget, score, threshold, label and top factors only.
      </p>
    </div>
  );
}
