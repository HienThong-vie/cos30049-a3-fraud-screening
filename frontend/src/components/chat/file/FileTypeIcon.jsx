/**
 * Icon for an attached file, chosen from its extension (T18). Decorative: the file name is
 * always shown beside it (NFR005).
 */
import { extensionOf } from '../../../utils/fileTypes.js';
import {
  FileCsv, FileDoc, FileJson, FilePdf, FilePpt, FileText, FileTxt, FileXls,
} from '../../icons.js';

/** Icon per extension; anything else falls back to a plain document icon. */
const BY_EXTENSION = {
  '.pdf': FilePdf,
  '.csv': FileCsv,
  '.xlsx': FileXls,
  '.docx': FileDoc,
  '.txt': FileTxt,
  '.json': FileJson,
  '.pptx': FilePpt,
};

/**
 * @param {{name: string, className?: string}} props File name and classes for the icon.
 * @returns {JSX.Element} The icon.
 */
export default function FileTypeIcon({ name, className }) {
  const Icon = BY_EXTENSION[extensionOf(name)] ?? FileText;
  return <Icon aria-hidden className={className} />;
}
