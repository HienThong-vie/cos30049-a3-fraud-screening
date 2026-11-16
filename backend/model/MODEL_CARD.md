# Model card: BAF account-opening fraud screening (A2 v4 champion)

This folder packages the model the A3 web app serves. It is the frozen A2 champion: A3 does not retrain
it, re-tune it or re-pick its thresholds. Every number below is copied from a named source file.

Source abbreviations:

- **A2** is the A2 repository `COS30049-InnovationProjectHCMC/cos30049-2-sept2026-asm2-group-1`, branch
  `account-applications`, folder `baf/experiment_suite/`, commit `c4346595a577ab3d033831ab7501eaf8046db254`.
- **refs** is the read-only copy of the A2 outputs in the A3 workspace (`references/a2/`).

## 1. Identity

| Item | Value | Source |
|---|---|---|
| File | `champion.joblib` (151,735 bytes) | A2 `evaluation/baf/feature_policy_v4/champion.joblib` |
| SHA-256 | `6655ca84af79c1a6bbdf8b5a61e5fd8178320476ef257c34da7b4f1f8a2927a3` | A2 `configs/final_models.json` (`checkpoint_sha256`) |
| Experiment / variant | `feature_policy_v4` / `features_setting0_windowNone` | bundle keys `variant`; A2 `configs/final_models.json` |
| Algorithm | CatBoost classifier: 619 trees, depth 4, learning rate 0.035, L2 40, `SqrtBalanced` class weights, seed 42 | pipeline step `classifier` in the bundle |
| Training data | BAF Base, months 0-3 (500,000 rows, 4,825 frauds) | A2 `final_model_data/Base_v4_final_model_data_manifest.json` |
| Threshold calibration | month 4 (50,000 rows, 569 frauds) | same manifest |
| Model selection | month 5 (50,000 rows, 591 frauds) | same manifest |
| Test | months 6-7 (50,000 rows, 702 frauds) | same manifest |

The data are synthetic (Bank Account Fraud suite, Base variant, Jesus et al. 2022, CC BY-NC-SA 4.0).

## 2. Intended use

- Decision support for a fraud analyst who scores one synthetic BAF Base application at a time.
- The output is a **model score** between 0 and 1. It ranks applications and is not a calibrated probability.
- The app labels a case **Needs review** when `score >= threshold` and **Below review threshold** otherwise. It never
  approves, rejects or blocks an application.
- Out of scope: real bank applications, automated decisions, any use of age, income or employment status.

## 3. Inputs

The model takes the 26 raw fields listed in `schema.json`, in the order of `RAW_FIELDS` in `bundle.py`.

- **Not inputs:** `customer_age`, `income` and `employment_status` are protected attributes. They are kept out
  of the model and are never collected (OOS07). `device_fraud_count` is constant in Base, and `month` only defines
  the time split.
- **Missing values:** only six fields can be missing: `prev_address_months_count`, `current_address_months_count`,
  `intended_balcon_amount`, `bank_months_count`, `session_length_in_minutes` and `device_distinct_emails_8w`.
  The API sends `null` for them. The A2 cleaning step `replace_missing_sentinels` also turns the dataset's own codes
  into missing values: exactly `-1` for five of the fields, and **any negative** `intended_balcon_amount`. A record
  sent with `null` and the same record sent with these codes get the same score; a test checks this.
- **Ranges and options** in `schema.json` are the observed minimum and maximum over all 1,000,000 Base rows (months
  0-7) after cleaning, rounded outward to a whole number. `scripts/scan_field_ranges.py` checks that every Base row
  passes them.

## 4. Scoring path

1. The 26 raw fields are put in the training order (`bundle.build_features`).
2. `replace_missing_sentinels` (vendored from A2 `pipelines/baf/src/ai4cyber/data.py`) runs.
3. `baf_features` (vendored from A2 `training_model/upgrade_support.py`) builds 60 candidate features. These are
   missing-value flags and their count, `log1p` of six counts, two velocity ratios, device emails x foreign request,
   "both phones invalid", and the `payment_type|device_os` combination.
