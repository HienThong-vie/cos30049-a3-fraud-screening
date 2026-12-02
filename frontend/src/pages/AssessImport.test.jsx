/** Assess page tabs (T19): tab switch by URL, and opening an imported row fills all 26 fields with a banner. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getFileFormats, importFile } from '../api/files.js';
import { getSchema } from '../api/schema.js';
import samples from '../data/sampleApplications.json';
import { resetFileFormats } from '../hooks/useFileFormats.js';
import schema from '../test/schemaFixture.json';
import { clearDraft } from '../utils/draftStore.js';
import { clearImport } from '../utils/fileImportStore.js';
import AssessPage from './AssessPage.jsx';

vi.mock('../api/schema.js', () => ({ getSchema: vi.fn() }));
vi.mock('../api/predict.js', () => ({ predict: vi.fn() }));
vi.mock('../api/files.js', () => ({ importFile: vi.fn(), getFileFormats: vi.fn() }));

const result = {
  file: { name: 'cases.csv', format: 'csv', size_bytes: 900 },
  applications: {
    found: 1, scored: 1, needs_review: 1, below_threshold: 0, fpr_budget: 0.05, threshold: 0.3,
    rows: [{ row: 4, where: 'row 4', score: 0.7, label: 'Needs review', factors: [], application: samples[0].application }],
    rows_truncated: false, invalid_count: 0, invalid_rows: [], common_factors: [],
  },
  ignored_columns: [],
  notice: 'n',
};

beforeEach(() => {
  clearDraft();
  clearImport();
  resetFileFormats();
  vi.mocked(getSchema).mockReset().mockResolvedValue(schema);
  vi.mocked(getFileFormats).mockReset().mockRejectedValue(new Error('offline'));
  vi.mocked(importFile).mockReset().mockResolvedValue(result);
});

describe('Assess tabs', () => {
  it('opens the import tab from ?tab=file and switches back to the form', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/assess?tab=file']}><AssessPage /></MemoryRouter>);
    expect(await screen.findByLabelText('Choose a CSV or Excel file to import')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Import a file' })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('tab', { name: 'Fill in the form' }));
    expect(await screen.findByRole('heading', { name: 'Applicant' })).toBeInTheDocument();
  });

  it('opening a row fills 26/26 fields, shows the banner, and Clear form removes it', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/assess?tab=file']}><AssessPage /></MemoryRouter>);
    await user.upload(await screen.findByLabelText('Choose a CSV or Excel file to import'), new File(['a'], 'cases.csv'));
    await user.click(await screen.findByRole('button', { name: 'Open in form: row 4' }));
    expect((await screen.findAllByText(/Filled from cases\.csv, row 4\./)).length).toBeGreaterThan(0);
    expect(screen.getByText('26/26')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to file results' })).toHaveAttribute('href', expect.stringContaining('tab=file'));
    await user.click(screen.getByRole('button', { name: 'Clear form' }));
    expect(screen.queryByText(/Filled from cases\.csv/)).toBeNull();
  });
});
