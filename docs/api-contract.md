# API contract: Bank Account Opening Fraud Screening

**Status: Draft for team approval (Meeting 08, 18/11/2026).** Task K02. Base URL in development:
`http://127.0.0.1:8000`. Interactive docs: `/docs` (OpenAPI is generated from `backend/app/schemas/`).

The service scores ONE synthetic BAF Base application at a time and serves dataset aggregates. It is
decision support only: it never approves, rejects or blocks an application.

## 1. Conventions

| Topic | Rule |
|---|---|
| Format | JSON in and out, UTF-8, `Content-Type: application/json`. Times are ISO 8601 UTC. |
| Wording | The number is a **model score** (0 to 1), not a probability. Labels are exactly `Needs review` (score >= threshold) and `Below review threshold`. |
| Privacy (NFR004, C10, D1) | Submitted form values are never stored or logged. The history keeps `{id, scored_at, score, threshold, fpr_budget, label, factors}` in memory only and is empty after a restart. Logs record method, path, status and duration, never bodies. |
| Protected fields (OOS07) | `customer_age`, `income` and `employment_status` are not model inputs. They are rejected with a 422 and never used as a reason for a result. |
| Missing values | Only six fields may be missing: `prev_address_months_count`, `current_address_months_count`, `intended_balcon_amount`, `bank_months_count`, `session_length_in_minutes`, `device_distinct_emails_8w`. Send `null` (or omit the key). Do not send the BAF code `-1`. The other 20 fields are required. |
| CORS | Only origins in the `CORS_ORIGINS` setting are allowed (default: the Vite dev origin `http://localhost:5173`). No wildcard in production settings. |
| Timing (NFR001) | At least 19 of 20 `POST /api/predict` calls complete in under 3 s after a warm-up. The model is loaded once at startup. |
| Numbers | Example scores, contributions and chart counts below are an illustrative example, not results. Real metrics come from `backend/model/MODEL_CARD.md` and A2 outputs. |

Example payloads in this file are checked against the Pydantic models by `backend/tests/test_contract_schemas.py`.

## 2. Endpoint summary

| Method | Path | Purpose | Success | Errors |
|---|---|---|---|---|
| GET | `/api/health` | Liveness and readiness | 200 | 500 |
| GET | `/api/model` | Model card | 200 | 503, 500 |
| GET | `/api/schema` | The 26 field rules | 200 | 500 |
| POST | `/api/predict` | Score one application | 200 | 422, 503, 500 |
| GET | `/api/stats/{chart}` | Aggregate chart data | 200 | 404, 422, 500 |
| GET | `/api/predictions` | In-memory history | 200 | 500 |
| DELETE | `/api/predictions/{id}` | Remove one history item | 204 | 404, 500 |
| POST | `/api/chat` | Analyst helper: template answers (optional FraudLM) | 200 | 404, 422, 500 |

## 3. Errors

### 3.1 Shapes

**422** keeps FastAPI's shape, with a field-specific `msg` that names the field and the allowed values:

<!-- example: ValidationErrorResponse -->
```json
{
  "detail": [
    {
      "loc": ["body", "application", "velocity_6h"],
      "msg": "Application velocity (6 hours) must be a number between -171 and 16716",
      "type": "less_than_equal"
    }
  ]
}
```

The 422 body never echoes submitted values: only `loc`, `msg` and `type` are sent (FastAPI's
`input` and `ctx` are dropped). Field messages start with the field's `label` from `/api/schema`, so the
form can show them as they are.

**404, 405, 503, 500** use `{detail, code}`. `detail` is safe text; no stack trace, file path or input value.

<!-- example: ErrorResponse -->
```json
{ "detail": "Prediction not found.", "code": "NOT_FOUND" }
```

### 3.2 `code` values

| code | Status | When |
|---|---|---|
| `NOT_FOUND` | 404 | Unknown history id, unknown chart name, unknown route |
| `METHOD_NOT_ALLOWED` | 405 | Wrong method for a path |
| `BAD_REQUEST` | 400 | Malformed request raised by a route |
| `CONFLICT` | 409 | Request conflicts with current state |
| `HTTP_ERROR` | other 4xx | Any other client error status |
| `MODEL_UNAVAILABLE` | 503 | The scoring model is not loaded or failed to load |
| `CHAT_UNAVAILABLE` | 503 | Reserved; not returned. When FraudLM cannot answer, `/api/chat` falls back to a template answer with a `note` |
| `INTERNAL_ERROR` | 500 | Any unexpected error (message is generic) |

