/**
 * File analysis in the assistant (T18). Requirement IDs: FR009 (multipart POST), FR010 and
 * NFR007 (loading, success, invalid, empty and error states with a recovery action), NFR004
 * (nothing written to storage, CSV without input values), NFR005 (labelled attach control,
 * keyboard send, status text), NFR006 (table scrolls inside its own frame), OOS03 (labels and
 * review wording only) and OOS07 (protected columns named as never used). The API modules are
 * mocked; no server is needed.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { sendChat } from '../../api/chat.js';
import { analyzeFile, getFileFormats } from '../../api/files.js';
import useChat from '../../hooks/useChat.js';
import { resetFileFormats } from '../../hooks/useFileFormats.js';
import { downloadText } from '../../utils/historyCsv.js';
import ChatPanel from './ChatPanel.jsx';

vi.mock('../../api/chat.js', async (orig) => ({ ...(await orig()), sendChat: vi.fn() }));
vi.mock('../../api/files.js', () => ({ analyzeFile: vi.fn(), getFileFormats: vi.fn() }));
vi.mock('../../api/predictions.js', () => ({ getPredictions: vi.fn().mockResolvedValue([]) }));
vi.mock('../../utils/historyCsv.js', async (orig) => ({ ...(await orig()), downloadText: vi.fn() }));

const reply = { reply: 'Because of velocity.', source: 'template', intent: 'why', sources: [], note: null, disclaimer: 'Decision support only.' };

/** A 12-row analysis: 2 flagged rows listed first, the rest below the threshold. */
function makeAnalysis(over = {}) {
  const rows = Array.from({ length: 12 }, (_, i) => ({
    row: i + 1,
    where: `row ${i + 1}`,
    score: i === 0 ? 0.612340000001 : 0.5 - i * 0.03,
    label: i < 2 ? 'Needs review' : 'Below review threshold',
    factors: i === 0 ? [{ field: 'velocity_6h', label: 'Application velocity (6 hours)', direction: 'increases', contribution: 0.41 }] : [],
  }));
  return {
    id: 'f_1',
    analysed_at: '2026-12-01T15:04:05Z',
    file: { name: 'cases.csv', format: 'csv', size_bytes: 12345, pages: null, sheets: null, slides: null, title: null },
    content: { kind: 'applications', text_chars: 0, headings: [], tables: 1, formulas: 0, key_value_lines: 0 },
    applications: {
      found: 14, scored: 12, needs_review: 2, below_threshold: 10, fpr_budget: 0.05, threshold: 0.300830880968,
      rows, rows_truncated: false, invalid_count: 2,
      invalid_rows: [{ row: 7, where: 'row 7', errors: [{ field: 'velocity_6h', msg: 'velocity_6h must be between 0 and 6000.' }] }],
      common_factors: [{ field: 'velocity_6h', label: 'Application velocity (6 hours)', direction: 'increases', rows: 2 }],
    },
    ignored_columns: [{ name: 'income', reason: 'protected', note: 'Protected attribute: never collected or used as a reason.' }],
    signals: [{ id: 'shared_device', label: 'Several applications from one device', count: 2, where: ['page 2'], related_fields: [] }],
    steps: [{ id: 'check_device_reuse', text: 'Check the device history of flagged rows.', why: 'Velocity led to it.', source: 'factor' }],
    summary: { text: 'Two rows need review.', source: 'template', note: null },
    notice: 'Synthetic data notice.',
    disclaimer: 'Decision support only.',
    ...over,
  };
}

/** Host owning the chat state the way AppShell does. */
function Host() {
  const chat = useChat();
  return <ChatPanel chat={chat} result={null} variant="page" />;
}

const csv = (name = 'cases.csv', size = 2048) => {
  const f = new File(['x'], name, { type: 'text/csv' });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};
const picker = () => screen.getByLabelText('Choose a file to attach');

beforeEach(() => {
  resetFileFormats();
  vi.mocked(sendChat).mockReset().mockResolvedValue(reply);
  vi.mocked(getFileFormats).mockReset().mockRejectedValue(new Error('offline'));
  vi.mocked(analyzeFile).mockReset().mockResolvedValue(makeAnalysis());
  vi.mocked(downloadText).mockReset();
});

