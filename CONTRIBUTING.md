# Contributing

## Branch rules

- `main` holds reviewed work only. Nobody commits to it directly.
- Do each planner task on its own branch named `task/<ID>-<slug>`, for example
  `task/K03-get-endpoints` or `task/T04-category-chart`.
- Keep commits small and write the messages in plain English, saying what changed and why.
- A task branch is merged into `main` only after its review passes and CI is green.
- Never force-push, never rewrite `main`'s history, and never make the repository public.

## Before you open a pull request

From `backend/`:

```bash
python -m pytest -q
```

From `frontend/`:

```bash
npm run lint
npm run test
npm run build
```

## What must never be committed

- `.env` files (copy the `.env.example` files instead), API tokens or Kaggle credentials.
- The raw BAF data (`Base.csv` or its zip). Only aggregated chart data goes in `backend/data/`.
- Language-model weights or adapters (`.models/`, `*.pt`, `*.safetensors`, `*.bin`).
- `node_modules/`, `.venv/` and build output (`dist/`).

## Code comments

Every module starts with a docstring or header comment saying what it is for. Every function
has a docstring (arguments, return value, errors raised), and any non-obvious block has a short
comment explaining why it is written that way.
