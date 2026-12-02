/**
 * File analysis card in the assistant log (T18, FR004, FR005, FR010, NFR004, OOS03, OOS07).
 * Ten parts: file header, summary, result strip, scored rows with "Ask about this row", common
 * factors, signals, review steps, left-out columns and unscorable rows, CSV export, and the
 * notice and disclaimer. When no application records were found it shows an empty state with a
 * way forward. It reads only the analysis response, which carries no application values.
 */
import useToast from '../../hooks/useToast.js';
import { buildChatContext } from '../../utils/chatContext.js';
import { buildFileResultsCsv, fileResultsCsvName } from '../../utils/fileResultsCsv.js';
import { formatBytes } from '../../utils/fileTypes.js';
import { downloadText } from '../../utils/historyCsv.js';
import { Bot, Download, FileText, Paperclip, Sparkle } from '../icons.js';
import { Button } from '../ui/button.jsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty.jsx';
import FileTypeIcon from './file/FileTypeIcon.jsx';
import { CommonFactors, Signals, StepsChecklist } from './file/InsightLists.jsx';
import Omissions from './file/Omissions.jsx';
import ResultsStrip from './file/ResultsStrip.jsx';
import RowsTable from './file/RowsTable.jsx';

/** Size and page, sheet or slide counts, for example "12 KB · 3 pages". */
function fileMeta(file) {
  const parts = [formatBytes(file.size_bytes)];
  if (file.pages) parts.push(`${file.pages} ${file.pages === 1 ? 'page' : 'pages'}`);
  if (file.sheets) parts.push(`${file.sheets} ${file.sheets === 1 ? 'sheet' : 'sheets'}`);
  if (file.slides) parts.push(`${file.slides} ${file.slides === 1 ? 'slide' : 'slides'}`);
  return parts.join(' · ');
}

/** The card for a POST /api/files/analyze body; `onAsk(question, {context})` sends a chat question. */
export default function FileAnalysisCard({ analysis, onAsk, onAttachAnother, disabled }) {
  const toast = useToast();
  const { file, summary, applications: apps } = analysis;
  const SummaryIcon = summary?.source === 'fraudlm' ? Bot : FileText;

  /** Ask about one row, sending that row's full score as the chat context. */
  const askRow = (row) => onAsk(`Why this result? (${row.where})`, {
    context: buildChatContext({ ...row, threshold: apps.threshold, fpr_budget: apps.fpr_budget }),
  });

  /** The per-row action: ask the assistant about that row. */
  const askAction = { label: 'Ask about this row', Icon: Sparkle, onClick: askRow, ariaLabel: (where) => `Ask about ${where}` };

  /** Save the scored rows (no input values) as a CSV file. */
  const exportCsv = () => {
    downloadText(buildFileResultsCsv(apps.rows), fileResultsCsvName());
    toast('Exported the scored rows as CSV.', 'success');
  };

  return (
    <section
      data-file-analysis=""
      aria-label={`File analysis: ${file.name}`}
      className="flex min-w-0 flex-1 flex-col gap-4 rounded-xl border bg-card p-4"
    >
      <header className="flex items-start gap-3">
        <FileTypeIcon name={file.name} className="mt-0.5 size-6 shrink-0" />
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold" title={file.name}>{file.name}</h2>
          <p className="font-mono text-xs text-muted-foreground">{fileMeta(file)}</p>
        </div>
        {summary && (
          <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-line-strong px-2 py-0.5 text-xs text-ink-2">
            <SummaryIcon aria-hidden className="size-3.5" />
            {summary.source === 'fraudlm' ? 'FraudLM model summary' : 'Prepared summary'}
          </span>
        )}
      </header>

      {summary?.text && <p className="text-[0.9375rem] leading-7 whitespace-pre-wrap">{summary.text}</p>}
      {summary?.note && <p className="text-xs text-muted-foreground">{summary.note}</p>}

      {apps ? (
        <>
          <ResultsStrip apps={apps} />
          {apps.rows.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Scored rows, highest model score first</h3>
              <RowsTable rows={apps.rows} truncated={apps.rows_truncated} action={askAction} disabled={disabled} />
              <Button variant="outline" size="sm" className="self-start" onClick={exportCsv}>
                <Download data-icon="inline-start" aria-hidden />
                Export results (CSV)
              </Button>
            </div>
          )}
          <CommonFactors factors={apps.common_factors} />
        </>
      ) : (
        <Empty className="border p-6 md:p-8">
          <EmptyHeader>
            <EmptyMedia variant="icon"><FileText aria-hidden /></EmptyMedia>
            <EmptyTitle>No application records found</EmptyTitle>
            <EmptyDescription>
              This file has no table or list with the model's application fields, so nothing was scored.
              Attach a CSV, Excel or JSON file with one application per row.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" size="sm" onClick={onAttachAnother} disabled={disabled}>
              <Paperclip data-icon="inline-start" aria-hidden />
              Attach another file
            </Button>
          </EmptyContent>
        </Empty>
      )}

      <Signals signals={analysis.signals} />
      <StepsChecklist steps={analysis.steps} />
      <Omissions
        ignored={analysis.ignored_columns}
        invalidCount={apps?.invalid_count ?? 0}
        invalidRows={apps?.invalid_rows ?? []}
      />

      {(analysis.notice || analysis.disclaimer) && (
        <div className="flex flex-col gap-0.5 border-l-2 border-line-strong pl-3 text-xs text-muted-foreground">
          {analysis.notice && <p>{analysis.notice}</p>}
          {analysis.disclaimer && <p>{analysis.disclaimer}</p>}
        </div>
      )}
    </section>
  );
}