4. Inside the pickled pipeline, `FeatureScreen` keeps 44 of the 60 features. It drops the 16 missing-value flags of
   fields that were never missing in training. `NativeFrame` then turns the 5 category columns into text and
   CatBoost scores the rows.
5. The fraud-class score is rounded to 12 decimals (bundle key `prediction_decimals`), as the A2 worker did.

The bundle is loaded **once** per process (`bundle.load_bundle`, called from the FastAPI lifespan). The load
takes about 0.03 s after imports and about 1.5 s including the first import of pandas, scikit-learn and CatBoost.
One record then scores in about 17-23 ms on the development PC.

## 5. Review thresholds

| FPR budget | Threshold (bundle value) | Shown as | Calibration FPR (month 4) | Calibration alert rate | Source |
|---|---|---|---|---|---|
| 5% (headline) | 0.30083088096800004 | 0.300830880968 | 4.999% | 5.572% | bundle `policy_thresholds['point\|0.05\|none']` |
| 1% | 0.5675263474840001 | 0.567526347484 | 0.999% | 1.256% | bundle `policy_thresholds['point\|0.01\|none']` |

`thresholds.json` repeats these values, and a test checks them against the bundle. The bundle's own default
`threshold` key is the 1% value, which was A2's display default. A3 uses the 5% budget as the headline, as the
A2 report does.

## 6. Results on test months 6-7 (exploratory)

The same test months were inspected across four A2 development versions. These are exploratory results, not
an untouched final evaluation (A2 `configs/final_models.json`, `test_interpretation`).

| Metric | 5% budget | 1% budget | Source |
|---|---|---|---|
| PR-AUC (budget-independent) | 0.2127 | 0.2127 | A2 `evaluation/baf/feature_policy_v4/report.json` (`test_policies`, `pr_auc` 0.21266755368540877) |
| ROC-AUC | 0.9066 | 0.9066 | same (`roc_auc` 0.9065731011550314) |
| Recall | 51.14% (359 of 702) | 21.79% (153 of 702) | same (`recall`, `tp`, `fn`) |
| FPR | 3.584% (1,767 of 49,298) | 0.619% (305 of 49,298) | same (`fpr`, `fp`, `tn`) |
| Precision | 16.89% | 33.41% | same (`precision`) |
| F1 | 0.254 | 0.264 | same (`f1`) |
| Alert rate | 4.252% | 0.916% | same (`alert_rate`) |

Cross-checks: the same values appear in A2 `configs/final_models.json` (`operating_points`), and the A2 report
(`references/a2/HCMC_COS30049.2-Group1-A2_Report-2.pdf`, Table 2 and Table C4) gives them rounded (PR-AUC 0.213,
recall 51.1%, FPR 3.58%, precision 16.9%; 21.8% and 33.4% at 1%).

A3 reproduced these figures itself. `scripts/verify_against_a2.py` rebuilt the 50,000-row test sample from the raw
Base rows (months 6-7, stratified by month and label, seed 44) and scored it with this package. TP, FP, FN, TN,
recall, FPR, precision, PR-AUC and ROC-AUC all equal `report.json` exactly at both budgets.

## 7. Fairness (observed, not causal)

At the 5% budget, legitimate applicants aged 50 and over had a test FPR of **7.69%** (618 of 8,034), against
**2.78%** (1,149 of 41,264) for those under 50. That is a ratio of **2.76** (95% CI 2.51-3.04). At 1% the FPRs
are 1.76% and 0.40%, a ratio of 4.42.

Sources: A2 `evaluation/baf/final_evidence/fairness_age.json`; refs `tables/v4_fairness_age.csv` (ratio and CI);
A2 report section 7.2.5. Age is not an input, so other features act as proxies. Leaving age out does not make the
model fair. `scripts/verify_against_a2.py` reproduces the four false-positive counts from the raw rows. The age
field is read there for this check only.

## 8. Limitations

- Synthetic data. The test results are exploratory, and drift after month 7 is unknown.
- The score ranks risk but is not a probability. Thresholds trade missed frauds against analyst workload, and
  the real FPR can differ from the budget (3.58% against 5% on test).
