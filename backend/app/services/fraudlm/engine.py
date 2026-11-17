"""FraudLM backend for ``POST /api/chat``: GPT-2 XL plus the run-1 LoRA adapter, greedy, on the CPU.

Source: the ``Engine`` class of ``chat.py`` in the team's FraudLM v2 repo (``KennyDao1324/fraudlm-v2-5060``,
branch ``pc-rtx5060``): load GPT-2 in float32, merge the adapter in float32, decode greedily, stop at
end-of-text or when the model starts a new "### ..." section. Model code follows Raschka, S. (2024)
*Build a Large Language Model (From Scratch)*, Manning (code repo Apache-2.0; the licence text is in
``LICENSE-APACHE-2.0.txt`` in this folder); see ``gpt.py``.

A3 changes: the files come from ``FRAUDLM_DIR`` (outside the repo); one generation runs at a time (a
lock), and a time limit and a cancel signal (client gone) are checked between tokens. The reply is checked by the chat service, not here.
Needs PyTorch (``requirements-fraudlm.txt``); ``app.services.chat.backend`` imports this module lazily.
"""

from __future__ import annotations

import json
import logging
import re
import threading
import time
from dataclasses import dataclass
from pathlib import Path

import torch

from app.config import Settings
from app.services.chat.backend import BackendBusy, GenerationCancelled, GenerationTimeout, Grounding
from app.services.fraudlm import gpt
from app.services.fraudlm.prompt import format_prompt

LOGGER = logging.getLogger("fraud_api")

WEIGHTS_FILE = "model.safetensors"
ADAPTER_FILE = "lora_adapter.pt"
RUN_CONFIG_FILE = "run_config.json"

# An under-trained answer sometimes opens a new template section instead of ending; stop there.
_SECTION_MARKER = re.compile(r"\n*###\s*(?:Response|Instruction|Input)\b")
#: Longest question passed to the model; the API already caps questions at 500 characters.
MAX_QUESTION_CHARS = 500


@dataclass(frozen=True)
class FraudLMPaths:
    """Locations of the three files model mode needs, all under ``FRAUDLM_DIR``."""

    weights: Path
    adapter: Path
    run_config: Path

    @classmethod
    def from_settings(cls, settings: Settings, size: str = "gpt2-xl") -> FraudLMPaths:
        """Build the paths from the settings.

        Raises:
            FileNotFoundError: when ``FRAUDLM_DIR`` is not set.
        """
        if not settings.fraudlm_dir:
            raise FileNotFoundError("FRAUDLM_DIR is not set")
        root = Path(settings.fraudlm_dir).expanduser().resolve()
        run = root / settings.fraudlm_run
        return cls(root / "pretrained" / size / WEIGHTS_FILE, run / ADAPTER_FILE, run / RUN_CONFIG_FILE)

    def missing(self) -> list[Path]:
        """Return the files that are not on disk."""
        return [p for p in (self.weights, self.adapter, self.run_config) if not p.is_file()]


