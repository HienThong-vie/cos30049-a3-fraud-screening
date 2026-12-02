/** Import tab tests (T19): upload and results, "Open in form", the client-side type check, template header, budget re-send. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getFileFormats, importFile } from '../../api/files.js';
import { resetFileFormats } from '../../hooks/useFileFormats.js';
import schema from '../../test/schemaFixture.json';
import { clearImport } from '../../utils/fileImportStore.js';
import { downloadText } from '../../utils/historyCsv.js';
import FileImport from './FileImport.jsx';

vi.mock('../../api/files.js', () => ({ importFile: vi.fn(), getFileFormats: vi.fn() }));
vi.mock('../../utils/historyCsv.js', async (orig) => ({ ...(await orig()), downloadText: vi.fn() }));

const application = Object.fromEntries(schema.fields.map((f) => [f.name, null]));
const imported = (over = {}) => ({
  file: { name: 'cases.csv', format: 'csv', size_bytes: 900, pages: null, sheets: null, slides: null, title: null },
  applications: {
    found: 3, scored: 2, needs_review: 1, below_threshold: 1, fpr_budget: 0.05, threshold: 0.300830880968,
    rows: [
      { row: 1, where: 'row 1', score: 0.61, label: 'Needs review', factors: [], application },
      { row: 2, where: 'row 2', score: 0.1, label: 'Below review threshold', factors: [], application },
    ],
    rows_truncated: false, invalid_count: 1,
    invalid_rows: [{ row: 3, where: 'row 3', errors: [{ field: 'velocity_6h', msg: 'velocity_6h must be between 0 and 6000.' }] }],
    common_factors: [],
  },
  ignored_columns: [],
  notice: 'Synthetic data notice.',
  ...over,
});
const csv = (name = 'cases.csv') => new File(['a,b\n1,2'], name, { type: 'text/csv' });

/** Render the tab and return the spies. */
function setup() {
  const onOpen = vi.fn();
  const onBudget = vi.fn();
  render(<FileImport fields={schema.fields} budget={0.05} onBudget={onBudget} onOpen={onOpen} />);
  return { onOpen, onBudget, picker: screen.getByLabelText('Choose a CSV or Excel file to import') };
}

beforeEach(() => {
  clearImport();
  resetFileFormats();
  vi.mocked(getFileFormats).mockReset().mockRejectedValue(new Error('offline'));
  vi.mocked(importFile).mockReset().mockResolvedValue(imported());
  vi.mocked(downloadText).mockReset();
});

describe('FileImport', () => {
  it('uploads a CSV and shows the strip counts and the rows', async () => {
    const user = userEvent.setup();
    const { picker } = setup();
    await user.upload(picker, csv());
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(importFile).toHaveBeenCalledWith(expect.any(File), expect.objectContaining({ fprBudget: 0.05 }));
    const strip = within(screen.getByLabelText('Results'));
    expect(strip.getByText('Needs review').closest('div')).toHaveTextContent('1');
    expect(strip.getByText('Records found').closest('div')).toHaveTextContent('3');
    expect(strip.getByText('Not scored').closest('div')).toHaveTextContent('1');
    expect(screen.getByText('row 1')).toBeInTheDocument();
    expect(screen.getByText('Synthetic data notice.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export results (CSV)' })).toBeInTheDocument();
  });

  it('"Open in form" passes the row to onOpen', async () => {
    const user = userEvent.setup();
    const { picker, onOpen } = setup();
    await user.upload(picker, csv());
    await user.click(await screen.findByRole('button', { name: 'Open in form: row 1' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ row: 1, where: 'row 1' }));
  });

  it('rejects a PDF inline and sends no request', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { picker } = setup();
    await user.upload(picker, csv('notes.pdf'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/not a supported type/);
    expect(importFile).not.toHaveBeenCalled();
  });

  it('builds a template whose header is the 26 schema field names', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Download template CSV' }));
    const [text] = vi.mocked(downloadText).mock.calls[0];
    const [header, example] = text.trim().split('\r\n');
    expect(header.split(',')).toEqual(schema.fields.map((f) => f.name));
    expect(example.split(',')).toHaveLength(26);
  });

  it('re-sends the kept file when the budget changes', async () => {
    const user = userEvent.setup();
    const { picker, onBudget } = setup();
    await user.upload(picker, csv());
    await screen.findByRole('table');
    await user.click(screen.getByRole('radio', { name: '1% FPR budget' }));
    expect(onBudget).toHaveBeenCalledWith(0.01);
    await waitFor(() => expect(importFile).toHaveBeenCalledTimes(2));
    expect(vi.mocked(importFile).mock.calls[1][1].fprBudget).toBe(0.01);
  });

  it('shows the empty state when no rows were found, and an error with Retry', async () => {
    const user = userEvent.setup();
    vi.mocked(importFile).mockResolvedValueOnce(imported({ applications: null }));
    const { picker } = setup();
    await user.upload(picker, csv());
    expect(await screen.findByText('No application rows found')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Choose another file' }));
    vi.mocked(importFile).mockRejectedValueOnce({ kind: 'network', status: null, message: 'x', issues: [] });
    await user.upload(screen.getByLabelText('Choose a CSV or Excel file to import'), csv());
    await user.click(await screen.findByRole('button', { name: /^Retry/ }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('shows the empty state for a file with the headers but no rows', async () => {
    const user = userEvent.setup();
    const none = imported();
    vi.mocked(importFile).mockResolvedValueOnce({ ...none, applications: { ...none.applications, found: 0, scored: 0, rows: [] } });
    const { picker } = setup();
    await user.upload(picker, csv());
    expect(await screen.findByText('No application rows found')).toBeInTheDocument();
    expect(screen.queryByLabelText('Results')).not.toBeInTheDocument();
  });

  it('says when reading stopped at the row limit', async () => {
    const user = userEvent.setup();
    vi.mocked(importFile).mockResolvedValueOnce(imported({ truncated: true }));
    const { picker } = setup();
    await user.upload(picker, csv());
    expect(await screen.findByText(/Reading stopped after 1,000 valid rows/)).toBeInTheDocument();
  });
});