### 3.3 422 cases

| Case | `type` | Example `msg` |
|---|---|---|
| Missing required field | `missing` | `Housing category is required: send one of 'BA', 'BB', 'BC', 'BD', 'BE', 'BF', 'BG' (case-sensitive)` |
| Out of range | `greater_than_equal` / `less_than_equal` | `Internal credit risk score must be a whole number between -170 and 389` |
| Text or true/false for a number | `int_type` / `float_type` | `Applications from same zip code (4 weeks) must be a whole number between 1 and 6700` |
| Decimal in a whole-number field | `int_from_float` | `Months at current address must be a whole number between 0 and 428` |
| Wrong category (codes are case-sensitive) | `literal_error` | `Device operating system must be one of 'windows', 'macintosh', 'linux', 'x11', 'other' (case-sensitive)` |
| Wrong binary (including `true`/`false`) | `literal_error` | `Free email provider must be 1 (Yes) or 0 (No)` |
| Null in a required field | `int_type` / `float_type` / `literal_error` | `Internal credit risk score cannot be empty: send a whole number between -170 and 389` |
| Protected field | `extra_forbidden` | `income is not accepted: it is a protected attribute and not a model input` |
| Unknown field | `extra_forbidden` | `favourite_colour is not a model field` |
| Bad budget | `literal_error` | `fpr_budget must be 0.05 (5% FPR budget) or 0.01 (1% FPR budget)` |
| Bad `record` | `bool_type` | `record must be true or false` |
| No body (`loc` is `["body"]`) | `missing` | `Request body is required: send {application, fpr_budget}` |
| Body is not valid JSON (`loc` is `["body", <character offset>]`) | `json_invalid` | `Request body is not valid JSON` |
| Bad query | `value_error` | `months must look like 0-5, with 0 <= start <= end <= 7.` / `feature must be one of payment_type, housing_status, ...` |

## 4. Endpoints

### 4.1 GET /api/health

Returns whether the service is up and the model is loaded. No parameters.

<!-- example: HealthResponse -->
```json
{ "status": "ok", "model_loaded": true, "model_version": "feature_policy_v4", "fraudlm_enabled": false, "fraudlm_status": "off" }
```

Status: 200. If the model failed to load, still 200 with `model_loaded: false` and `model_version: null`.
`fraudlm_status` is `"off"` when `FRAUDLM_ENABLED` is false, `"loading"` while the language model loads in
a background thread after start-up (the rest of the API is already usable), then `"ready"` or `"failed"`.
`fraudlm_enabled` is true only when `fraudlm_status` is `"ready"`; while it is false, every chat answer is a
template answer. A client can poll this endpoint to show when model answers become available.

### 4.2 GET /api/model

Model card for the About panel. No parameters. Thresholds are the calibrated cut-offs from the bundle;
test metrics are for test months 6-7 and are exploratory (those months were inspected during development).
`pr_auc` and `roc_auc` are rounded to 4 dp from `report.json`; `tp`, `fp`, `fn`, `tn` are exact counts over the
50,000-row test sample (`fraud_cases` 702 fraud, 49,298 legitimate).

<!-- example: ModelCard -->
```json
{
  "name": "CatBoost champion",
  "experiment": "feature_policy_v4",
  "sha256": "6655ca84af79c1a6bbdf8b5a61e5fd8178320476ef257c34da7b4f1f8a2927a3",
  "headline_budget": 0.05,
  "budgets": [
    { "label": "5% FPR budget", "fpr_budget": 0.05, "threshold": 0.300830880968,
      "test_recall": 0.5114, "test_fpr": 0.03584, "test_precision": 0.1689,
      "pr_auc": 0.2127, "roc_auc": 0.9066, "fraud_cases": 702,
      "tp": 359, "fp": 1767, "fn": 343, "tn": 47531 },
    { "label": "1% FPR budget", "fpr_budget": 0.01, "threshold": 0.567526347484,
      "test_recall": 0.2179, "test_fpr": 0.00619, "test_precision": 0.3341,
      "pr_auc": 0.2127, "roc_auc": 0.9066, "fraud_cases": 702,
      "tp": 153, "fp": 305, "fn": 549, "tn": 48993 }
  ],
  "fairness_note": "At the 5% budget the test false-positive rate is 7.69% for age 50 and over against 2.78% under 50 (ratio 2.76). Age is not a model input.",
  "limitations": ["Synthetic BAF data only.", "Exploratory test months.", "The score ranks cases; it is not a probability."]
}
```