class FraudLMEngine:
    """A loaded GPT-2 + merged adapter that answers one grounded question at a time."""

    name = "fraudlm-gpt2-xl-r16"

    def __init__(self, model: gpt.GPTModel, *, max_new_tokens: int, time_limit_s: float, info: dict) -> None:
        """Keep the loaded model and the generation limits.

        Args:
            model: The merged GPT-2 model in eval mode.
            max_new_tokens: Cap on generated tokens.
            time_limit_s: Longest one generation may run.
            info: Load details (size, adapter, threads, load seconds) for the speed record.
        """
        self.model = model
        self.max_new_tokens = max_new_tokens
        self.time_limit_s = time_limit_s
        self.info = info
        self.last_run: dict = {}
        # One generation at a time: a second would halve the speed of both and double peak memory.
        self._lock = threading.Lock()

    def generate(self, question: str, grounding: Grounding) -> str:
        """Answer one question from its grounding block, greedily.

        Raises:
            BackendBusy: when another generation is running.
            GenerationTimeout: when the time limit passes before the answer ends.
            GenerationCancelled: when ``grounding.cancel`` is set (the client went away).
        """
        if not self._lock.acquire(blocking=False):
            raise BackendBusy("another question is being answered")
        try:
            return self._generate(question[:MAX_QUESTION_CHARS], grounding.input_text, grounding.cancel)
        finally:
            self._lock.release()

    def _generate(self, question: str, input_text: str, cancel: threading.Event | None = None) -> str:
        """Run greedy decoding with the time limit, cancel signal and section-marker stop; return the text."""
        ids = gpt.encode(format_prompt(question, input_text))
        n_prompt = int(ids.shape[1])
        room = self.model.cfg["context_length"] - n_prompt
        if room < 16:
            raise ValueError("prompt too long for the GPT-2 context window")
        start = time.perf_counter()
        deadline = start + self.time_limit_s

        def stop(new_ids: list[int]) -> bool:
            """Stop at a new section header; raise once cancelled or past the time limit."""
            # Checked every token, so a cancelled request frees the lock within one token (about 0.5 s).
            if cancel is not None and cancel.is_set():
                raise GenerationCancelled("the client disconnected")
            if time.perf_counter() > deadline:
                raise GenerationTimeout(f"no answer within {self.time_limit_s:.0f} s")
            return bool(_SECTION_MARKER.search(gpt.decode_until_eos(new_ids)))

        new = gpt.generate_greedy(self.model, ids, min(self.max_new_tokens, room), stop_fn=stop)
        text = _SECTION_MARKER.split(gpt.decode_until_eos(new))[0].strip()
        # Kept for the speed check only; it holds counts and timings, never the question or the answer.
        self.last_run = {"prompt_tokens": n_prompt, "new_tokens": len(new), "seconds": time.perf_counter() - start}
        return text


def _read_run_config(path: Path) -> dict:
    """Read the adapter's ``run_config.json`` (size, LoRA rank, alpha and targets)."""
    return json.loads(path.read_text(encoding="utf-8"))


def load_engine(settings: Settings) -> FraudLMEngine:
    """Load GPT-2, merge the run's LoRA adapter and return a ready engine.

    Follows the source's dtype rule: load and merge in float32 (merging into half precision would round
    the small LoRA update away). The model stays in float32 on the CPU.

    Raises:
        FileNotFoundError: when ``FRAUDLM_DIR`` is unset or a file is missing.
        RuntimeError: when the adapter does not match the model.
    """
    start = time.perf_counter()
    paths = FraudLMPaths.from_settings(settings)
    if not paths.run_config.is_file():
        raise FileNotFoundError(f"missing {paths.run_config.name} in the FraudLM run folder")
    run_cfg = _read_run_config(paths.run_config)
    size = run_cfg.get("size", "gpt2-xl")
    paths = FraudLMPaths.from_settings(settings, size)
    missing = paths.missing()
    if missing:
        raise FileNotFoundError("missing FraudLM files: " + ", ".join(p.name for p in missing))
    if settings.fraudlm_threads:
        torch.set_num_threads(settings.fraudlm_threads)

    model = gpt.load_pretrained(size, paths.weights)
    state = torch.load(paths.adapter, map_location="cpu", weights_only=True)
    if isinstance(state, dict) and isinstance(state.get("lora"), dict):  # a full training state also works
        state = state["lora"]
    targets = tuple(t.strip() for t in str(run_cfg.get("lora_targets", "attn,ff")).split(",") if t.strip())
    rank, alpha = int(run_cfg["lora_rank"]), float(run_cfg["lora_alpha"])
    gpt.apply_and_merge_lora(model, state, rank, alpha, targets)
    del state
    model.eval()
    info = {
        "size": size,
        "run": settings.fraudlm_run,
        "lora": f"rank {rank}, alpha {alpha:g}, targets {'+'.join(targets)}, merged in fp32",
        "threads": torch.get_num_threads(),
        "torch": torch.__version__,
        "load_seconds": round(time.perf_counter() - start, 1),
    }
    LOGGER.info("FraudLM engine ready: %s, %s, %d threads", size, info["lora"], info["threads"])
    return FraudLMEngine(
        model,
        max_new_tokens=settings.fraudlm_max_new_tokens,
        time_limit_s=settings.fraudlm_time_limit_s,
        info=info,
    )
