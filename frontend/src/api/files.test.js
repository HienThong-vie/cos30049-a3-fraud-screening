/** Tests for the file API wrapper and its error mapping: multipart POST, typed errors, nothing kept, no protected field sent. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from './client.js';
import { normalizeError } from './errors.js';
import { analyzeFile, getFileFormats, importFile } from './files.js';
import { acceptList, checkFile, FALLBACK_FORMATS, formatBytes } from '../utils/fileTypes.js';
import { buildFileResultsCsv } from '../utils/fileResultsCsv.js';

beforeEach(() => vi.restoreAllMocks());

describe('analyzeFile', () => {
  it('posts multipart form data with the file, budget and question, and reports progress', async () => {
    const post = vi.spyOn(api, 'post').mockImplementation(async (_u, _b, cfg) => {
      cfg.onUploadProgress({ loaded: 50, total: 100 });
      return { data: { id: 'f_1' } };
    });
    const onProgress = vi.fn();
    const file = new File(['a,b'], 'cases.csv');
    await analyzeFile(file, { fprBudget: 0.01, question: ' why? ', onProgress });
    const [url, form, cfg] = post.mock.calls[0];
    expect(url).toBe('/api/files/analyze');
    expect(form).toBeInstanceOf(FormData);
    expect(form.get('file')).toBe(file);
    expect(form.get('fpr_budget')).toBe('0.01');
    expect(form.get('question')).toBe('why?');
    expect(cfg.headers['Content-Type']).toBe('multipart/form-data');
    expect(cfg.timeout).toBe(120000);
    expect(onProgress).toHaveBeenCalledWith(0.5);
  });

  it('omits an empty question', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} });
    await analyzeFile(new File(['x'], 'a.csv'), { question: '  ' });
    expect(post.mock.calls[0][1].has('question')).toBe(false);
  });

  it('throws a typed error', async () => {
    vi.spyOn(api, 'post').mockRejectedValue({ response: { status: 413, data: { detail: 'x', code: 'FILE_TOO_LARGE' } } });
    await expect(analyzeFile(new File(['x'], 'a.csv'))).rejects.toMatchObject({ kind: 'file_too_large' });
  });

  it('reads the formats', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: FALLBACK_FORMATS });
    expect(await getFileFormats()).toEqual(FALLBACK_FORMATS);
  });
});

describe('importFile', () => {
  it('posts multipart form data to the import endpoint with the budget and no question', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { applications: null } });
    const file = new File(['a,b'], 'cases.csv');
    await importFile(file, { fprBudget: 0.01 });
    const [url, form, cfg] = post.mock.calls[0];
    expect(url).toBe('/api/files/import');
    expect(form.get('file')).toBe(file);
    expect(form.get('fpr_budget')).toBe('0.01');
    expect(form.has('question')).toBe(false);
    expect(cfg.headers['Content-Type']).toBe('multipart/form-data');
  });

  it('throws a typed error', async () => {
    vi.spyOn(api, 'post').mockRejectedValue({ response: { status: 415, data: { detail: 'x', code: 'UNSUPPORTED_FILE_TYPE' } } });
    await expect(importFile(new File(['x'], 'a.csv'))).rejects.toMatchObject({ kind: 'unsupported_file' });
  });
});

describe('normalizeError for files', () => {
  const res = (status, data) => ({ response: { status, data } });
  it('maps 413, 415 and a 422 on the file field', () => {
    expect(normalizeError(res(413, { detail: 'x', code: 'FILE_TOO_LARGE' })).kind).toBe('file_too_large');
    expect(normalizeError(res(415, { detail: 'x', code: 'UNSUPPORTED_FILE_TYPE' })).kind).toBe('unsupported_file');
    const e = normalizeError(res(422, { detail: [{ loc: ['body', 'file'], msg: 'The file is empty.', type: 'file_empty' }] }));
    expect(e).toMatchObject({ kind: 'file_unreadable', message: 'The file is empty.' });
  });
  it('keeps other 422s as validation, 503 and network as before', () => {
    expect(normalizeError(res(422, { detail: [{ loc: ['body', 'question'], msg: 'Too long.', type: 'x' }] })).kind).toBe('validation');
    expect(normalizeError(res(503, { detail: 'x', code: 'MODEL_UNAVAILABLE' })).kind).toBe('model_unavailable');
    expect(normalizeError({ message: 'Network Error' }).kind).toBe('network');
  });
});

describe('file rules and CSV', () => {
  it('checks type, emptiness and size', () => {
    const f = (name, size) => ({ name, size });
    expect(checkFile(f('a.CSV', 10)).ok).toBe(true);
    expect(checkFile(f('a.exe', 10))).toMatchObject({ ok: false, kind: 'unsupported' });
    expect(checkFile(f('a.csv', 0))).toMatchObject({ ok: false, kind: 'empty' });
    expect(checkFile(f('a.csv', 5242881))).toMatchObject({ ok: false, kind: 'too_large' });
    expect(acceptList()).toContain('.pptx');
    expect(formatBytes(5242880)).toBe('5 MB');
  });

  it('quotes formula-like cells in the export', () => {
    const text = buildFileResultsCsv([{ row: 1, where: '=SUM(A1)', score: 0.5, label: 'Needs review', factors: [] }]);
    expect(text).toContain("'=SUM(A1)");
  });

  it('exports no input values even when rows carry the application', () => {
    const row = { row: 1, where: 'row 1', score: 0.5, label: 'Needs review', factors: [], application: { velocity_6h: 4321.5, payment_type: 'ZZTOP' } };
    const text = buildFileResultsCsv([row]);
    expect(text).not.toContain('4321.5');
    expect(text).not.toContain('ZZTOP');
  });
});
