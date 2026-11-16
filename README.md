# Bank Account Opening Fraud Screening (COS30049 Assignment 3)

A web app that helps a fraud analyst screen one synthetic bank account application at a time.
The analyst enters the application, and the app returns a model score, the review threshold, a
"Needs review" or "Below review threshold" label and the top factors behind the score, together
with interactive charts of the dataset. The app supports decisions only: it never approves,
rejects or blocks an application.

The model is the CatBoost champion from Assignment 2, trained on the synthetic Bank Account
Fraud (BAF) Base dataset. Nothing entered in the form is stored.

> Status: project scaffold. Features arrive task by task; this README grows with them.

## Architecture

| Part | Stack | Folder |
|---|---|---|
| Back end | Python 3.12, FastAPI, Pydantic v2, CatBoost | `backend/` |
| Front end | React 18, Vite, MUI 5, Axios, React Router, Plotly (basic build) | `frontend/` |
| CI | GitHub Actions: pytest, ESLint, Vitest, Vite build | `.github/workflows/ci.yml` |

```
backend/
  app/            main.py (app factory), config.py, routers/, schemas/, services/, core/
  model/          packaged model, field schema and thresholds
  data/           aggregated chart data (no individual rows)
  tests/          pytest suite
frontend/
  src/            api/, components/, pages/, charts/, hooks/, theme/, utils/
scripts/          setup and dev-server scripts (PowerShell and Bash)
```

In development the Vite server (port 5173) proxies every `/api` request to FastAPI (port 8000),
so the browser only talks to one origin.

## Setup

Prerequisites: Python 3.12 (3.13 also works) or conda, Node 24 and npm 11.

**Scripted (creates `backend/.venv` and installs both sides):**

```powershell
# Windows PowerShell
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
```

```bash
# macOS, Linux or Git Bash
bash scripts/setup.sh
```

**Manual, with conda:**

```bash
cd backend
conda env create -f environment.yml
conda activate cos30049-a3-backend
cd ../frontend
npm ci
```

Optional settings: copy `backend/.env.example` to `backend/.env` and
`frontend/.env.example` to `frontend/.env.local`. The defaults work without them.

## Run

Start each side in its own terminal:

| | Windows | macOS / Linux / Git Bash | Plain command |
|---|---|---|---|
| Back end | `scripts\dev-backend.ps1` | `bash scripts/dev-backend.sh` | `cd backend && uvicorn app.main:app --reload` |
| Front end | `scripts\dev-frontend.ps1` | `bash scripts/dev-frontend.sh` | `cd frontend && npm run dev` |

Then open http://localhost:5173. The interactive API docs are at http://127.0.0.1:8000/docs.

## Tests

```bash
cd backend && python -m pytest -q
cd frontend && npm run lint && npm run test && npm run build
```

CI runs the same commands on every push and pull request.

## API

The full API contract is in `docs/api-contract.md` (draft for Meeting 08). Implemented so far:

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | `{status, model_loaded, model_version, fraudlm_enabled}` |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for branch rules and checks.

## Data and licence notes

The BAF Base dataset is synthetic and licensed CC BY-NC-SA 4.0. The raw file is not included in
this repository; only aggregated figures are.
