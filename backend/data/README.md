# Chart data

Aggregate JSON behind `GET /api/stats/{chart}` (task H03). Counts and rates only: no rows, no
identifiers. Each file is under 200 KB and records its version, source, generation date and the script
and sample that produced it (`generated_from`).

| File | Chart | Contents |
|---|---|---|
| `monthly.json` | 1 line | per month (0-7): applications, frauds, rate (%), 95% Wilson interval |
| `category_by_month.json` | 2 bar | 11 non-protected features, per level and month: applications, frauds |
| `score_distribution.json` | 3 histogram | 40 bins of model score by class on the A2 test sample (50,000 rows, months 6-7), flagged counts at the 5% and 1% thresholds |

Rebuild (needs `Base.csv.zip`, read in memory only; never copy it into `app/`):

    python scripts/build_chart_data.py --base-zip <path>/Base.csv.zip   # or set BASE_CSV_ZIP

Checks: `python -m pytest tests/test_chart_data.py`.