- The FPR is higher for older applicants (section 7).
- Ranges in `schema.json` are the training data's support. Values outside them are rejected, not extrapolated.
- Category codes (`AA`-`AE`, `BA`-`BG`) are anonymised in BAF and carry no readable meaning.

## 9. Package contents and environment

| File | Purpose |
|---|---|
| `champion.joblib` | the frozen pipeline (checked by SHA-256 on every load) |
| `bundle.py` | `load_bundle`, `build_features`, `score_records`, `catboost_frame` (for explanations) |
| `vendor/upgrade_support.py` | `FeatureScreen`, `NativeFrame`, `baf_features` (registered as `upgrade_support` for unpickling) |
| `vendor/ai4cyber/data.py`, `constants.py` | `replace_missing_sentinels` and its two constants |
| `schema.json`, `thresholds.json` | the 26-field schema and the thresholds per budget |

Checked on Python 3.13.12 (Windows 11) with numpy 2.5.4, pandas 3.1.1, scikit-learn 1.9.1, catboost 1.2.10,
joblib 1.6.0 and scipy 1.18.1, which match the A2 lock file (`requirements-lock.txt`) and are pinned in
`backend/requirements.txt`. The target for the
README is Python 3.12, as in A2 `environment.yml`.

## 10. Factor explanations

`POST /api/predict` returns the top 5 raw fields behind each score (`app/services/explain.py`).

1. CatBoost computes exact tree SHAP values with `get_feature_importance(type='ShapValues')` on the 44-column frame
   it scores (`bundle.catboost_frame`). The values are in raw model output (log-odds) units. The expected value
   plus the 44 contributions equals the raw output, and the sigmoid of the raw output is the model score.
2. Each column is mapped back to the raw field or fields it is built from (table below). When a column comes
   from two fields, its contribution is split **equally** between them, because tree SHAP gives one value for
   the combined column and has no basis for a finer split.
3. The contributions are summed per raw field. The split keeps the total, so the 26 field contributions plus the
   expected value still equal the raw output.
4. Fields are ranked by absolute contribution, and the top 5 non-zero ones are returned as
   `{field, label, direction, contribution}`. `label` comes from `schema.json`. `direction` is `increases` for a
   positive contribution (towards "Needs review") and `decreases` for a negative one.

| Model column(s) | Raw field(s) | Split |
|---|---|---|
| the 26 raw fields | the same field | whole |
| `<field>_missing` (6 columns: previous and current address months, initial transfer amount, bank months, session length, device emails) | `<field>` | whole |
| `<field>_log1p` (`velocity_6h`, `velocity_24h`, `velocity_4w`, `zip_count_4w`, `bank_branch_count_8w`, `device_distinct_emails_8w`) | `<field>` | whole |
| `velocity_6h_to_velocity_24h` | `velocity_6h`, `velocity_24h` | equal halves |
| `velocity_24h_to_velocity_4w` | `velocity_24h`, `velocity_4w` | equal halves |
| `device_emails_foreign` | `device_distinct_emails_8w`, `foreign_request` | equal halves |
| `phone_both_invalid` | `phone_home_valid`, `phone_mobile_valid` | equal halves |
| `payment_device` | `payment_type`, `device_os` | equal halves |
| `missing_numeric_count` | the fields missing in this application; if none is missing, the six fields that can be missing | equal shares |

Safeguards:

- An unmapped model column raises an error instead of being dropped (`check_mapping`).
- The mapping is checked at import to refer only to the 26 inputs. A protected attribute (`customer_age`, `income`,
  `employment_status`) can never be a factor (OOS07), and a second check runs on every result.
- `tests/test_explain.py` checks that, for the 10 valid reference cases, the expected value plus the contributions
  equals CatBoost's raw output within 1e-6 (observed error below 1.2e-14). It also checks that the sigmoid gives
  back the stored score, that the per-field total is kept, that directions match signs and that the factors reach
  the API.
- A full predict with factors takes about 60-70 ms on the development PC (median of 20 calls after a warm-up).

The factors describe how this model reached its score. They are not causes of fraud. Because the split is equal,
the share of a two-field column is a convention, not a measured value.
