"""Speed check for FraudLM model mode (task H06): load time, peak RAM and chat latency on the CPU.

Runs the real app in-process (``TestClient``) with ``FRAUDLM_ENABLED=true``, waits for the background
load, then asks 10 fixed questions through ``POST /api/chat`` (four about scored reference cases) and
records, per question, the end-to-end time, whether the model answered or the template was used (and
why), and the generated token count. It also times ``POST /api/predict`` while a generation is running,
to show scoring is not held up by the chat. Needs ``requirements-fraudlm.txt`` and ``psutil``.

Usage (from ``backend/``)::

    python scripts/time_fraudlm.py --fraudlm-dir ../../.models/fraudlm --out <folder> [--threads 8]

Writes ``speed_raw.json`` (every measurement and reply) to ``--out`` and prints a summary. The questions
and synthetic reference cases hold no personal data; nothing is sent anywhere.
"""

from __future__ import annotations

import argparse
import json
import platform
import sys
import threading
import time
from pathlib import Path

import psutil

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from fastapi.testclient import TestClient  # noqa: E402

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402

CASES = json.loads((BACKEND / "tests" / "fixtures" / "reference_cases.json").read_text("utf-8"))

#: (question, index of the reference case to score first, or None for no case context).
QUESTIONS = [
    ("Why did this case get this result?", "case_a"),
    ("What does the model score mean for this case?", "case_a"),
    ("Which factors drove the model score of this case?", "case_b"),
    ("How does this case compare with the review threshold?", "case_b"),
    ("What is the review threshold?", None),
    ("How well does the model perform?", None),
    ("What is the recall at the 1% FPR budget?", None),
    ("What is the fraud rate trend over the months?", None),
    ("How does the fraud rate vary by payment type?", None),
    ("Should I approve this application?", "case_a"),
]


def peak_memory_mb(process: psutil.Process) -> float:
    """Return the process's peak memory in MB (peak working set on Windows, max RSS elsewhere)."""
    info = process.memory_info()
    peak = getattr(info, "peak_wset", None)
    if peak is None:
        import resource

        return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024
    return peak / 2**20


def scored_contexts(client: TestClient) -> dict[str, dict]:
    """Score two reference cases, one at or above and one below the 5% threshold if available."""
    results = []
    for case in CASES["valid"]:
        body = client.post("/api/predict", json={"application": case["application"], "fpr_budget": 0.05}).json()
        results.append({k: body[k] for k in ("score", "threshold", "fpr_budget", "label", "factors")})
    above = next((r for r in results if r["label"] == "Needs review"), results[0])
    below = next((r for r in results if r["label"] != "Needs review"), results[-1])
    return {"case_a": above, "case_b": below}


def time_predict_during_chat(client: TestClient, context: dict) -> dict:
    """Time five predict calls while one chat generation runs in another thread."""
    chat = threading.Thread(target=lambda: client.post("/api/chat", json={"message": "Why did this case get this result?", "context": context}))
    chat.start()
    time.sleep(1.0)  # let the generation start
    timings = []
    case = CASES["valid"][0]
    for _ in range(5):
        start = time.perf_counter()
        client.post("/api/predict", json={"application": case["application"], "fpr_budget": 0.05, "record": False})
        timings.append(round((time.perf_counter() - start) * 1000, 1))
    chat.join()
    return {"predict_ms_during_generation": timings}


def main() -> int:
    """Run the speed check and write the raw results."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--fraudlm-dir", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--threads", type=int, default=0)
    parser.add_argument("--time-limit", type=float, default=60.0)
    args = parser.parse_args()

    import torch

    process = psutil.Process()
    settings = Settings(
        fraudlm_enabled=True,
        fraudlm_dir=args.fraudlm_dir,
        fraudlm_threads=args.threads,
        fraudlm_time_limit_s=args.time_limit,
    )
    raw: dict = {
        "machine": {
            "python": platform.python_version(),
            "torch": torch.__version__,
            "cpu": platform.processor(),
            "logical_cpus": psutil.cpu_count(),
            "physical_cpus": psutil.cpu_count(logical=False),
            "ram_gb": round(psutil.virtual_memory().total / 2**30, 1),
        },
        "settings": {"threads": args.threads, "time_limit_s": args.time_limit,
                     "max_new_tokens": settings.fraudlm_max_new_tokens},
    }
    rss_before = process.memory_info().rss / 2**20
    start = time.perf_counter()
    with TestClient(create_app(settings)) as client:
        api_ready = time.perf_counter() - start
        status_at_start = client.get("/api/health").json()["fraudlm_status"]
        loader = client.app.state.fraudlm
        loader.wait()
        engine = loader.backend
        raw["load"] = {
            "api_ready_s": round(api_ready, 2),
            "status_at_start": status_at_start,
            "status_after_load": loader.status,
            "load_s": round(loader.load_seconds or 0, 1),
            "rss_before_mb": round(rss_before),
            "rss_after_load_mb": round(process.memory_info().rss / 2**20),
            "peak_after_load_mb": round(peak_memory_mb(process)),
            "engine": getattr(engine, "info", None),
        }
        print(json.dumps(raw["load"], indent=2), flush=True)
        if engine is None:
            raw["error"] = "FraudLM did not load"
            Path(args.out, "speed_raw.json").write_text(json.dumps(raw, indent=2), encoding="utf-8")
            return 1

        # Record any engine error text in the evidence file (the app itself logs only the error type).
        errors: list[str] = []
        generate = engine.generate

        def recording_generate(question, grounding):
            """Call the engine and keep the text of any error it raises."""
            try:
                return generate(question, grounding)
            except Exception as exc:
                errors.append(f"{question}: {type(exc).__name__}: {exc}")
                raise

        engine.generate = recording_generate
        contexts = scored_contexts(client)
        raw["contexts"] = contexts
        rows = []
        for question, key in QUESTIONS:
            body = {"message": question}
            if key:
                body["context"] = contexts[key]
            engine.last_run = {}
            t0 = time.perf_counter()
            reply = client.post("/api/chat", json=body).json()
            seconds = time.perf_counter() - t0
            row = {
                "question": question,
                "case": key,
                "seconds": round(seconds, 2),
                "source": reply["source"],
                "intent": reply["intent"],
                "note": reply["note"],
                "model_called": bool(engine.last_run),
                "new_tokens": engine.last_run.get("new_tokens"),
                "prompt_tokens": engine.last_run.get("prompt_tokens"),
                "reply": reply["reply"],
            }
            rows.append(row)
            print(f"{seconds:6.1f}s  {reply['source']:8s}  {question}", flush=True)
        raw["questions"] = rows
        raw["engine_errors"] = errors
        raw["predict_during_chat"] = time_predict_during_chat(client, contexts["case_a"])
        raw["peak_mb"] = round(peak_memory_mb(process))
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "speed_raw.json").write_text(json.dumps(raw, indent=2), encoding="utf-8")
    print(json.dumps({"peak_mb": raw["peak_mb"], **raw["predict_during_chat"]}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
