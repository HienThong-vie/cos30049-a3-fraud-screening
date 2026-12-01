/**
 * File type and size rules for the assistant's attach button (T18, FR010, NFR005). The accepted
 * formats and limits come from GET /api/files/formats; the constants here are the fallback when
 * that call fails, so the analyst still gets a check before anything is uploaded.
 */

/** Fallback formats, identical to the H12 contract. */
export const FALLBACK_FORMATS = {
  formats: [
    { format: 'pdf', extensions: ['.pdf'], label: 'PDF', extracts: 'Text, page numbers, metadata' },
    { format: 'csv', extensions: ['.csv'], label: 'CSV', extracts: 'Headers, rows, columns' },
    { format: 'xlsx', extensions: ['.xlsx'], label: 'Excel', extracts: 'Sheets, cells, formulas' },
    { format: 'docx', extensions: ['.docx'], label: 'Word', extracts: 'Paragraphs, headings, tables' },
    { format: 'txt', extensions: ['.txt'], label: 'Text', extracts: 'Plain text' },
    { format: 'json', extensions: ['.json'], label: 'JSON', extracts: 'Nested structures' },
    { format: 'pptx', extensions: ['.pptx'], label: 'PowerPoint', extracts: 'Slides, text, tables' },
  ],
  max_bytes: 5242880,
  max_rows: 1000,
  max_pages: 50,
  max_slides: 100,
};

/**
 * Human-readable size.
 *
 * @param {number} bytes Size in bytes.
 * @returns {string} For example "12 KB" or "4.8 MB".
 */
export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
}

/**
 * @param {string} name File name.
 * @returns {string} Lower-case extension with its dot, or "".
 */
export function extensionOf(name) {
  const i = String(name ?? '').lastIndexOf('.');
  return i < 0 ? '' : name.slice(i).toLowerCase();
}

/**
 * @param {{formats: Array<{extensions: string[]}>}} [spec] Formats from the API or the fallback.
 * @returns {string} Value for the file input's `accept` attribute.
 */
export function acceptList(spec = FALLBACK_FORMATS) {
  return spec.formats.flatMap((f) => f.extensions).join(',');
}

/**
 * @param {{formats: Array<{label: string}>}} [spec] Formats.
 * @returns {string} For example "PDF, CSV, Excel".
 */
export function labelList(spec = FALLBACK_FORMATS) {
  return spec.formats.map((f) => f.label).join(', ');
}

/**
 * Check one file against the accepted types and the size limit before upload.
 *
 * @param {File} file The chosen file.
 * @param {typeof FALLBACK_FORMATS} [spec] Formats and limits.
 * @returns {{ok: true}|{ok: false, kind: 'unsupported'|'too_large'|'empty', message: string}}
 *   The result; `message` names the file and the rule so the analyst knows what to change.
 */
export function checkFile(file, spec = FALLBACK_FORMATS) {
  const ext = extensionOf(file.name);
  const allowed = spec.formats.flatMap((f) => f.extensions);
  if (!allowed.includes(ext)) {
    return {
      ok: false,
      kind: 'unsupported',
      message: `"${file.name}" is not a supported type. Attach one of: ${labelList(spec)} (${allowed.join(' ')}).`,
    };
  }
  if (file.size === 0) {
    return { ok: false, kind: 'empty', message: `"${file.name}" is empty. Attach a file that has content.` };
  }
  if (file.size > spec.max_bytes) {
    return {
      ok: false,
      kind: 'too_large',
      message: `"${file.name}" is ${formatBytes(file.size)}. The limit is ${formatBytes(spec.max_bytes)}.`,
    };
  }
  return { ok: true };
}