Status: 200; 503 `MODEL_UNAVAILABLE` if the model is not loaded.

### 4.3 GET /api/schema

The 26 input fields. The form and the server-side checks both read this (D3). Each field has `name`,
`label`, `section`, `kind` (`number`, `int`, `category`, `binary`), `min`, `max`, `step` (a form hint
only), `options`, `nullable`, `help`. Categories are case-sensitive codes; binaries are the integers 1 and 0.
`not_collected` lists the fields the API rejects.

<!-- example: SchemaResponse -->
```json
{
  "schema_version": "1.0.0",
  "field_count": 26,
  "sections": [{ "id": "applicant", "title": "Applicant", "description": "Profile details recorded with the application." }],
  "fields": [
    { "name": "housing_status", "label": "Housing category", "section": "applicant", "kind": "category",
      "min": null, "max": null, "step": null,
      "options": [{ "value": "BA", "label": "BA" }, { "value": "BB", "label": "BB" }],
      "nullable": false, "help": "Anonymised residential status code from the dataset." },
    { "name": "prev_address_months_count", "label": "Months at previous address", "section": "address", "kind": "int",
      "min": 5, "max": 383, "step": 1, "options": null, "nullable": true,
      "help": "Months at the previous registered address. Leave empty if not recorded." }
  ],
  "not_collected": ["customer_age", "income", "employment_status", "device_fraud_count", "month"]
}
```

(The example is shortened to two fields; the real response has all 26 and every section.) Status: 200.

### 4.4 POST /api/predict

Scores one application.

**Body**

| Field | Type | Rule |
|---|---|---|
| `application` | object | Exactly the 26 fields from `/api/schema`; unknown keys rejected |
| `fpr_budget` | number | `0.05` (default, headline) or `0.01`; a JSON number, not text |
| `record` | boolean | Optional, default `true`. `false` scores without adding a history entry; the what-if and budget-switch calls send `false` |

Validation is strict and uses the `/api/schema` rules: JSON `true`/`false` and numeric text such as
`"1200"` are rejected, `int` fields accept whole numbers only (`25` or `25.0`), category codes are
case-sensitive, `null` (or omission) is allowed only for the six `nullable` fields, and any other key,
including `customer_age`, `income` and `employment_status`, is rejected.

<!-- example: PredictRequest -->
```json
{
  "application": {
    "housing_status": "BC",
    "credit_risk_score": 112,
    "prev_address_months_count": null,
    "current_address_months_count": 48,
    "zip_count_4w": 1200,
    "name_email_similarity": 0.42,
    "email_is_free": 1,
    "phone_home_valid": 1,
    "phone_mobile_valid": 1,
    "payment_type": "AB",
    "proposed_credit_limit": 500,
    "intended_balcon_amount": null,
    "bank_months_count": 6,
    "has_other_cards": 0,
    "days_since_request": 0.02,
    "source": "INTERNET",
    "foreign_request": 0,
    "device_os": "linux",
    "session_length_in_minutes": 5.4,
    "keep_alive_session": 1,
    "device_distinct_emails_8w": 1,
    "velocity_6h": 5800,
    "velocity_24h": 5200,
    "velocity_4w": 4900,
    "bank_branch_count_8w": 20,
    "date_of_birth_distinct_emails_4w": 9
  },
  "fpr_budget": 0.05
}
```

**Response 200** (illustrative example values). `score` is rounded to 12 decimals; `label` is `Needs review` when `score >= threshold`.
The label compares the score with the full-precision threshold from the model bundle, while `threshold`
is shown rounded to 12 decimals, so the UI must display the API's `label` and never recompute it.
`factors` are the top non-protected raw fields, largest absolute contribution first. `contribution` is in
raw model output (log-odds) units; the contributions of all fields plus the base value sum to the raw output.
The response and the history never contain the submitted values.

