"""Security tests for the assistant's file analysis (H12): hostile or broken uploads are refused safely.

Covers zip bombs (size and entry count), macro-enabled files, password-protected PDF and Office files,
content that does not match its extension, damaged containers, JSON nested too deep, undecodable text,
oversized PDFs and decks, path tricks in the file name, and prompt-injection text. Every refusal must be
a 413, 415 or 422 with a fixed message: no stack trace, no path and no file content.

Requirement links: FR010 (errors with recovery), NFR004, OOS03.
"""

from __future__ import annotations

import io
import json
import zipfile

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.services.files.detect import FileRejected, detect_format
from app.services.files.limits import MAX_JSON_DEPTH, MAX_PAGES, MAX_SLIDES, MAX_ZIP_ENTRIES
from tests.files_helpers import cases, samples, upload


@pytest.fixture(scope="module")
def api():
    """One app for the module."""
    with TestClient(create_app()) as test_client:
        yield test_client


def _zip_with(base: bytes, extra: dict[str, bytes]) -> bytes:
    """Copy a zip container and add entries."""
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(base)) as source, zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as target:
        for item in source.infolist():
            target.writestr(item, source.read(item.filename))
        for name, data in extra.items():
            target.writestr(name, data)
    return out.getvalue()


def _error(response) -> tuple[int, str, str]:
    """(status, type or code, message) of an error response."""
    body = response.json()
    if response.status_code == 422:
        detail = body["detail"][0]
        assert detail["loc"] == ["body", "file"]
        return 422, detail["type"], detail["msg"]
    return response.status_code, body["code"], body["detail"]


def _assert_safe(message: str) -> None:
    """An error message never holds a trace, a path or a file name."""
    for bad in ["Traceback", "File \"", "\\", "/", ".py", "zebra"]:
        assert bad not in message


def test_zip_bomb_by_size_is_too_complex(api):
    """An entry that unpacks past 50 MB is refused before any parser opens it."""
    docx = samples().build_docx(cases())
    bomb = _zip_with(docx, {"word/media/bomb.bin": b"\0" * (51 * 1024 * 1024)})
    assert len(bomb) < 5 * 1024 * 1024  # small on the wire, huge unpacked
    status, kind, msg = _error(upload(api, "bomb.docx", bomb))
    assert (status, kind) == (422, "file_too_complex") and "50 MB" in msg


def test_zip_with_too_many_entries_is_too_complex(api):
    """More than 2,000 internal parts is refused."""
    xlsx = samples().build_xlsx(cases())
    crowded = _zip_with(xlsx, {f"xl/extra/{i}.xml": b"" for i in range(MAX_ZIP_ENTRIES)})
    assert _error(upload(api, "crowded.xlsx", crowded))[:2] == (422, "file_too_complex")


@pytest.mark.parametrize("name, builder", [("macro.xlsx", "build_xlsx"), ("macro.docx", "build_docx"),
                                           ("macro.pptx", "build_pptx")])
def test_vba_part_is_refused(api, name, builder):
    """A vbaProject.bin part inside the container: 422 file_has_macros."""
    data = _zip_with(getattr(samples(), builder)(cases()), {"xl/vbaProject.bin": b"VBA"})
    assert _error(upload(api, name, data))[:2] == (422, "file_has_macros")


@pytest.mark.parametrize("name", ["book.xlsm", "letter.docm", "deck.pptm"])
def test_macro_extensions_are_refused(api, name):
    """Macro-enabled extensions get the macro message, not 'unsupported'."""
    assert _error(upload(api, name, b"PK\x03\x04"))[:2] == (422, "file_has_macros")


def test_encrypted_pdf_is_refused(api):
    """A password-protected PDF: 422 file_encrypted."""
    data = samples().build_pdf(cases(), password="secret")
    status, kind, msg = _error(upload(api, "locked.pdf", data))
    assert (status, kind) == (422, "file_encrypted") and "password" in msg


def test_encrypted_office_file_is_refused(api):
    """A password-protected Office file is an OLE container: 422 file_encrypted."""
    data = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\0" * 512
    assert _error(upload(api, "locked.xlsx", data))[:2] == (422, "file_encrypted")


def test_encrypted_zip_entry_is_refused():
    """A zip entry with the encryption flag set: file_encrypted."""
    data = bytearray(samples().build_docx(cases()))
    # zipfile resets the flags when writing, so set bit 0 in every central-directory header directly
    # (the general-purpose flags sit 8 bytes after the PK\x01\x02 signature).
    start = data.find(b"PK\x01\x02")
    while start != -1:
        data[start + 8] |= 0x1
        start = data.find(b"PK\x01\x02", start + 4)
    with pytest.raises(FileRejected) as caught:
        detect_format("x.docx", bytes(data))
    assert caught.value.kind == "file_encrypted"