describe('Attaching a file', () => {
  it('has a labelled attach button, a real file input, shows a chip and removes it', async () => {
    const user = userEvent.setup();
    render(<Host />);
    expect(screen.getByRole('button', { name: 'Attach a file' })).toBeInTheDocument();
    expect(picker()).toHaveAttribute('type', 'file');
    expect(screen.getByText(/Files are read in memory and never stored/)).toBeInTheDocument();
    await user.upload(picker(), csv());
    expect(screen.getByText('cases.csv')).toBeInTheDocument();
    expect(screen.getByText('2 KB')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove cases.csv' }));
    expect(screen.queryByText('cases.csv')).toBeNull();
  });

  it('accepts a file dropped on the composer', () => {
    const { container } = render(<Host />);
    fireEvent.drop(container.querySelector('[data-composer]'), { dataTransfer: { files: [csv('drop.csv')] } });
    expect(screen.getByText('drop.csv')).toBeInTheDocument();
  });

  it('refuses an unsupported type and a file over the size limit with a message', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<Host />);
    await user.upload(picker(), new File(['x'], 'photo.png'));
    expect(screen.getByRole('alert')).toHaveTextContent('"photo.png" is not a supported type');
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull();
    await user.upload(picker(), csv('big.csv', 6 * 1024 * 1024));
    expect(screen.getByRole('alert')).toHaveTextContent('The limit is 5 MB');
    expect(analyzeFile).not.toHaveBeenCalled();
  });

  it('uses the limit from GET /api/files/formats when it answers', async () => {
    vi.mocked(getFileFormats).mockResolvedValue({
      formats: [{ format: 'csv', extensions: ['.csv'], label: 'CSV', extracts: '' }], max_bytes: 1024, max_rows: 1, max_pages: 1, max_slides: 1,
    });
    const user = userEvent.setup({ applyAccept: false });
    render(<Host />);
    await waitFor(() => expect(picker()).toHaveAttribute('accept', '.csv'));
    await user.upload(picker(), csv('a.csv', 2048));
    expect(screen.getByRole('alert')).toHaveTextContent('The limit is 1 KB');
  });
});