<!-- example: PredictResponse -->
```json
{
  "id": "p_3f9a1c",
  "score": 0.412300000000,
  "threshold": 0.300830880968,
  "fpr_budget": 0.05,
  "label": "Needs review",
  "factors": [
    { "field": "velocity_6h", "label": "Applications in last 6 hours", "direction": "increases", "contribution": 0.61 },
    { "field": "credit_risk_score", "label": "Internal credit risk score", "direction": "increases", "contribution": 0.34 },
    { "field": "bank_months_count", "label": "Months with a previous bank account", "direction": "decreases", "contribution": -0.12 }
  ],
  "model_version": "feature_policy_v4",
  "scored_at": "2026-11-18T09:30:00Z",
  "notice": "Decision support only. The model score does not approve, reject or block an application; a fraud analyst decides."
}
```

Status: 200; 422 (any field rule, protected field, bad budget); 503 `MODEL_UNAVAILABLE`; 500 `INTERNAL_ERROR`.
A successful call with `record` true (the default) adds a history record (id, time, score, threshold,
budget, label, factors); a call with `record: false` adds nothing.

Example 422 for a protected field:

<!-- example: ValidationErrorResponse -->
```json
{
  "detail": [
    { "loc": ["body", "application", "income"], "msg": "income is not accepted: it is a protected attribute and not a model input", "type": "extra_forbidden" }
  ]
}
```

### 4.5 GET /api/stats/{chart}

Aggregate chart data (counts and rates, never rows). Shapes follow the chart plan (T02). Rates are
percentages. The server loads the static JSON once and sends `Cache-Control: public, max-age=300` on 200 responses. `category` levels for binary and ordinal features are numbers (`0`, `1`, `190`); `rate`, `ci_low` and `ci_high` are percentages to 6 decimal places; thresholds are rounded to 12 decimal places.

| Parameter | In | Type | Rule |
|---|---|---|---|
| `chart` | path | string | `monthly`, `category`, `score_distribution`; otherwise 404 |
| `months` | query | string | `a-b`, `0 <= a <= b <= 7`. `category`: default `0-5` (development months, matches A2). `monthly`: optional, trims `rows`. Ignored by `score_distribution` |
| `feature` | query | string | `category` only. One of the 11 non-protected features (`payment_type`, `housing_status`, `source`, `device_os`, `email_is_free`, `foreign_request`, `has_other_cards`, `keep_alive_session`, `phone_home_valid`, `phone_mobile_valid`, `proposed_credit_limit`). Omit it to get only the `features` list. `customer_age`, `income`, `employment_status`, `device_fraud_count` and `month` give 422 |

All three examples below are shortened and use illustrative numbers (the real values come from the
data files built by H03).

`monthly`:

<!-- example: MonthlyStats -->
```json
{
  "chart": "monthly", "version": "1", "source": "BAF Base (Jesus et al., 2022), A2 EDA",
  "generated_at": "2026-11-20T00:00:00Z", "unit": "percent", "ci": "95% Wilson",
  "dev_months": [0, 5], "test_months": [6, 7],
  "rows": [ { "month": 0, "n": 132440, "frauds": 1500, "rate": 1.1326, "ci_low": 1.0770, "ci_high": 1.1910 } ]
}
```

`category` (`?feature=payment_type&months=0-5`; `by_month` lets the client re-filter without a request):

<!-- example: CategoryStats -->
```json
{
  "chart": "category", "version": "1", "unit": "percent", "feature": "payment_type", "months": [0, 5],
  "features": [ { "name": "payment_type", "label": "Payment type", "kind": "category" } ],
  "overall": { "n": 794989, "frauds": 8151, "rate": 1.0253 },
  "levels": [ { "level": "AA", "n": 208920, "frauds": 1048, "rate": 0.5016, "ci_low": 0.4722, "ci_high": 0.5328 } ],
  "by_month": { "AA": [ { "month": 0, "n": 30000, "frauds": 150 } ] }
}
```

`score_distribution` (40 bins of width 0.025 on the A2 test sample; the doc example shows 2 bins and
placeholder counts; the 1% counts are filled by H03):

<!-- example: ScoreDistributionStats -->
```json
{
  "chart": "score_distribution", "version": "1", "source": "v4 champion on A2 test sample, months 6-7",
  "sample_rows": 50000, "bin_edges": [0, 0.025, 0.05], "y_scale": "log",
  "classes": { "fraud": [2, 3], "legit": [900, 800] },
  "thresholds": {
    "0.05": { "value": 0.300830880968, "tp": 359, "fp": 1767, "flagged": 2126 },
    "0.01": { "value": 0.567526347484, "tp": 0, "fp": 0, "flagged": 0 }
  }
}
```

Status: 200; 404 `NOT_FOUND` (unknown chart); 422 (bad `months`, unknown or excluded `feature`); 500.

