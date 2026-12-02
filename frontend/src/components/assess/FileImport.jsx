/**
 * "Import a file" tab of the Check an application page (T19, FR001-FR005, FR009, FR010, NFR004,
 * NFR005, OOS03, OOS07). The analyst drops or browses for one CSV or Excel file, the service
 * scores every row, and the page lists the rows with their model score and review label. A row
 * opens in the form through `onOpen`. The file and the results stay in memory only (see
 * fileImportStore); changing the review budget re-sends the kept file.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { importFile } from '../../api/files.js';
import useFileFormats from '../../hooks/useFileFormats.js';
import useToast from '../../hooks/useToast.js';
import { clearImport, getImport, setImport } from '../../utils/fileImportStore.js';
import { buildFileResultsCsv, fileResultsCsvName } from '../../utils/fileResultsCsv.js';
import { checkFile, formatBytes } from '../../utils/fileTypes.js';
import { buildTemplateCsv } from '../../utils/templateCsv.js';
import { downloadText } from '../../utils/historyCsv.js';
import FileTypeIcon from '../chat/file/FileTypeIcon.jsx';
import { CommonFactors } from '../chat/file/InsightLists.jsx';
import Omissions from '../chat/file/Omissions.jsx';
import ResultsStrip from '../chat/file/ResultsStrip.jsx';
import RowsTable from '../chat/file/RowsTable.jsx';
import ErrorNotice from '../ErrorNotice.jsx';
import { Download, FileText, PencilLine, Upload, X } from '../icons.js';
import { Button } from '../ui/button.jsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty.jsx';
import { FieldLegend, FieldSet } from '../ui/field.jsx';
import { Spinner } from '../ui/spinner.jsx';
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group.jsx';

/** Import takes only these two kinds, even though the assistant accepts more. */
const IMPORT_FORMATS = ['csv', 'xlsx'];

/** The review-budget choice, same wording as the form's submit bar. */
function BudgetChoice({ budget, onBudget, disabled }) {
  return (
    <FieldSet className="gap-1.5">
      <FieldLegend variant="label" className="mb-0 text-xs text-ink-2">Review budget</FieldLegend>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={String(budget)}
        // Ignore "" so one budget is always chosen.
        onValueChange={(v) => { if (v) onBudget(Number(v)); }}
        disabled={disabled}
        aria-label="Review budget"
        className="flex-wrap"
      >
        <ToggleGroupItem value="0.05">5% FPR budget (default)</ToggleGroupItem>
        <ToggleGroupItem value="0.01">1% FPR budget</ToggleGroupItem>
      </ToggleGroup>
    </FieldSet>
  );
}

/** Drop zone with a Browse button; `onPick(file)` gets the chosen file. */
function DropZone({ onPick, accept, disabled }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  return (
    <div
      data-dropzone=""
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer?.files?.[0];
        if (f && !disabled) onPick(f);
      }}
      className={`flex flex-col items-center gap-3 rounded-2xl border border-dashed p-8 text-center ${over ? 'border-ink bg-muted' : 'border-line-strong bg-card'}`}
    >
      <Upload aria-hidden className="size-6 text-ink-2" />
      <p className="text-ui">Drop a CSV or Excel file here, or choose one. Up to 5 MB and 1,000 rows.</p>
      <Button type="button" variant="outline" onClick={() => input.current?.click()} disabled={disabled}>Browse files</Button>
      <input
        ref={input}
        type="file"
        accept={accept}
        aria-label="Choose a CSV or Excel file to import"
        className="sr-only"
        tabIndex={-1}
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onPick(f);
        }}
      />
    </div>
  );
}

/** Explains the template and the column rules; shown under the drop zone and in the empty state. */
function TemplateHelp({ onTemplate }) {
  return (
    <p className="text-ui text-muted-foreground">
      Columns must be the 26 field names or form labels. Leave a cell empty only where the form allows "Not recorded"; a row with an empty required cell is not scored.{' '}
      <button type="button" onClick={onTemplate} className="underline underline-offset-4 hover:text-foreground">
        Download template CSV
      </button>
    </p>
  );
}

