# Bank Account Opening Fraud Screening (COS30049 Assignment 3)

A web app that helps a fraud analyst screen **one synthetic bank account application at a time**.
The analyst enters the application and the app returns a model score (0 to 1), the review
threshold, a label ("Needs review" or "Below review threshold") and the top factors behind the
score. Interactive charts show the dataset the model was built on.

> **Decision support only.** The app never approves, rejects or blocks an application. The number
> is a *model score*, not a probability. All data are **synthetic** (Bank Account Fraud suite,
> Base variant). No real customer data is used or stored.

## Contents

1. [Features](#1-features)
2. [Architecture](#2-architecture)
3. [Prerequisites](#3-prerequisites)
4. [Setup](#4-setup)
5. [Run](#5-run)
6. [Configuration](#6-configuration)
7. [API summary](#7-api-summary)
8. [Tests](#8-tests)
9. [The model](#9-the-model)
10. [Data](#10-data)
11. [Privacy](#11-privacy)
12. [Troubleshooting](#12-troubleshooting)
13. [Project structure](#13-project-structure)
14. [Licence](#14-licence)

## 1. Features

- **Home:** what the tool does in plain words, three example applications that are scored in one
  click, the assistant with quick questions, how a check works, the four terms every result uses,
  and the dataset figures from the API.
- **Check an application:** start from an example or fill in the 26 model fields in five sections,
  checked in the browser and again by the API, with a progress list and a sticky submit bar. The
  form never asks for customer age, income or employment status (they are not model inputs).
- **Result:** the label as a plain sentence, the model score against the review threshold, the
  5% or 1% false-positive-rate (FPR) budget, the top factors with their direction, a what-if
  re-score, a review notice, and the assistant beside it for questions about this result.
- **Assistant:** a page of its own, the panel beside each result and a drawer opened from any page
  with the floating Ask bar or the `/` key, all sharing one conversation. It answers from prepared
  text unless FraudLM is enabled (see [Configuration](#6-configuration)).
- **Data & model:** the dataset overview, four interactive charts (monthly fraud rate, category dot plot,
  score histogram, and the factor bar on the result) with a month-range and feature filter, a Reset
  button, zoom, hover tooltips, legend toggling and PNG export, then the model's thresholds, limits
  and input groups.
- **History:** this session's scores (id, time, score, label, top factors; never the form values),
  with delete and CSV export.
- **States:** loading, success, invalid input, empty and service-error states, each with a recovery
  action and no stack traces. Works at 360, 768 and 1440 px, with keyboard use and visible labels.

## 2. Architecture

![Architecture: React, Axios, FastAPI routers, services, model](docs/architecture.png)

```
Browser (React 18 + Vite + shadcn/ui + Plotly)
   | Axios, JSON over HTTP     (dev: Vite :5173 proxies /api to :8000)
   v
FastAPI routers  ->  Pydantic schemas (validation, 422 errors)
   v
Services  ->  model service (loaded once at startup)  ->  CatBoost champion + SHAP factors
          ->  stats service (aggregate chart JSON)
          ->  history service (in memory, no form values)
          ->  chat service (templates; optional FraudLM)
```

| Part | Stack | Folder |
|---|---|---|
| Back end | Python 3.12, FastAPI, Pydantic v2, CatBoost | `backend/` |
| Front end | React 18, Vite, shadcn/ui (Radix) + Tailwind CSS v4, Axios, React Router, Plotly (basic build) | `frontend/` |
| CI | GitHub Actions: pytest, ESLint, Vitest, Vite build | `.github/workflows/ci.yml` |

In development the Vite server proxies every `/api` request to FastAPI, so the browser talks to
one origin.

## 3. Prerequisites

| Tool | Version | Check |
|---|---|---|
| Python | 3.12 (3.13 also works) | `python --version` |
| conda (optional) | any recent | `conda --version` |
| Node.js | 24 | `node --version` |
| npm | 11 | `npm --version` |
| Git | any recent | `git --version` |

No GPU, database or API key is needed. The raw dataset is not needed to run the app.

## 4. Setup

Get the code first:

```bash
git clone https://github.com/HienThong-vie/cos30049-a3-fraud-screening.git
cd cos30049-a3-fraud-screening
```

(or unzip the submitted archive and open a terminal in its folder). Then choose **one** option.

### Option A: scripted (venv, recommended)

The script creates `backend/.venv`, installs the pinned Python packages and runs `npm ci`.
The first run takes a few minutes.

```powershell
# Windows PowerShell
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
```

```bash
# macOS, Linux or Git Bash
bash scripts/setup.sh
```

### Option B: conda for the back end

```bash
cd backend
conda env create -f environment.yml
conda activate cos30049-a3-backend
cd ../frontend
npm ci
```

### Option C: manual venv

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1      macOS/Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
cd ../frontend
npm ci
```

The environment files pin every package (for example numpy 2.5.4, pandas 3.1.1,
scikit-learn 1.9.1, catboost 1.2.10, fastapi 0.162.0). The saved model only loads with these
versions, so do not upgrade them.

## 5. Run

Start each side in its **own terminal**. The scripts use `backend/.venv` when it exists, and
otherwise the active conda or venv environment.

| | Windows PowerShell | macOS / Linux / Git Bash |
|---|---|---|
| Back end (port 8000) | `scripts\dev-backend.ps1` | `bash scripts/dev-backend.sh` |
| Front end (port 5173) | `scripts\dev-frontend.ps1` | `bash scripts/dev-frontend.sh` |

If PowerShell blocks the scripts, run `powershell -ExecutionPolicy Bypass -File scripts\dev-backend.ps1`
(and the same for the front end).

Then:

1. Open <http://localhost:5173> (use `localhost`; Vite does not listen on `127.0.0.1`).
2. Check the back end at <http://127.0.0.1:8000/api/health>. It should return
   `{"status":"ok","model_loaded":true,"model_version":"feature_policy_v4","fraudlm_enabled":false}`.
3. Interactive API docs: <http://127.0.0.1:8000/docs>.
4. On **Home**, press **Score this one** on an example and read the **Result** screen, or open
   **Check an application** to fill in the form yourself.

**Other ports.** If 8000 or 5173 is busy, choose others (here 8765 and 5199):

```powershell
# Windows PowerShell
scripts\dev-backend.ps1 -Port 8765
# second terminal
$env:VITE_API_PROXY_TARGET = 'http://127.0.0.1:8765'
cd frontend; npm run dev -- --port 5199 --strictPort
```

```bash
# macOS / Linux / Git Bash
PORT=8765 bash scripts/dev-backend.sh
# second terminal
cd frontend && VITE_API_PROXY_TARGET=http://127.0.0.1:8765 npm run dev -- --port 5199 --strictPort
```

The browser then uses <http://localhost:5199>. The proxy forwards `/api`, so `CORS_ORIGINS` does
not need to change.

**Score one case from the command line** (back end running on port 8000; run inside `backend/`):

```bash
python -c "import json,urllib.request as u; c=json.load(open('tests/fixtures/reference_cases.json'))['valid'][0]; r=u.urlopen(u.Request('http://127.0.0.1:8000/api/predict', json.dumps({'application':c['application'],'fpr_budget':0.05}).encode(), {'Content-Type':'application/json'})); print(json.loads(r.read()))"
```

The response holds `score`, `threshold`, `label`, `factors` and a `notice`.

## 6. Configuration

Every value has a working default, so no file is required. To change a value, copy the example file.

| File | Copy to | Key | Default | Meaning |
|---|---|---|---|---|
| `backend/.env.example` | `backend/.env` | `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Browser origins allowed to call the API (comma-separated) |
| | | `FRAUDLM_ENABLED` | `false` | `false`: the chat answers from templates. `true`: loads the optional FraudLM model and falls back to templates (with a note) when it cannot answer |
| | | `FRAUDLM_DIR` | empty | Folder with the FraudLM weights and adapter, outside the repository (see [FraudLM model mode](#fraudlm-model-mode-optional)) |
| | | `FRAUDLM_TIME_LIMIT_S` | `60` | Longest one chat generation may run before the template answer is used (the chat's waiting text assumes 60: change `MODEL_LIMIT_S` in `ChatPanel.jsx` with it) |
| | | `FRAUDLM_THREADS` | `0` | PyTorch CPU threads for generation (`0` = PyTorch default) |
| | | `FRAUDLM_MAX_NEW_TOKENS` | `120` | Cap on generated tokens per answer |
| | | `LOG_LEVEL` | `INFO` | `DEBUG`, `INFO`, `WARNING` or `ERROR` |
| `frontend/.env.example` | `frontend/.env.local` | `VITE_API_BASE_URL` | empty | Axios base URL. Leave empty in development so the Vite proxy is used |
| | | `VITE_API_PROXY_TARGET` | `http://127.0.0.1:8000` | Where Vite forwards `/api` |

Leave `FRAUDLM_ENABLED=false` for marking and demos unless you have set up
[FraudLM model mode](#fraudlm-model-mode-optional). The language-model weights are not part of this
repository and are not needed for template mode. Never commit a real `.env` file.

## 7. API summary

Full contract (parameters, request and response JSON, status codes, examples):
[docs/api-contract.md](docs/api-contract.md). Live docs are at `/docs` while the back end runs.

| Method | Path | Purpose | Success | Errors |
|---|---|---|---|---|
| GET | `/api/health` | Liveness, model status, FraudLM status (`off`, `loading`, `ready`, `failed`) | 200 | 500 |
| GET | `/api/model` | Model card: thresholds, test metrics, fairness note, limitations | 200 | 503, 500 |
| GET | `/api/schema` | The 26 model fields and their rules | 200 | 500 |
| POST | `/api/predict` | Score one application at a 5% or 1% FPR budget | 200 | 422, 503, 500 |
| GET | `/api/stats/{chart}` | Chart data: `monthly`, `category`, `score_distribution` (`?months=0-5&feature=...`) | 200 | 404, 422, 500 |
| GET | `/api/predictions` | In-memory history (no form values; optional `?limit=1..200`) | 200 | 422, 500 |
| DELETE | `/api/predictions/{id}` | Remove one history item | 204 | 404, 500 |
| POST | `/api/chat` | Analyst helper (templates by default; FraudLM in model mode) | 200 | 404, 422, 500 |
| GET | `/api/files/formats` | File formats and limits the assistant can read | 200 | 500 |
| POST | `/api/files/analyze` | Analyse one uploaded file (`multipart/form-data`: `file`, `fpr_budget`, `question`) | 200 | 411, 413, 415, 422, 503, 500 |
| POST | `/api/files/import` | Score every application row of one CSV or XLSX file for the Check page (`multipart/form-data`: `file`, `fpr_budget`) | 200 | 411, 413, 415, 422, 503, 500 |

Errors: 422 uses `{detail:[{loc,msg,type}]}`. 404, 413, 415, 503 and 500 use `{detail, code}`. No
response contains a stack trace or file path.

### Importing a file on the Check page

"Check an application" has two tabs: **Fill in the form** and **Import a file**. The import tab takes one
CSV or XLSX file (5 MB, 1,000 rows) with one application per row and the 26 model fields as columns (field
names or form labels, any case; other columns are ignored). `POST /api/files/import` scores every row in one
batch at the chosen FPR budget and lists them highest model score first. **Open in form** fills the form
with that row's values, and **Get model score** then gives the full result page and a History entry. The
row values go back only to the browser that sent the file and stay in memory; nothing is stored, logged or
added to the History until the form is submitted. **Download template CSV** gives the 26 column names and an
example row. Other formats are read by the assistant (below).

### Files the assistant can read

The fraud analyst can attach one file in the assistant: PDF, CSV, XLSX, DOCX, TXT, JSON or PPTX. The
back end reads it in memory, scores any application records it holds (tables or `name: value` lines with
the model fields) in one batch, explains the highest model scores, finds fraud signals in the text with
fixed English and Vietnamese rules, and returns review steps and a short summary. Limits: 5 MB per file,
1,000 records scored, 50 PDF pages, 100 slides, 200,000 characters of text, JSON nested at most 20 levels,
and zip-based files at most 50 MB unpacked and 2,000 parts. Macro-enabled and password-protected files are
refused. The file is never stored or logged, scored rows are not added to the History, protected columns
(`customer_age`, `income`, `employment_status`) are ignored, and the language model never sees the file's
text. Sample files for every format are in [docs/samples/](docs/samples/) (rebuild them with
`python scripts/make_file_samples.py` from `backend`).

## 8. Tests

Run these after setup. Use the venv's Python (`backend\.venv\Scripts\python` on Windows,
`backend/.venv/bin/python` elsewhere) or the active conda environment.

```bash
cd backend
python -m pytest -q            # back end and model tests

cd ../frontend
npm run lint                   # ESLint
npm run test                   # Vitest
npm run build                  # production build
```

Latest results (06/12/2026, on the development PC with the A2 references and the raw data
present): **704 passed, 1 skipped of 705** (pytest; the skipped test needs PyTorch and the FraudLM
files), **244 passed in 34 files** (Vitest), lint clean, build succeeds. On a fresh clone, the tests
that need the raw `Base.csv`, the A2 reference files, PyTorch or the FraudLM files are skipped,
since those are not included (see [Data](#10-data)); every other test must pass. Vitest may print logged error messages while its
tests still pass; that is expected output from the error-state tests. CI runs the same commands
on every push.

The requirement-linked test register (FR, NFR and OOS requirements and rubric lines mapped to
tests, with evidence) is in [docs/test-register.md](docs/test-register.md).

## 9. The model

- **Model:** the frozen Assignment 2 champion, `feature_policy_v4`, a CatBoost classifier on 26
  raw fields (60 engineered features, 44 kept). It is **not retrained** in this project.
- **File:** `backend/model/champion.joblib`, SHA-256
  `6655ca84af79c1a6bbdf8b5a61e5fd8178320476ef257c34da7b4f1f8a2927a3`. A test checks the hash.
- **Thresholds:** 5% FPR budget (headline) 0.300830880968; 1% budget 0.567526347484.
- **Test months 6-7 at 5%** (exploratory, because those months were inspected during
  development): PR-AUC 0.2127, recall 51.14% (359/702), FPR 3.584%, precision 16.89%.
- **Fairness note:** at the 5% budget the test FPR is 7.69% for age 50 and over against 2.78%
  under 50 (ratio 2.76). Age is not a model input and is never shown as a reason.
- **Explanations:** CatBoost SHAP values, mapped back to the raw fields. A test checks that the
  contributions sum to the raw model output.
- **Packaging:** the model loads once at startup. The pickle refers to two helper modules that
  are vendored in `backend/model/vendor/` under their original import names.

Details, sources and limits: [backend/model/MODEL_CARD.md](backend/model/MODEL_CARD.md).

### FraudLM model mode (optional)

By default the chat answers from templates. Model mode lets the team's FraudLM model (GPT-2 XL, 1.56
billion parameters, with the run-1 LoRA adapter `xl_r16_v1`) word the answers instead. Every model reply
is fact-checked against the case or the served figures; if it fails, or the model is busy or too slow,
the template answer is shown with a note. The app never needs model mode to pass its tests.

**Needs:** about 7 GB of disk outside the repository, about 9 GB of RAM once loaded (measured 9.0 GB;
loading briefly needs about 15 GB of memory, page file included), a multi-core CPU (no GPU used). Measured
on an 8-core Ryzen with 31 GB RAM: load 10-13 s once the files are on disk, then 8-50 s per answer (about
0.5 s per generated token). `/api/predict` stays at about 60 ms while an answer is being generated.

**Which computers can run it:** one with 16 GB of RAM or more. On a smaller one (an 8 GB laptop, say)
the API does not try to load the model, because paging 6 GB of weights to disk could freeze it: the
health status says `failed` and the assistant uses prepared answers. Everything else in the app runs the
same. A reply is cut off at 60 s (`FRAUDLM_TIME_LIMIT_S`); past that the template answer is shown with a
note, and the page says so while it waits. The browser gives up at 120 s and offers Retry.

**Set up once** (from `backend`, with the venv active):

```bash
python -m pip install -r requirements-fraudlm.txt --extra-index-url https://download.pytorch.org/whl/cpu
python -m app.services.fraudlm.fetch --dir ../../.models/fraudlm    # about 6.5 GB, checks SHA-256
```

The weights and adapter are never committed (`.gitignore` excludes `*.safetensors` and `*.pt`).

**Switch it on:**

```powershell
powershell -ExecutionPolicy Bypass -File scripts\dev-backend.ps1 -FraudLM
```

or `FRAUDLM=1 bash scripts/dev-backend.sh`, or set `FRAUDLM_ENABLED=true` and `FRAUDLM_DIR` in
`backend/.env`. The API is ready at once; `GET /api/health` shows `fraudlm_status: "loading"` and then
`"ready"` (or `"failed"`, in which case the chat stays on templates). Run the optional integration test
with `FRAUDLM_DIR` set: `python -m pytest -q -m slow`.

## 10. Data

- The **BAF Base** dataset (Jesus et al., 2022) is **not included**. The app does not need it.
- The chart data are aggregates only (counts and rates, no rows) in `backend/data/`.
- To rebuild them, download `Base.csv.zip` yourself, then run from `backend/`:

  ```bash
  python scripts/build_chart_data.py --base-zip <path>/Base.csv.zip
  ```

  You can set `BASE_CSV_ZIP` instead of passing the flag. The file is read in memory and never
  copied into the project. See `backend/data/README.md`.

## 11. Privacy

Submitted form values are never stored or logged (NFR004). The history keeps only id, time,
score, label and top factors, in memory, and is empty after a restart. Request bodies are not
logged. Uploaded files are read in memory only, never written to disk or logged, and file
analyses are not added to the history. The app shows a synthetic-data notice.

## 12. Troubleshooting

| Problem | Fix |
|---|---|
| Port 8000 or 5173 already in use | Use other ports, see [Run](#5-run). The front end uses `--strictPort` in that recipe, so it stops instead of silently moving to another port |
| `http://127.0.0.1:5173` does not open | Use `http://localhost:5173` |
| The page loads but shows "service unavailable" | The back end is not running, or the proxy target is wrong. Check `/api/health` on the back-end port and `VITE_API_PROXY_TARGET` |
| `/api/health` returns `"status":"degraded"` and predictions return 503 `MODEL_UNAVAILABLE` | The model failed to load. Reinstall with the pinned `requirements.txt` (a different numpy, scikit-learn or catboost version breaks the pickle) and check that `backend/model/champion.joblib` is complete (about 151 KB) |
| Out-of-memory errors or a very slow start on a low-memory machine | Limit math threads before starting. Windows: `$env:OPENBLAS_NUM_THREADS = '1'`. macOS/Linux: `export OPENBLAS_NUM_THREADS=1` |
| PowerShell says scripts are disabled | Use `powershell -ExecutionPolicy Bypass -File scripts\...` |
| `npm ci` fails on engine or version | Use Node 24 and npm 11. Delete `frontend/node_modules` and retry |
| `pip install` cannot find a package | Use 64-bit Python 3.12 or 3.13 and upgrade pip: `python -m pip install --upgrade pip` |
| The browser shows an old page after an update | Hard refresh (Ctrl+F5) |

## 13. Project structure

```
backend/
  app/             main.py (app factory and startup), config.py, routers/, schemas/, services/, core/
  model/           champion.joblib, schema.json, thresholds.json, vendored modules, MODEL_CARD.md
  data/            aggregate chart JSON (no individual rows)
  scripts/         chart-data build, reference-case, timing and sample-file helpers
  tests/           pytest suite and fixtures
  requirements.txt, environment.yml, .env.example
frontend/
  src/             api/ (Axios client), components/, pages/, charts/, hooks/, theme/, utils/
  .env.example, package.json, vite.config.js
docs/              api-contract.md, test-register.md, architecture.png, samples/ (one file per format)
scripts/           setup and dev-server scripts (PowerShell and Bash)
.github/workflows/ ci.yml
CONTRIBUTING.md    branch rules and checks
```

## 14. Licence

The dataset, **BAF Base**, is released under **CC BY-NC-SA 4.0** (attribution, non-commercial,
share-alike). Cite: Jesus, S., Pombal, J., Alves, D., Cruz, A., Saleiro, P., Ribeiro, R.P.,
Gama, J. and Bizarro, P. (2022) 'Turning the tables: biased, imbalanced, dynamic tabular
datasets for ML evaluation', *Advances in Neural Information Processing Systems 35 (NeurIPS 2022)*.
This project is coursework for COS30049 (Swinburne Vietnam) for non-commercial use. See
[CONTRIBUTING.md](CONTRIBUTING.md) for how the team works.

### Third-party licences (file reading)

| Package | Version | Licence | Use |
|---|---|---|---|
| PyMuPDF (`pymupdf`) | 1.28.2 | **AGPL-3.0** (Artifex; commercial licences also offered) | Reads PDF text, tables and metadata |
| openpyxl | 3.1.5 | MIT | Reads XLSX sheets and formulas |
| python-docx | 1.2.0 | MIT | Reads DOCX paragraphs, headings and tables |
| python-pptx | 1.0.2 | MIT | Reads PPTX slides, tables and notes |
| python-multipart | 0.0.34 | Apache-2.0 | Parses the multipart upload for FastAPI |
| defusedxml | 0.7.1 | PSF-2.0 | Lets openpyxl block XML entity attacks |

PyMuPDF is under the GNU AGPL-3.0: a service built on it that is offered to others over a network must make
its complete source code available under the same licence. This repository is public, which meets that
condition for this coursework; a closed deployment would need another PDF library or a commercial licence.