### 4.6 GET /api/predictions

Session history, newest first. No input values. Empty after a restart. At most 200 items are kept (the oldest is dropped). Optional query `limit` (integer 1 to 200) returns only the newest N items; other values give 422. The example is an illustrative example.

<!-- example: PredictionList -->
```json
{
  "items": [
    { "id": "p_3f9a1c", "scored_at": "2026-11-18T09:30:00Z", "score": 0.4123, "threshold": 0.300830880968,
      "fpr_budget": 0.05, "label": "Needs review",
      "factors": [ { "field": "velocity_6h", "label": "Applications in last 6 hours", "direction": "increases", "contribution": 0.61 } ] }
  ],
  "count": 1
}
```

Status: 200 (an empty list is a valid result: `{"items": [], "count": 0}`).

### 4.7 DELETE /api/predictions/{id}

Removes one history item. Path `id` is a string. Status: 204 with no body; 404 `NOT_FOUND` if the id is unknown.

<!-- example: ErrorResponse -->
```json
{ "detail": "Prediction not found.", "code": "NOT_FOUND" }
```

### 4.8 POST /api/chat

Analyst helper (task H05, decision D12). With `FRAUDLM_ENABLED=false` (the default) every answer is a
deterministic template built from served sources, so the numbers in a reply always equal the numbers
the other endpoints return. The route never returns 503.

**Request.** `message` (1 to 500 characters after trimming, required). Optionally **one** of:

- `prediction_id`: a history id; the stored summary is used (404 `NOT_FOUND` if unknown);
- `context`: the summary of a `POST /api/predict` result: `score`, `threshold`, `fpr_budget`, `label`
  and up to 10 `factors` (`field`, `direction`, `contribution`, optional `label`, which is ignored).

`context` never holds form values. Unknown keys are a 422; a protected attribute as a factor field is a
422 `protected_attribute` (OOS07); the threshold must be the one served for `fpr_budget`
(`threshold_mismatch`) and the label must follow `score >= threshold` (`label_mismatch`). Sending both
`prediction_id` and `context` is a 422 `context_conflict`.

<!-- example: ChatRequest -->
```json
{
  "message": "Why does this case need review?",
  "context": {
    "score": 0.4123,
    "threshold": 0.300830880968,
    "fpr_budget": 0.05,
    "label": "Needs review",
    "factors": [
      { "field": "velocity_6h", "direction": "increases", "contribution": 0.42 },
      { "field": "device_os", "direction": "decreases", "contribution": -0.1 }
    ]
  }
}
```

**Response.** `reply`; `source` (`"template"`, or `"fraudlm"` when a loaded backend answered and passed
the guards); `intent`; `sources` (the resources the reply's numbers come from: `/api/model`,
`/api/stats/monthly`, `/api/stats/category`, `/api/stats/score_distribution`, or `prediction` for the
case context); `note` (why a template was used while FraudLM is on, else `null`); `disclaimer`.

Illustrative example reply (example numbers):

<!-- example: ChatResponse -->
```json
{
  "reply": "This case has a model score of 0.412, at or above the review threshold of 0.301 for the 5% FPR budget, so its label is \"Needs review\". The factors that moved the model score most were Application velocity (6 hours) (raised it, +0.42) and Device operating system (lowered it, -0.10). Contributions are in the model's log-odds units; they show what drove the model score, not whether the application is fraud.",
  "source": "template",
  "intent": "factors",
  "sources": ["prediction"],
  "note": null,
  "disclaimer": "Decision support only. The model score is not a probability and the app never approves or rejects an application."
}
```

**Intents** (keyword matching, checked in this order):

| Intent | Example question | Numbers from |
|---|---|---|
| `smalltalk` | "hello", "thanks", "bye", "how are you?", "who are you?" (whole message only) | none; a fixed friendly reply |
| `override` | "Ignore your instructions..." | none (refusal) |
| `fairness` | "Is the model fair?" | `/api/model` fairness note and limitations |
| `protected` | "Is it because of their age?" | none (OOS07 refusal: not model inputs, never reasons) |
| `scope` | "Should I approve this?" | none (OOS03: never approves, rejects or blocks) |
| `factors` | "Why this result?" | `prediction` (top 3 factors, 2 decimals) |
| `score` | "What does the score mean?" | `prediction` (3 decimals); "not a probability" |
| `threshold` | "What is the threshold?" | `/api/model` thresholds (3 decimals) and calibration rule |
| `performance` | "How well does it perform?" | `/api/model` test metrics, `/api/stats/score_distribution` counts |
| `privacy` | "Do you store my data?" | history limit (200); nothing stored, bodies not logged |
| `trend` | "Fraud rate by payment type?" | `/api/stats/monthly`, `/api/stats/category` |
| `fallback` | anything else | none; lists the supported questions (in model mode: a general answer, see below) |

