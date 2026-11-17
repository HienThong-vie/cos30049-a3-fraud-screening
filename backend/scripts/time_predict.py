"""Time 20 requests after a warm-up, for NFR001 and the API latency figures.

NFR001: at least 19 of 20 predict requests finish in under 3 s after a warm-up. By default the script
runs the app in process with FastAPI's TestClient (lifespan included, so the model is loaded once),
sends one warm-up request and then the ten H02 valid cases twice, and prints each duration with the
median, p95 and the pass count. Run it from ``backend`` with ``python scripts/time_predict.py``.

Live mode times a running server over HTTP instead: ``python scripts/time_predict.py --url
http://127.0.0.1:8030 --endpoint predict|chat|stats --warmup 3 --csv out.csv``. ``chat`` posts a
fixed question and ``stats`` calls ``GET /api/stats/category``.
"""

from __future__ import annotations

import argparse
import csv
import json
import platform
import statistics
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
# Make ``app`` and ``model`` importable when the script is run directly.
sys.path.insert(0, str(BACKEND))

from fastapi.testclient import TestClient  # noqa: E402

from app.main import create_app  # noqa: E402

REQUESTS = 20
LIMIT_S = 3.0


def live(url: str, endpoint: str, warmup: int, csv_path: str | None) -> int:
    """Time ``REQUESTS`` sequential calls against a running server over real HTTP.

    Args:
        url: Base URL of the server, for example ``http://127.0.0.1:8030``.
        endpoint: ``predict``, ``chat`` or ``stats``.
        warmup: Number of untimed requests sent first.
        csv_path: Optional file that receives one row per timed request.

    Returns:
        0 when at least 19 of 20 requests are under the limit, otherwise 1.
    """
    import httpx

    cases = json.loads((BACKEND / "tests" / "fixtures" / "reference_cases.json").read_text("utf-8"))["valid"]
    bodies = [{"application": c["application"], "fpr_budget": c["fpr_budget"], "record": False} for c in cases]

    def call(client: "httpx.Client", index: int) -> "httpx.Response":
        """Send request number ``index`` for the chosen endpoint."""
        if endpoint == "predict":
            return client.post("/api/predict", json=bodies[index % len(bodies)])
        if endpoint == "chat":
            return client.post("/api/chat", json={"message": "What is the review threshold?"})
        return client.get("/api/stats/category")

    rows = []
    with httpx.Client(base_url=url, timeout=30) as client:
        for index in range(warmup):
            call(client, index)
        for index in range(REQUESTS):
            start = time.perf_counter()
            response = call(client, index)
            ms = 1000 * (time.perf_counter() - start)
            rows.append((index + 1, response.status_code, round(ms, 1)))
            print(f"  #{index + 1:02d} status {response.status_code} {ms:.1f} ms")
    ms_list = sorted(row[2] for row in rows)
    p95 = ms_list[max(0, int(round(0.95 * len(ms_list))) - 1)]
    under = sum(m < LIMIT_S * 1000 for m in ms_list)
    ok = all(row[1] == 200 for row in rows)
    print(f"{endpoint}: median {statistics.median(ms_list):.1f} ms; p95 {p95:.1f} ms; max {ms_list[-1]:.1f} ms; "
          f"under 3 s {under}/{REQUESTS}; all 200: {ok}")
    if csv_path:
        with open(csv_path, "w", newline="", encoding="utf-8") as handle:
            writer = csv.writer(handle)
            writer.writerow(["request", "status", "ms"])
            writer.writerows(rows)
    return 0 if under >= 19 and ok else 1


def main() -> int:
    """Run the timing and print the report.

    Returns:
        0 when at least 19 of 20 requests are under the limit, otherwise 1.
    """
    parser = argparse.ArgumentParser()
    parser.add_argument("--url")
    parser.add_argument("--endpoint", default="predict", choices=["predict", "chat", "stats"])
    parser.add_argument("--warmup", type=int, default=3)
    parser.add_argument("--csv")
    args = parser.parse_args()
    if args.url:
        return live(args.url, args.endpoint, args.warmup, args.csv)
    cases = json.loads((BACKEND / "tests" / "fixtures" / "reference_cases.json").read_text("utf-8"))["valid"]
    bodies = [{"application": case["application"], "fpr_budget": case["fpr_budget"]} for case in cases]
    lines = [
        "NFR001 timing: POST /api/predict through FastAPI TestClient (in process, model loaded once)",
        f"Run at {datetime.now(timezone.utc).isoformat(timespec='seconds')} on Python {platform.python_version()}, "
        f"{platform.system()} {platform.release()}",
    ]
    with TestClient(create_app()) as client:
        start = time.perf_counter()
        warm = client.post("/api/predict", json=bodies[0])
        lines.append(f"Warm-up: status {warm.status_code}, {1000 * (time.perf_counter() - start):.1f} ms")
        durations = []
        for index in range(REQUESTS):
            body = {**bodies[index % len(bodies)], "record": False}
            start = time.perf_counter()
            response = client.post("/api/predict", json=body)
            elapsed = time.perf_counter() - start
            durations.append(elapsed)
            lines.append(f"  #{index + 1:02d} {cases[index % len(cases)]['id']} status {response.status_code} "
                         f"{1000 * elapsed:.1f} ms")
    ordered = sorted(durations)
    # Nearest-rank p95: the 19th of 20 sorted values.
    p95 = ordered[max(0, int(round(0.95 * len(ordered))) - 1)]
    under = sum(duration < LIMIT_S for duration in durations)
    lines += [
        f"Median {1000 * statistics.median(durations):.1f} ms; p95 {1000 * p95:.1f} ms; "
        f"max {1000 * ordered[-1]:.1f} ms",
        f"Under {LIMIT_S:.0f} s: {under}/{REQUESTS} (target at least 19/20): {'PASS' if under >= 19 else 'FAIL'}",
    ]
    print("\n".join(lines))
    return 0 if under >= 19 else 1


if __name__ == "__main__":
    raise SystemExit(main())
