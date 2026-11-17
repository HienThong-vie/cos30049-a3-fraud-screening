"""Download and verify the FraudLM model-mode files into ``FRAUDLM_DIR`` (run once, before model mode).

Usage, from the ``backend`` folder::

    python -m app.services.fraudlm.fetch --dir ../../.models/fraudlm

It fetches (about 6.5 GB in total, resuming a broken download):

- the OpenAI GPT-2 XL weights ``model.safetensors`` from the Hugging Face repo ``openai-community/gpt2-xl``,
  the same file the team's FraudLM v2 loader (``utils/load_gpt2_weights.py``) downloads;
- the run-1 LoRA adapter ``lora_adapter.pt`` from the public Release ``xl_r16_v1`` of
  ``HienThong-vie/fraudlm-v2`` (decision D11);
- the run's ``run_config.json``, copied from this package.

Each download is checked against its published SHA-256. The folder must be outside the git repository;
weights and adapters are never committed. Plain HTTPS (``urllib``) is used so no extra package is needed.
"""

from __future__ import annotations

import argparse
import hashlib
import shutil
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
RUN = "xl_r16_v1"

#: (relative target path, URL, SHA-256). The hashes are the published ones (Hugging Face LFS pointer and
#: the GitHub Release asset digest).
FILES = (
    (
        "pretrained/gpt2-xl/model.safetensors",
        "https://huggingface.co/openai-community/gpt2-xl/resolve/main/model.safetensors",
        "0f8b28eb05a8075f48b61b6f35332978c74fc7763fa9fb4051a1c30511736a6a",
    ),
    (
        f"{RUN}/lora_adapter.pt",
        f"https://github.com/HienThong-vie/fraudlm-v2/releases/download/{RUN}/lora_adapter.pt",
        "cb1f8a211d6ea168c5ab11734100b1641b4970037d0a77832c2a704e5d91d3f7",
    ),
)
CHUNK = 1 << 20


def sha256_of(path: Path) -> str:
    """Return the SHA-256 hex digest of a file, read in 1 MB chunks."""
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for block in iter(lambda: fh.read(CHUNK), b""):
            digest.update(block)
    return digest.hexdigest()


def download(url: str, target: Path) -> None:
    """Download ``url`` to ``target``, resuming from a ``.part`` file if one exists."""
    part = target.with_name(target.name + ".part")
    have = part.stat().st_size if part.exists() else 0
    request = urllib.request.Request(url, headers={"User-Agent": "fraud-screening-setup"})
    if have:
        request.add_header("Range", f"bytes={have}-")
    with urllib.request.urlopen(request, timeout=60) as response:
        # 206 means the server honoured the range; 200 means it sent the whole file, so start again.
        mode = "ab" if response.status == 206 else "wb"
        with part.open(mode) as fh:
            shutil.copyfileobj(response, fh, CHUNK)
    part.replace(target)


def fetch(root: Path) -> int:
    """Make sure every file is in ``root`` with the right hash; return 0 on success, 1 on a bad hash."""
    status = 0
    for rel, url, expected in FILES:
        target = root / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        if not (target.is_file() and sha256_of(target) == expected):
            print(f"downloading {rel} ...", flush=True)
            download(url, target)
        ok = sha256_of(target) == expected
        print(f"{rel}: {'SHA-256 ok' if ok else 'SHA-256 MISMATCH'}")
        status |= 0 if ok else 1
    config = root / RUN / "run_config.json"
    shutil.copyfile(HERE / f"{RUN}_run_config.json", config)
    print(f"{RUN}/run_config.json: copied")
    return status


def main(argv: list[str] | None = None) -> int:
    """Parse the command line and run ``fetch``."""
    parser = argparse.ArgumentParser(description="Download the FraudLM model-mode files.")
    parser.add_argument("--dir", required=True, help="FRAUDLM_DIR, outside the git repository")
    args = parser.parse_args(argv)
    return fetch(Path(args.dir).expanduser().resolve())


if __name__ == "__main__":
    sys.exit(main())