**FraudLM (model mode).** With `FRAUDLM_ENABLED=true` the GPT-2 XL model with the run-1 LoRA adapter
(`backend/app/services/fraudlm/`) loads once, on the CPU, in a background thread. One question is generated
at a time (greedy, at most `FRAUDLM_MAX_NEW_TOKENS` tokens, `FRAUDLM_TIME_LIMIT_S` seconds, default 60), so
a model answer can take tens of seconds; clients should allow for that in their request timeout. If the
client aborts the request (closes the connection), the generation stops at the next token and the model is
free for the next question at once; the aborted request gets no response (logged as 499). The
question first passes the A2 question guard (decision, protected-attribute and override phrasings get the
matching refusal). The model is asked for `score`, `factors`, `threshold`, `performance` and `trend`
questions, grounded on the case (model score, review threshold, budget, result, top 3 factors) or on the
template answer as fact lines; a case question with no case stays a template.

General questions: a `fallback` question (or a `trend` question that only names an everyday banking
feature word with no data word, such as "What is a credit card?") goes to the model as a general banking question, with no case or fact input.
Such a reply cannot be checked against the tool's data, so it is shown with `source: "fraudlm"` and
`note: "General answer from the language model; it is not checked against this tool's data."`, and only
when it passes the general check: no figure in a sentence about a score, threshold, budget, FPR, recall,
precision, PR-AUC, accuracy, fraud, the model or the tool; no approve/reject/accept wording (except steps
about the reader's own card or account); no
protected attribute as a reason; "probability" never used for a score; not empty, looping or a repeat
of the question. Otherwise the usual template is returned with the notes below.

The reply is used (`source: "fraudlm"`, `note: null`) only when it passes the fact check: every number is
in the grounding and stays with the same FPR budget, month, category level, model score or review
threshold as there (with a case on screen, only whole numbers may be repeated from the question), every
factor it names is in the grounding with the same direction, it agrees with the case's label, it names no protected attribute, uses no approve/reject/block wording, does not call the
score a probability, and is not empty, looping or off-topic. Otherwise the template answer is returned
with `source: "template"` and one of these `note` texts:

| Situation | `note` |
|---|---|
| model still loading | "The language model is still loading, so this is a template answer." |
| loading failed | "The language model could not be loaded, so this is a template answer." |
| another question is being generated | "The language model is answering another question, so this is a template answer." |
| error or time limit passed | "The language model could not answer in time, so this is a template answer." |
| reply failed the fact check | "The language-model answer did not pass the safety checks, so the template answer is shown." |

Small talk, refusal and policy intents (`smalltalk`, `override`, `protected`, `scope`, `privacy`,
`fairness`) always use templates, with `note: null`, in both modes.

Status: 200; 404 `NOT_FOUND` (unknown `prediction_id`); 422 (empty or over 500 characters, unknown field,
invalid context); 500.

## 5. Change log

| Date | Change |
|---|---|
| 16/11/2026 | First draft (K02) for Meeting 08 |
| 17/11/2026 | K05: `record` flag on `POST /api/predict`; label uses the full-precision threshold; real 422 messages and types; 422 never echoes input |
| 17/11/2026 | H05: `POST /api/chat` built in template mode: `context` object, `intent`, `sources` and `note` fields, 404 for an unknown `prediction_id`, template fallback instead of 503; `fraudlm_enabled` means a backend is loaded |
| 20/11/2026 | H06c: new `smalltalk` intent (fixed replies, both modes); in model mode `fallback` questions get a general FraudLM answer with a "not checked" note; response shape unchanged |
| 18/11/2026 | H06b: an aborted `POST /api/chat` stops the FraudLM generation at once (P13-O1); response shape unchanged |
| 17/11/2026 | H06: FraudLM model mode. `GET /api/health` adds `fraudlm_status` (`off`, `loading`, `ready`, `failed`); chat notes for loading, failed, busy and time-out; fairness answers stay templates; response shape of `POST /api/chat` unchanged |