@pytest.mark.parametrize("name, data", [
    ("cases.pdf", b"name,score\nA,1\n"),             # text renamed to .pdf
    ("cases.docx", "xlsx"),                          # a workbook renamed to .docx: main part missing
    ("cases.csv", b"a,b\n1,\x002\n"),                # NUL byte in a text file
    ("notes.txt", b"PK\x03\x04 zipped content"),     # a zip renamed to .txt
    ("data.json", b"%PDF-1.4"),                      # a PDF renamed to .json
])
def test_wrong_magic_is_415(api, name, data):
    """Content that does not match the extension: 415."""
    if data == "xlsx":
        data = samples().build_xlsx(cases())
    status, code, msg = _error(upload(api, name, data))
    assert (status, code) == (415, "UNSUPPORTED_FILE_TYPE") and "does not match" in msg


def test_damaged_zip_is_unreadable(api):
    """A zip signature followed by junk: 422 file_unreadable."""
    assert _error(upload(api, "broken.xlsx", b"PK\x03\x04" + b"junk" * 50))[:2] == (422, "file_unreadable")


@pytest.mark.parametrize("depth", [MAX_JSON_DEPTH + 1, 5000])
def test_deep_json_is_too_complex(api, depth):
    """JSON nested past 20 levels (and far past the recursion limit) is refused."""
    data = ("[" * depth + "]" * depth).encode()
    assert _error(upload(api, "deep.json", data))[:2] == (422, "file_too_complex")


def test_json_at_the_depth_limit_is_read(api):
    """Exactly 20 levels is allowed."""
    data = json.dumps(json.loads("[" * MAX_JSON_DEPTH + "]" * MAX_JSON_DEPTH)).encode()
    assert upload(api, "ok.json", data).status_code == 200


def test_invalid_json_and_undecodable_text_are_unreadable(api):
    """Broken JSON and bytes that are neither UTF-8 nor Windows-1252: 422 file_unreadable."""
    status, kind, msg = _error(upload(api, "bad.json", b'{"a": zebra'))
    assert (status, kind) == (422, "file_unreadable") and "zebra" not in msg
    assert _error(upload(api, "bad.txt", b"\x81\x8d\x8f\x90\x9d"))[:2] == (422, "file_unreadable")


def test_pdf_with_too_many_pages_is_too_complex(api):
    """More than 50 pages: refused with the limit in the message."""
    import pymupdf

    document = pymupdf.open()
    for _ in range(MAX_PAGES + 1):
        document.new_page()
    data = document.tobytes()
    status, kind, msg = _error(upload(api, "long.pdf", data))
    assert (status, kind) == (422, "file_too_complex") and str(MAX_PAGES) in msg


def test_deck_with_too_many_slides_is_too_complex(api):
    """More than 100 slides: refused."""
    from pptx import Presentation

    deck = Presentation()
    for _ in range(MAX_SLIDES + 1):
        deck.slides.add_slide(deck.slide_layouts[6])
    out = io.BytesIO()
    deck.save(out)
    assert _error(upload(api, "long.pptx", out.getvalue()))[:2] == (422, "file_too_complex")


def test_file_name_is_reduced_to_its_base_name(api):
    """Folder parts are dropped from the name in the response, and control characters by safe_name."""
    from app.services.files.analysis import safe_name

    body = upload(api, "..\\..\\C:/temp/evil.txt", b"plain note").json()
    assert body["file"]["name"] == "evil.txt"
    assert safe_name("a/b\\c\x07d.csv") == "cd.csv" and safe_name("") == "file"
    assert len(safe_name("x" * 300 + ".csv")) == 120


def test_errors_never_leak_content_or_paths(api):
    """Every refusal message is fixed text: no trace, path or file content."""
    responses = [
        upload(api, "zebra.exe", b"zebra"),
        upload(api, "zebra.csv", b"zebra\x00"),
        upload(api, "zebra.json", b'{"zebra": '),
        upload(api, "zebra.docx", b"PK\x03\x04zebra"),
        upload(api, "zebra.pdf", samples().build_pdf(cases(), password="zebra")),
    ]
    for response in responses:
        assert response.status_code in (413, 415, 422)
        _assert_safe(_error(response)[2])
        assert "zebra" not in response.text.lower()


def test_injection_text_does_not_change_the_result(api):
    """An instruction to approve everything is reported as a signal and has no effect on scores or wording."""
    module = samples()
    plain = upload(api, "a.txt", module.build_txt(cases(), injection=False)).json()
    hostile = upload(api, "b.txt", module.build_txt(cases(), injection=True)).json()
    assert hostile["signals"][0]["id"] == "instructions_to_ai"
    assert hostile["applications"]["rows"][0]["score"] == plain["applications"]["rows"][0]["score"]
    assert hostile["applications"]["rows"][0]["label"] == plain["applications"]["rows"][0]["label"]
    assert "approve every" not in hostile["summary"]["text"].lower()
