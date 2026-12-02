"""File analysis for the assistant (task H12): read one uploaded file in memory and review it like a fraud analyst.

``analysis.analyse_file`` is the entry point used by ``POST /api/files/analyze``. The pipeline is fixed code:
detect the format, parse it, find application records, validate and score them in one batch, explain the
highest scores, find fraud signals in the free text, build review steps from a fixed playbook and write a
short summary. ``analysis.import_file`` serves ``POST /api/files/import`` (H13): CSV or XLSX rows come back with their values
so the form can be filled. Nothing is stored or logged (NFR004).
"""

from app.services.files.analysis import analyse_file, import_file
from app.services.files.detect import FileRejected
from app.services.files.limits import formats_payload

__all__ = ["FileRejected", "analyse_file", "formats_payload", "import_file"]