/** The tab. `fields` is the schema list, `budget`/`onBudget` the shared form budget, `onOpen(row)` opens a row in the form. */
export default function FileImport({ fields, budget, onBudget, onOpen }) {
  const toast = useToast();
  const spec = useFileFormats();
  const importSpec = useMemo(() => ({ ...spec, formats: spec.formats.filter((f) => IMPORT_FORMATS.includes(f.format)) }), [spec]);
  const [file, setFile] = useState(() => getImport()?.file ?? null);
  const [result, setResult] = useState(() => getImport()?.result ?? null);
  const [status, setStatus] = useState('idle'); // idle | uploading | error
  const [error, setError] = useState(null);
  const [problem, setProblem] = useState(null);
  const abortRef = useRef(null);

  // Cancel a running upload when the tab or page is left.
  useEffect(() => () => abortRef.current?.abort(), []);

  /** Send `f` with budget `b`; a newer call cancels the one still running. */
  const run = useCallback(async (f, b) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus('uploading');
    setError(null);
    try {
      const data = await importFile(f, { fprBudget: b, signal: controller.signal });
      setResult(data);
      setImport({ file: f, result: data });
      setStatus('idle');
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err);
      setStatus('error');
    }
  }, []);

  /** Check the file in the browser first, so a wrong type never reaches the service. */
  const pick = (f) => {
    const check = checkFile(f, importSpec);
    setProblem(check.ok ? null : check.message);
    if (!check.ok) return;
    setFile(f);
    setResult(null);
    run(f, budget);
  };

  const changeBudget = (b) => {
    onBudget(b);
    if (file) run(file, b);
  };

  const cancel = () => {
    abortRef.current?.abort();
    setStatus('idle');
    if (!result) setFile(null);
  };

  const clear = () => {
    abortRef.current?.abort();
    clearImport();
    setFile(null);
    setResult(null);
    setError(null);
    setStatus('idle');
  };

  const template = () => downloadText(buildTemplateCsv(fields), 'application-template.csv');

  // A file with the right headers but no rows gets the empty state too.
  const apps = result?.applications?.found ? result.applications : null;
  const busy = status === 'uploading';
  const openAction = { label: 'Open in form', Icon: PencilLine, onClick: onOpen };

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <BudgetChoice budget={budget} onBudget={changeBudget} disabled={busy} />
      {!file && (
        <>
          <DropZone onPick={pick} accept=".csv,.xlsx" disabled={busy} />
          <TemplateHelp onTemplate={template} />
        </>
      )}
      {problem && <p role="alert" className="text-ui text-destructive">{problem}</p>}

      {file && (
        <header className="flex flex-wrap items-center gap-3">
          <FileTypeIcon name={file.name} className="size-6 shrink-0" />
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold" title={file.name}>{file.name}</h2>
            <p className="font-mono text-xs text-muted-foreground">{formatBytes(file.size)}</p>
          </div>
          <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={clear}>
            <X data-icon="inline-start" aria-hidden />
            Clear file
          </Button>
        </header>
      )}

      {busy && (
        <div role="status" className="flex flex-wrap items-center gap-3 text-ui">
          <Spinner aria-hidden />
          <span>Scoring every row…</span>
          <Button type="button" variant="outline" size="sm" onClick={cancel}>Cancel</Button>
        </div>
      )}
      {status === 'error' && (
        <ErrorNotice error={error} what="score this file" onRetry={() => run(file, budget)} note="Your file is kept here." />
      )}

      {!busy && result && apps && (
        <>
          <ResultsStrip apps={apps} />
          {apps.rows.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Scored rows, highest model score first</h3>
              <RowsTable rows={apps.rows} truncated={apps.rows_truncated} action={openAction} />
              {result.truncated && (
                <p className="text-xs text-muted-foreground">Reading stopped after 1,000 valid rows; later rows in the file were not scored.</p>
              )}
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                onClick={() => {
                  downloadText(buildFileResultsCsv(apps.rows), fileResultsCsvName());
                  toast('Exported the scored rows as CSV.', 'success');
                }}
              >
                <Download data-icon="inline-start" aria-hidden />
                Export results (CSV)
              </Button>
            </div>
          )}
          <CommonFactors factors={apps.common_factors} />
          <Omissions ignored={result.ignored_columns} invalidCount={apps.invalid_count} invalidRows={apps.invalid_rows} />
        </>
      )}
      {!busy && result && !apps && (
        <Empty className="border p-6 md:p-8">
          <EmptyHeader>
            <EmptyMedia variant="icon"><FileText aria-hidden /></EmptyMedia>
            <EmptyTitle>No application rows found</EmptyTitle>
            <EmptyDescription>
              Nothing was scored. The columns must be the 26 field names or form labels.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" size="sm" onClick={template}>Download template CSV</Button>
            <Button variant="ghost" size="sm" onClick={clear}>Choose another file</Button>
          </EmptyContent>
        </Empty>
      )}
      {!busy && result?.notice && (
        <p className="border-l-2 border-line-strong pl-3 text-xs text-muted-foreground">{result.notice}</p>
      )}
      <p className="text-xs text-muted-foreground">
        The model score supports your review; you make the decision. Files are read in memory and never stored. Use synthetic data only.
      </p>
    </div>
  );
}
