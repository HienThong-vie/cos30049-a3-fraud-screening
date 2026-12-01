"""Check that an upload is one of the seven formats and safe to parse, before any parser sees it.

The extension picks the format; the content must then match it:

- PDF starts with ``%PDF-`` (within the first 1024 bytes, as the PDF specification allows);
- XLSX, DOCX and PPTX are zip containers (``PK\\x03\\x04``) holding their main part. The zip is refused when
  it has a VBA macro part (``vbaProject.bin``), an encrypted entry, more than ``MAX_ZIP_ENTRIES`` entries or
  more than ``MAX_ZIP_UNCOMPRESSED`` bytes once unpacked (a zip bomb). A password-protected Office file is
  stored in an OLE container instead of a zip, so that signature is reported as encrypted;
- CSV, TXT and JSON must be text: no NUL byte, no PDF or zip signature, and decodable as UTF-8 (with or
  without a byte-order mark) or Windows-1252.

Every refusal is a ``FileRejected`` with the HTTP status, the 422 ``type`` and a safe message that never
repeats the file's content.
"""

from __future__ import annotations

import io
import zipfile
from pathlib import PurePath

from app.services.files.limits import EXTENSION_FORMATS, MAX_BYTES, MAX_ZIP_ENTRIES, MAX_ZIP_UNCOMPRESSED

PDF_MAGIC = b"%PDF-"
ZIP_MAGIC = b"PK\x03\x04"
#: Compound File Binary signature: legacy Office files and password-protected XLSX/DOCX/PPTX.
OLE_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
#: Macro-enabled Office extensions; refused with a clear message rather than "unsupported".
MACRO_EXTENSIONS = {".xlsm", ".docm", ".pptm", ".xltm", ".dotm", ".potm"}
#: The part every valid file of each zip format must contain.
MAIN_PARTS = {"xlsx": "xl/workbook.xml", "docx": "word/document.xml", "pptx": "ppt/presentation.xml"}
TEXT_FORMATS = {"csv", "txt", "json"}
TEXT_ENCODINGS = ("utf-8-sig", "cp1252")

ACCEPTED = ", ".join(sorted(EXTENSION_FORMATS))


class FileRejected(Exception):
    """An upload that cannot be analysed, with the status and safe message for the API.

    Attributes:
        status: 413, 415 or 422.
        kind: The 422 ``type`` (``file_empty``, ``file_unreadable``, ...) or the code for 413/415.
        message: Safe text for the analyst; never includes file content.
    """

    def __init__(self, status: int, kind: str, message: str) -> None:
        """Keep the status, type and safe message for the route to turn into the API error."""
        super().__init__(message)
        self.status = status
        self.kind = kind
        self.message = message


def too_large() -> FileRejected:
    """The 413 refusal for a file over ``MAX_BYTES``."""
    return FileRejected(413, "FILE_TOO_LARGE", f"The file is larger than {MAX_BYTES // (1024 * 1024)} MB.")


def unsupported(message: str | None = None) -> FileRejected:
    """The 415 refusal for an extension outside the list or content that does not match it."""
    return FileRejected(415, "UNSUPPORTED_FILE_TYPE", message or f"This file type is not supported. Use {ACCEPTED}.")


def unreadable(message: str = "The file could not be read. Check that it opens on your computer.") -> FileRejected:
    """The 422 ``file_unreadable`` refusal for a damaged file."""
    return FileRejected(422, "file_unreadable", message)


def too_complex(message: str) -> FileRejected:
    """The 422 ``file_too_complex`` refusal (zip bomb, nesting too deep, too many pages or parts)."""
    return FileRejected(422, "file_too_complex", message)


def extension_of(filename: str) -> str:
    """Lower-case extension of the file name, with the dot (``""`` when there is none)."""
    return PurePath(filename or "").suffix.lower()


def _check_zip(data: bytes, fmt: str) -> None:
    """Refuse a zip container that is damaged, macro-enabled, encrypted, a zip bomb or not this format."""
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            entries = archive.infolist()
    except (zipfile.BadZipFile, ValueError, OSError):
        raise unreadable() from None
    if len(entries) > MAX_ZIP_ENTRIES:
        raise too_complex(f"The file has more than {MAX_ZIP_ENTRIES} internal parts.")
    # Declared sizes bound what zipfile will decompress, so their sum is a safe zip-bomb check.
    if sum(entry.file_size for entry in entries) > MAX_ZIP_UNCOMPRESSED:
        raise too_complex(f"The file unpacks to more than {MAX_ZIP_UNCOMPRESSED // (1024 * 1024)} MB.")
    names = {entry.filename for entry in entries}
    if any(name.lower().endswith("vbaproject.bin") for name in names):
        raise FileRejected(422, "file_has_macros", "The file contains macros. Save it without macros and try again.")
    # Bit 0 of the general-purpose flags marks an encrypted zip entry.
    if any(entry.flag_bits & 0x1 for entry in entries):
        raise FileRejected(422, "file_encrypted", "The file is password-protected. Remove the password and try again.")
    if MAIN_PARTS[fmt] not in names:
        raise unsupported("The file's content does not match its extension.")


def decode_text(data: bytes) -> str:
    """Decode text as UTF-8 (a byte-order mark is dropped) or, failing that, Windows-1252.

    Raises:
        FileRejected: 422 ``file_unreadable`` when neither encoding fits.
    """
    for encoding in TEXT_ENCODINGS:
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise unreadable("The text could not be decoded. Save it as UTF-8 and try again.")


def detect_format(filename: str, data: bytes) -> str:
    """Return the format name (``pdf``, ``csv``, ...) after checking that the content matches the extension.

    Args:
        filename: The name sent by the browser; only its extension is used.
        data: The whole file (at most ``MAX_BYTES``).

    Raises:
        FileRejected: For an empty, oversized, unsupported, mismatched, macro-enabled, encrypted or
            zip-bomb file.
    """
    if not data:
        raise FileRejected(422, "file_empty", "The file is empty.")
    if len(data) > MAX_BYTES:
        raise too_large()
    ext = extension_of(filename)
    if ext in MACRO_EXTENSIONS:
        raise FileRejected(422, "file_has_macros", "Macro-enabled files are not accepted. Save it without macros.")
    fmt = EXTENSION_FORMATS.get(ext)
    if fmt is None:
        raise unsupported()

    if fmt == "pdf":
        if PDF_MAGIC not in data[:1024]:
            raise unsupported("The file's content does not match its extension.")
    elif fmt in MAIN_PARTS:
        if data.startswith(OLE_MAGIC):
            raise FileRejected(422, "file_encrypted", "The file is password-protected. Remove the password and try again.")
        if not data.startswith(ZIP_MAGIC):
            raise unsupported("The file's content does not match its extension.")
        _check_zip(data, fmt)
    else:
        # A binary file renamed to .csv/.txt/.json: refuse it as a mismatch, not as unreadable text.
        if b"\x00" in data or data.startswith((PDF_MAGIC, ZIP_MAGIC, OLE_MAGIC)):
            raise unsupported("The file's content does not match its extension.")
    return fmt
