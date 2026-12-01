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
import { Bot, Download, FileText, Paperclip, TriangleAlert } from '../icons.js';
import LabelBadge from '../LabelBadge.jsx';
import { Button } from '../ui/button.jsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty.jsx';
import FileTypeIcon from './file/FileTypeIcon.jsx';
import { CommonFactors, Signals, StepsChecklist } from './file/InsightLists.jsx';
import Omissions from './file/Omissions.jsx';
import RowsTable from './file/RowsTable.jsx';

/**
 * @param {object} file The `file` block of the analysis.
 * @returns {string} For example "12 KB · 3 pages".
 */
function fileMeta(file) {
  const parts = [formatBytes(file.size_bytes)];
  if (file.pages) parts.push(`${file.pages} ${file.pages === 1 ? 'page' : 'pages'}`);
  if (file.sheets) parts.push(`${file.sheets} ${file.sheets === 1 ? 'sheet' : 'sheets'}`);
  if (file.slides) parts.push(`${file.slides} ${file.slides === 1 ? 'slide' : 'slides'}`);
  return parts.join(' · ');
}

/**
 * @param {{label: string, value: import('react').ReactNode}} props One figure in the strip.
 * @returns {JSX.Element} A labelled figure.
 */
function Stat({ label, value }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-mono text-sm tabular-nums">{value}</dd>
    </div>
  );
}

/**
 * @param {object} props
 * @param {object} props.analysis The POST /api/files/analyze body.
 * @param {(question: string, extra: {context: object}) => void} props.onAsk Sends a chat question with context.
 * @param {() => void} props.onAttachAnother Opens the file picker of the composer.
 * @param {boolean} props.disabled True while another request runs.
 * @returns {JSX.Element} The card.
 */
export default function FileAnalysisCard({ analysis, onAsk, onAttachAnother, disabled }) {
  const toast = useToast();
  const { file, summary, applications: apps } = analysis;
  const SummaryIcon = summary?.source === 'fraudlm' ? Bot : FileText;

  /** Ask about one row, sending that row's full score as the chat context. */
  const askRow = (row) => onAsk(`Why this result? (${row.where})`, {
    context: buildChatContext({ ...row, threshold: apps.threshold, fpr_budget: apps.fpr_budget }),
  });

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
          <dl className="flex flex-wrap items-end gap-x-6 gap-y-3 rounded-lg border bg-background px-3 py-2.5" aria-label="Results">
            <div className="flex flex-col gap-1">
              <dt><LabelBadge label="Needs review" /></dt>
              <dd className="font-mono text-sm tabular-nums">{apps.needs_review}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt><LabelBadge label="Below review threshold" /></dt>
              <dd className="font-mono text-sm tabular-nums">{apps.below_threshold}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="inline-flex items-center gap-1 text-xs font-medium text-ink-2">
                <TriangleAlert aria-hidden className="size-3.5" />Not scored
              </dt>
              <dd className="font-mono text-sm tabular-nums">{apps.invalid_count}</dd>
            </div>
            <Stat label="Records found" value={apps.found} />
            <Stat label="Review threshold" value={Number(apps.threshold).toFixed(3)} />
            <Stat label="FPR budget" value={`${Math.round(apps.fpr_budget * 100)}%`} />
          </dl>
          {apps.rows.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Scored rows, highest model score first</h3>
              <RowsTable rows={apps.rows} truncated={apps.rows_truncated} onAsk={askRow} disabled={disabled} />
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
