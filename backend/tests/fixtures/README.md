# Test fixtures

| File | What it holds | Built by |
|---|---|---|
| `a2_reference_scores.json` | The two A2 example records and Base row numbers with the scores the unmodified A2 worker gave them (H01). | `scripts/verify_against_a2.py` |
| `reference_cases.json` | 10 valid and 10 invalid `POST /api/predict` bodies with expected results (H02). | `scripts/build_reference_cases.py` |

Rebuild `reference_cases.json` from `backend/` with
`python scripts/build_reference_cases.py --base-zip <path>/Base.csv.zip`. The `--base-zip` option is
optional; with it, the script also confirms that no valid case equals a real BAF Base row.

## Valid cases (V01–V10)

All ten are **synthetic**: written by hand from round values inside the `model/schema.json` ranges. None
is a BAF Base row. Each holds the 26 fields in model order, an `fpr_budget`, and under `expected`:
the model score (12 decimals, from `model.bundle.score_records`), the threshold for the case's budget,
the label at that budget, and the label at both budgets. A label is "Needs review" when
`score >= threshold` (0.300830880968 at 5%, 0.567526347484 at 1%), otherwise "Below review threshold".

| ID | Budget | Model score | 5% label | 1% label | What it covers |
|---|---|---|---|---|---|
| V01 | 0.05 | 0.006222038602 | Below | Below | Typical application; three nullable fields null |
| V02 | 0.05 | 0.954165515574 | Needs review | Needs review | High-risk profile |
| V03 | 0.05 | 0.012477895123 | Below | Below | All six nullable fields null; TELEAPP; AA |
| V04 | 0.05 | 0.131217263728 | Below | Below | Every ranged field at its minimum |
| V05 | 0.05 | 0.766243801734 | Needs review | Needs review | Every ranged field at its maximum |
| V06 | 0.01 | 0.377845371413 | Needs review | Below | Between the two thresholds |
| V07 | 0.05 | 0.003329330330 | Below | Below | Established customer; housing BF |
| V08 | 0.05 | 0.035043533310 | Below | Below | Foreign request; housing BG |
| V09 | 0.01 | 0.592158164587 | Needs review | Needs review | Several e-mails per device and date of birth |
| V10 | 0.01 | 0.009157397639 | Below | Below | TELEAPP, no valid mobile, session length null |

Across the set: both labels at both budgets, both budgets in the request, every category level
(`housing_status` BA–BG, `payment_type` AA–AE, `source` INTERNET/TELEAPP, all five `device_os` codes),
each nullable field set to `null` at least once, and the schema minimum and maximum of every ranged field.

## Invalid cases (I01–I10)

Each one changes a single thing in V01's request. `expected_errors` gives the 422 location (`loc`, in
FastAPI's form) and the Pydantic v2 error `type`; the API's `msg` must name the field in plain words.

| ID | Rule | Request change | `loc` | `type` |
|---|---|---|---|---|
| I01 | Missing required field | `velocity_6h` removed | body, application, velocity_6h | missing |
| I02 | Out of range | `name_email_similarity` = 1.5 | body, application, name_email_similarity | less_than_equal |
| I03 | Wrong type | `zip_count_4w` = "1200" | body, application, zip_count_4w | int_type |
| I04 | Bad category code (case) | `device_os` = "Windows" | body, application, device_os | literal_error |
| I05 | Boolean instead of 0/1 | `email_is_free` = true | body, application, email_is_free | literal_error |
| I06 | Null in non-nullable field | `credit_risk_score` = null | body, application, credit_risk_score | int_type |
| I07 | Protected attribute | `customer_age` = 40 added | body, application, customer_age | extra_forbidden |
| I08 | Unknown extra field | `favourite_colour` added | body, application, favourite_colour | extra_forbidden |
| I09 | Unsupported budget | `fpr_budget` = 0.02 | body, fpr_budget | literal_error |
| I10 | Empty body | no body sent (`send_body` false) | body | missing |

## Validation decisions (for K05)

- **Booleans are rejected, not coerced.** `true`/`false` in a binary or numeric field is a 422, so a
  client bug cannot silently send 1 or 0.
- **No numeric strings.** `"1200"` is rejected; JSON numbers only.
- **Whole-number floats are fine for `int` fields** (`25.0`, as in the A2 examples); `25.5` is rejected
  (`int_from_float`).
- **Category codes are case-sensitive** and must equal an option value.
- **`fpr_budget`** is optional (default 0.05) and must be 0.05 or 0.01.
- **`record`** is optional (default true) and must be a JSON boolean; `false` skips the history entry (K05).
- **Extra keys are rejected**; a protected attribute (`customer_age`, `income`, `employment_status`) gets a
  message saying so (OOS07).

`model/validation.py` implements these rules from `schema.json` and returns FastAPI-shaped errors. The
`test_reference_cases.py` tests check it against every invalid case, so K05 can reuse it or test its
Pydantic models against the same cases.