describe('Analysing a file', () => {
  it('sends a file with Enter and no text, then shows every part of the card', async () => {
    const user = userEvent.setup();
    render(<Host />);
    const file = csv();
    await user.upload(picker(), file);
    await user.type(screen.getByLabelText('Your question'), '{Enter}');
    expect(analyzeFile).toHaveBeenCalledWith(file, expect.objectContaining({ fprBudget: 0.05, question: undefined }));
    const card = await waitFor(() => {
      const el = document.querySelector('[data-file-analysis]');
      expect(el).not.toBeNull();
      return el;
    });
    const c = within(card);
    expect(c.getByText('Two rows need review.')).toBeInTheDocument();
    expect(c.getByText('Prepared summary')).toBeInTheDocument();
    expect(c.getByText('0.301')).toBeInTheDocument();
    expect(c.getByText('5%')).toBeInTheDocument();
    expect(c.getByText('0.612')).toBeInTheDocument();
    expect(c.getAllByText('Needs review').length).toBeGreaterThan(1);
    expect(c.getAllByRole('button', { name: /Ask about row/ })).toHaveLength(10);
    await user.click(c.getByRole('button', { name: 'Show all 12 rows' }));
    expect(c.getAllByRole('button', { name: /Ask about row/ })).toHaveLength(12);
    expect(c.getByText('Signals in the text')).toBeInTheDocument();
    expect(c.getByRole('checkbox')).toBeInTheDocument();
    expect(c.getByText('Columns left out (1)')).toBeInTheDocument();
    expect(c.getByText('Rows that could not be scored (2)')).toBeInTheDocument();
    expect(c.getByText('Synthetic data notice.')).toBeInTheDocument();
    // Age, income and employment are named only as never used (OOS07).
    await user.click(c.getByText('Columns left out (1)'));
    expect(c.getByText(/never used and never a reason/)).toBeInTheDocument();
    expect(card.textContent).not.toMatch(/approve|reject|block/i);
  });

  it('sends the typed question with the file', async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.upload(picker(), csv());
    await user.type(screen.getByLabelText('Your question'), 'Anything odd?{Enter}');
    expect(analyzeFile).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ question: 'Anything odd?' }));
  });

  it('shows upload progress, then reading, and lets the analyst cancel', async () => {
    let progress;
    vi.mocked(analyzeFile).mockImplementation((_f, o) => new Promise((_res, rej) => {
      progress = o.onProgress;
      o.signal.addEventListener('abort', () => rej({ kind: 'unknown' }));
    }));
    const user = userEvent.setup();
    render(<Host />);
    await user.upload(picker(), csv());
    await user.click(screen.getByRole('button', { name: 'Send question' }));
    expect(await screen.findByText('Uploading file')).toBeInTheDocument();
    progress(0.4);
    expect(await screen.findByText('40%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Upload progress' })).toHaveAttribute('aria-valuenow', '40');
    progress(1);
    expect(await screen.findByText('Reading and scoring the file…')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Question cancelled')).toBeInTheDocument();
    // Retry from the cancelled entry sends the same file again.
    vi.mocked(analyzeFile).mockResolvedValue(makeAnalysis());
    await user.click(screen.getByRole('button', { name: 'Ask again' }));
    await waitFor(() => expect(document.querySelector('[data-file-analysis]')).not.toBeNull());
    expect(analyzeFile).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['file_too_large', /larger than the service accepts/],
    ['unsupported_file', /cannot read this type of file/],
    ['model_unavailable', /not available right now/],
    ['network', /could not be reached/],
    ['timeout', /No answer within two minutes/],
  ])('shows a %s error with Retry that sends the file again', async (kind, text) => {
    vi.mocked(analyzeFile).mockRejectedValueOnce({ kind, status: null, message: 'x', issues: [] });
    const user = userEvent.setup();
    render(<Host />);
    await user.upload(picker(), csv());
    await user.click(screen.getByRole('button', { name: 'Send question' }));
    expect(await screen.findByText('The file was not analysed')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(text);
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(document.querySelector('[data-file-analysis]')).not.toBeNull());
    expect(analyzeFile).toHaveBeenCalledTimes(2);
  });

  it('shows the server text for an unreadable file (422)', async () => {
    vi.mocked(analyzeFile).mockRejectedValueOnce({ kind: 'file_unreadable', status: 422, message: 'The file is encrypted.', issues: [] });
    const user = userEvent.setup();
    render(<Host />);
    await user.upload(picker(), csv());
    await user.click(screen.getByRole('button', { name: 'Send question' }));
    expect(await screen.findByText('The file is encrypted.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('shows an empty state with "Attach another file" when no records were found', async () => {
    vi.mocked(analyzeFile).mockResolvedValue(makeAnalysis({
      applications: null, signals: [], steps: [], ignored_columns: [],
      content: { kind: 'document', text_chars: 400, headings: [], tables: 0, formulas: 0, key_value_lines: 0 },
    }));
    const user = userEvent.setup();
    render(<Host />);
    await user.upload(picker(), csv('notes.txt'));
    await user.click(screen.getByRole('button', { name: 'Send question' }));
    expect(await screen.findByText('No application records found')).toBeInTheDocument();
    const clicked = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    await user.click(screen.getByRole('button', { name: 'Attach another file' }));
    expect(clicked).toHaveBeenCalled();
    clicked.mockRestore();
  });
});

describe('Using a row', () => {
  it('asks about a row with that row\'s full score as the chat context', async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.upload(picker(), csv());
    await user.click(screen.getByRole('button', { name: 'Send question' }));
    await user.click(await screen.findByRole('button', { name: 'Ask about row 1' }));
    await waitFor(() => expect(sendChat).toHaveBeenCalled());
    const body = vi.mocked(sendChat).mock.calls[0][0];
    expect(body.context).toEqual({
      score: 0.612340000001,
      threshold: 0.300830880968,
      fpr_budget: 0.05,
      label: 'Needs review',
      factors: [{ field: 'velocity_6h', direction: 'increases', contribution: 0.41 }],
    });
    expect(body.prediction_id).toBeUndefined();
  });

  it('exports row, where, score, label and factors only, and writes nothing to storage', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const user = userEvent.setup();
    render(<Host />);
    await user.upload(picker(), csv());
    await user.click(screen.getByRole('button', { name: 'Send question' }));
    await user.click(await screen.findByRole('button', { name: 'Export results (CSV)' }));
    const [text, name] = vi.mocked(downloadText).mock.calls[0];
    expect(name).toMatch(/^file-analysis-\d{8}-\d{4}\.csv$/);
    const lines = text.trim().split('\r\n');
    expect(lines[0]).toBe('row,where,score,label,top_factors');
    expect(lines[1]).toBe('1,row 1,0.612,Needs review,Application velocity (6 hours) (+)');
    expect(lines).toHaveLength(13);
    expect(setItem).not.toHaveBeenCalled();
    expect(localStorage.length + sessionStorage.length).toBe(0);
    setItem.mockRestore();
  });
});
