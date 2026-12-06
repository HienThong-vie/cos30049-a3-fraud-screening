# Test register

Purpose: maps every requirement (FR, NFR, OOS), A1 closure criterion (C01-C12) and rubric line to tests.
Evidence for NFR008 and the report's test appendix. Last updated 06/12/2026 (U12 re-test and doc sync).

Status values: **Pass** (run, date given), **Planned - human** (needs people, not an agent), **Fail** (with date and defect ID).

**Totals (single source for the report):** 06/12/2026 on `thong` after fd9d7b7 (U12-D1 fix) and the U12 doc sync: back end 705 tests, 704 passed, 1 skipped (it needs PyTorch and the FraudLM files); front end 34 files, 244 tests passed; lint and build clean; 948 automated tests passed in all. Output: `.a3/evidence/U12/` (`pytest-after-fix.txt`, `vitest-build-after-fix.txt`, `axe-overflow-retest-after-fix.txt`, `summary.md`). Defects: `docs/DEFECT_LOG.md` (14 logged, all fixed and re-tested). Earlier snapshot: 18/11/2026 on `main` at 8dd4fbd (after T14, H06, T15 and H06b): back end 425 passed, 1 skipped; front end 24 files, 164 tests passed; 589 in all (`.a3/evidence/final/`). Earlier snapshot, P13 re-test at a8b90da:  (after T14 and H06), 18/11/2026: back end 422 passed, 1 skipped (with `Base.csv.zip`); front end 24 files, 163 tests passed; lint and build clean; 585 automated tests passed in all. Output: `.a3/evidence/P13/` (`pytest.txt`, `vitest.txt`, `lint.txt`, `build.txt`, `summary.md`) and `.a3/evidence/final/summary.md`. Defects: `docs/DEFECT_LOG.md` (5 fixed; P13-D1 medium and P13-D2 low open, owner T14). Earlier snapshot: 17/11 on `main` at ba3aacc, 366 + 147 = 513 tests. The older counts in sections 1, 10 and 11 are historical snapshots.
Types: pytest, Vitest, manual browser, timing, review. Test ID prefixes: TC-API (back end), TC-MOD (model),
TC-FE (front end unit), TC-UI (browser), TC-E2E, TC-PERF, TC-PRIV, TC-DOC, TC-REV. Each Must requirement has a
positive (+) and a negative (-) test.

## 1. Tests that exist now (run 16/11/2026)

Back end: `.venv\Scripts\python -m pytest -q` in `backend` gave 39 passed (snapshot of 16/11; see the totals line above for the final count). Front end: `npm run test` in `frontend` gave 2 files, 4 tests passed (same snapshot).

| Test ID | Type | Test function / steps | Expected | Owner | Status | Evidence |
|---|---|---|---|---|---|---|
| TC-MOD-01 | pytest + | `test_model_package.py::test_champion_is_the_frozen_a2_file` | SHA-256 equals 6655ca84... | H01 | Pass 16/11 | pytest log |
| TC-MOD-02 | pytest + | `test_bundle_loads_in_a_clean_interpreter_with_vendored_modules_only` | Pickle loads with vendored modules | H01 | Pass 16/11 | pytest log |
| TC-MOD-03 | pytest + | `test_bundle_structure`, `test_thresholds_json_matches_bundle` | Keys present; 0.300830880968 and 0.567526347484 | H01 | Pass 16/11 | pytest log |
| TC-MOD-04 | pytest + | `test_schema_has_exactly_the_26_model_fields`, `test_schema_kinds_ranges_and_options` | 26 fields, no protected fields | H01 | Pass 16/11 | pytest log |
| TC-MOD-05 | pytest + | `test_a2_examples_score_exactly_as_the_a2_worker` (`fixtures/a2_reference_scores.json`) | Scores equal A2 | H01 | Pass 16/11 | pytest log |
| TC-MOD-06 | pytest + | `test_null_and_baf_codes_give_the_same_score`, `test_one_record_equals_batch_and_extra_keys_are_ignored` | Null and -1 agree | H01 | Pass 16/11 | pytest log |
| TC-MOD-07 | pytest - | `test_missing_field_is_rejected` | Missing field raises | H01 | Pass 16/11 | pytest log |
| TC-MOD-08 | pytest + | `test_scores_are_bounded_and_scoring_is_fast` | Scores in [0,1]; fast | H01 | Pass 16/11 | pytest log |
| TC-MOD-09 | pytest + | `test_base_rows_score_exactly_as_the_a2_worker`, `test_a2_test_month_results_are_reproduced`, `test_every_base_row_passes_the_schema` | Matches A2 metrics | H01 | Pass 17/11 with `Base.csv.zip`: 0 skipped in the final run (`.a3/evidence/final/pytest.txt`) | pytest log |
| TC-API-01 | pytest + | `test_health.py::test_health_returns_ok` | 200 `{status, model_loaded, ...}` | K01 | Pass 16/11 | pytest log |
| TC-API-02 | pytest - | `test_health.py::test_unknown_path_returns_404` | 404 safe body | K01 | Pass 16/11 | pytest log |
| TC-API-03 | pytest +/- | `test_health.py::test_cors_allows_configured_origin_only` | Allowed origin only | K01 | Pass 16/11 | pytest log |
| TC-API-04 | pytest + | `test_contract_schemas.py::test_doc_has_examples_for_every_model`, `test_doc_example_validates`, `test_openapi_includes_contract_models` | Contract doc matches Pydantic models | K02 | Pass 16/11 | pytest log |
| TC-API-05 | pytest - | `test_contract_schemas.py::test_protected_fields_rejected` | customer_age, income, employment_status rejected | K02 | Pass 16/11 | pytest log |
| TC-API-06 | pytest - | `test_contract_schemas.py::test_required_and_nullable_fields`, `test_range_category_binary_and_budget_rules` | Out-of-range, bad category, bad budget rejected | K02 | Pass 16/11 | pytest log |
| TC-FE-01 | Vitest + | `App.test.jsx` "shows the title and a reachable service" | Title and service status shown | K01 | Pass 16/11 | vitest log |
| TC-FE-02 | Vitest - | `App.test.jsx` "shows a recovery hint when the service is down" | Recovery hint, no stack trace | K01 | Pass 16/11 | vitest log |
| TC-FE-03 | Vitest - | `App.test.jsx` "sends unknown paths to the home page" | Redirect | K01 | Pass 16/11 | vitest log |
| TC-FE-04 | Vitest + | `charts/Plot.test.js` "builds a React component from plotly.js-basic-dist-min" | Plotly basic bundle loads | K01 | Pass 16/11 | vitest log |

## 2. Requirement traceability

| Req | Test IDs (+ positive, - negative) | Owner tasks |
|---|---|---|
| FR001 submit one case | TC-UI-01+, TC-E2E-01+, TC-UI-22- | K07, K08 |
| FR002 validate both sides | TC-FE-10+/-, TC-API-10+, TC-API-11- (422 per field type), TC-API-05- | K05, K07 |
| FR003 POST /api/predict | TC-API-10+, TC-API-12- (503), TC-API-13- (500 safe) | K05 |
| FR004 label and score match API | TC-E2E-01+, TC-FE-20+, TC-FE-21- | K08 |
| FR005 threshold, notice, top factors | TC-API-14+ (SHAP sums to raw output), TC-API-15- (no protected factors), TC-UI-03+ | K04, H11, T11 |
| FR006 overview S01 | TC-UI-04+, TC-UI-05- (stats down) | T13, H04a |
| FR007 four interactive charts | TC-UI-10 to TC-UI-13+, TC-UI-14- (empty chart) | T03, T04, T05, T11 |
| FR008 filter and Reset | TC-UI-15+, TC-API-22-, TC-UI-16 (no reload, network log) | T04 |
| FR009 predict plus documented GET | TC-FE-31, TC-API-01..09, TC-API-20, 30, 31, TC-API-50, 51, 55, 56 (file analysis), TC-API-57, 58 (file import), TC-FE-38, TC-DOC-01+ | K03, H04a, H04b, H12, H13 |
| FR010, NFR007 five states | TC-UI-20 to TC-UI-24 (section 4), TC-API-52-, TC-API-53- (file errors), TC-FE-33-, TC-UI-70 | K08, T08, H12, T18 |
| NFR001 timing | TC-PERF-01, TC-PERF-03 (file analysis) (section 3) | P05, H12 |
| NFR004 nothing stored, notice | TC-PRIV-01 to 05 (section 3), TC-API-59, TC-FE-38, TC-UI-30+ | H04b, P02, H12, H13, T19 |
| NFR005 keyboard, labels, contrast | TC-UI-40+ keyboard, TC-UI-41+ labels, TC-UI-42+ contrast 4.5:1, TC-UI-43- axe violations | T08, P04 |
| NFR006 three widths | TC-UI-50 to 52 (section 5) | T13, P04 |
| NFR008 README | TC-DOC-01+, TC-DOC-02+ clean-machine run, TC-DOC-03- deviation log | U05 |
| OOS03 decision support only | TC-UI-60+ (labels "Needs review" / "Below review threshold"), TC-REV-01- (no approve, reject, block, "probability"), TC-API-54- (file steps and summary) | K08, P11, H12 |
| OOS07 protected fields | TC-API-05- (Pass), TC-MOD-04+ (Pass), TC-UI-61- (form has no age, income, employment), TC-API-15-, TC-PRIV-05-, TC-API-54- | K05, K07, H12 |

## 3. Special tests

| Test ID | Req | Type | Steps | Expected | Owner | Status | Evidence |
|---|---|---|---|---|---|---|---|
| TC-PERF-01 | NFR001, C09 | timing | One warm-up, then 20 timed `POST /api/predict` on reference cases | At least 19 of 20 under 3 s | P05 | Pass 17/11: 20/20 under 3 s over live uvicorn; median 48.0 ms, p95 57.1 ms, max 62.4 ms (chat max 2.3 ms, stats/category max 2.9 ms) | `.a3/evidence/P05/performance.md`, `api_predict.csv` |
| TC-PERF-02 | Rubric charts performance | timing | Load each chart endpoint and render | Under 1 s target | P05, P12 | Pass 17/11: /insights first chart median 338 ms cold, 335 ms warm (p95 369 / 353); all three charts 455 / 445 ms; filter redraw 234 ms; factor chart ready with the score; live marker via 3 s poll about 2.99 s (bounded by the poll interval) | `.a3/evidence/P05/performance.md`, `charts_raw.json` |
| TC-PRIV-01 | NFR004, C10 | pytest - | Predict with unique marker values, then GET `/api/predictions` | Response has id, time, score, label, factors only | P02 | Pass 17/11 `test_history.py::test_no_application_values_are_stored_or_written`, `test_summary_keeps_top_three_factors` | pytest log |
| TC-PRIV-02 | NFR004 | pytest - | After predicting, scan captured logs (caplog, stdout) | No submitted value appears | P02 | Pass 17/11 `test_predict.py::test_responses_and_logs_never_hold_application_values` | pytest log |
| TC-PRIV-03 | NFR004 | pytest - | Scan app memory objects and files written under the working directory | No submitted value appears | P02 | Pass 17/11 `test_history.py::test_no_application_values_are_stored_or_written` (memory and files) | pytest log |
| TC-PRIV-04 | NFR004, C10 | pytest - | Analyse a CSV whose notes column holds a unique marker; read the history and the `fraud_api` log (caplog) | History still empty; log has only the request line; no marker in log or response | H12 | Pass 01/12 `test_files_api.py::test_no_history_entry_and_no_content_in_logs` | pytest log |
| TC-PRIV-05 | NFR004, OOS07 | pytest - | Analyse all seven sample files; search responses for note sentences, the PDF author and the injection text | No cell value, sentence or author in any response; protected columns listed as ignored and never in factors, common factors, signals, steps or summary | H12 | Pass 01/12 `test_files_api.py::test_no_input_values_in_the_response`, `test_protected_columns_never_a_reason`; `test_files_parsers.py::test_pdf_pages_title_and_no_author` | pytest log |
| TC-PERF-03 | NFR001 | timing | One warm-up upload, then `POST /api/files/analyze` with a 1,005-row CSV (1,000 scored, factors for 50) | Under 3 s | H12 | Pass 01/12: 0.165 s in process (TestClient) on the development PC | `test_files_api.py::test_thousand_rows_under_three_seconds_after_warm_up` |

## 4. UI states (FR010, NFR007)

Each state has a visible recovery action and no stack trace.

| Test ID | State | Steps | Expected | Owner | Status | Evidence |
|---|---|---|---|---|---|---|
| TC-UI-20 | Loading | Throttle API, submit | Spinner or skeleton, submit disabled | K08 | Pass 17/11 (S02 loading and slow, 1440 and 360) | `.a3/evidence/P03/S02-loading-*.png`, `S02-slow-*.png` |
| TC-UI-21 | Success | Submit a valid case | Score, threshold, label, factors, notice | K08 | Pass 17/11 (S03) | `.a3/evidence/P03/S03-success-*.png` |
| TC-UI-22 | Invalid | Enter out-of-range value | Field-level message, focus on field, no request sent | K07 | Pass 17/11 (0 predict requests sent) | `.a3/evidence/P03/S02-invalid-*.png` |
| TC-UI-23 | Empty | Open History or a filtered chart with no data | Empty message with an action | T08 | Pass 17/11 (S03 no result, S04 empty chart with Reset filters) | `.a3/evidence/P03/S03-empty-*.png`, `S04-empty-*.png` |
| TC-UI-24 | Service error | Stop the API, submit | Safe message with Retry; no stack trace | K08 | Pass 17/11 (network, 503, backend stopped) | `.a3/evidence/P03/S02-network-error-*.png`, `S02-503-*.png`, `S04-service-error-*.png` |

## 5. Responsive (NFR006)

| Test ID | Width | Check | Owner | Status | Evidence |
|---|---|---|---|---|---|
| TC-UI-50 | 360 px | `scrollWidth <= innerWidth` on S01-S04; main actions visible | P04 | Pass 17/11 (10 views incl. History and Chat drawers, overflow 0 px) | `.a3/evidence/P04/layout.txt`, `*-360.png` |
| TC-UI-51 | 768 px | same | P04 | Pass 17/11 (10 views, overflow 0 px) | `.a3/evidence/P04/layout.txt`, `*-768.png` |
| TC-UI-52 | 1440 px | same | P04 | Pass 17/11 (10 views, overflow 0 px; also 200% zoom = 720 CSS px, 7 views, 0 px) | `.a3/evidence/P04/layout.txt`, `labels-motion-zoom.md`, `*-1440.png`, `zoom200-*.png` |

## 6. Back-end and model tests (P02, K04, K05, H02)

H02 invalid cases live in `backend/tests/fixtures/` (merged).

| Test ID | Req | Type | Steps / function | Expected | Owner | Status |
|---|---|---|---|---|---|---|
| TC-API-07 | FR009 | pytest + | GET `/api/model`, `/api/schema` | 200, 26 fields, thresholds | K03 | Pass 17/11 `test_k03_endpoints.py::test_model_card_matches_thresholds_json`, `test_schema_matches_file`; `test_api_contract_coverage.py::test_model_card_body_matches_model`, `test_schema_body_matches_model` |
| TC-API-08 | FR009 | pytest - | Method not allowed on each path | 405 `{detail, code}` | K03 | Pass 17/11 `test_api_contract_coverage.py::test_wrong_method_is_405` (7 paths); `test_k03_endpoints.py::test_405_shape_keeps_allow_header` |
| TC-API-10 | FR003 | pytest + | POST predict with each valid H02 reference case | 200; fields per contract; score equals expected | K05, H02 | Pass 17/11 `test_predict.py::test_valid_case_scores_as_expected`; `test_api_contract_coverage.py::test_predict_body_matches_model` |
| TC-API-11 | FR002 | pytest - | Each H02 invalid case; wrong type per field kind | 422 `{detail:[{loc,msg,type}]}`, field-specific msg | K05, H02 | Pass 17/11 `test_predict.py::test_invalid_case_is_rejected_at_the_expected_place`, `test_strict_field_rules`; `test_api_contract_coverage.py::test_predict_422_per_field_type` |
| TC-API-12 | FR010 | pytest - | Monkeypatch model unavailable | 503 `{detail, code}` | K05 | Pass 17/11 `test_predict.py::test_model_unavailable_gives_503`; `test_api_contract_coverage.py::test_predict_503_when_model_missing`, `test_model_endpoint_503_when_model_missing` |
| TC-API-13 | FR010 | pytest - | Monkeypatch scorer to raise | 500 safe body, no path or trace | K05 | Pass 17/11 `test_predict.py::test_unexpected_error_gives_generic_500`; `test_api_contract_coverage.py::test_unexpected_failure_is_500_with_safe_body`, `test_no_error_response_leaks_a_trace_or_path` |
| TC-API-14 | FR005 | pytest + | Factor contributions sum to raw model output | Equal within tolerance | K04, H11 | Pass 17/11 `test_explain.py::test_contributions_sum_to_raw_output` (10 reference cases, tolerance 1e-6, max difference 1.1e-14), `test_field_aggregation_preserves_total`, `test_mapping_covers_every_model_column`, `test_unmapped_column_fails_loudly` |
| TC-API-15 | OOS07 | pytest - | Factors never name protected fields | None present | K04, H11 | Pass 17/11 `test_explain.py::test_factors_shape_order_direction_and_protection`, `test_protected_factor_is_refused`, `test_predict_endpoint_returns_factors` |
| TC-API-20 | FR007 | pytest + | GET `/api/stats/{monthly,category,score_distribution}` | 200; totals match `references/a2/chart_data.json` | H04a | Pass 17/11 `test_stats.py::test_monthly_returns_all_months`, `test_category_totals_reconcile_for_every_feature`, `test_score_distribution_counts_and_threshold_rounding`; `test_api_contract_coverage.py::test_stats_bodies_match_models` |
| TC-API-22 | FR008 | pytest - | Unknown chart (404), bad `months` or `feature` (422) | Safe errors | H04a | Pass 17/11 `test_stats.py::test_unknown_chart_is_404_with_code`, `test_bad_months_is_422_with_field_message`, `test_protected_or_unknown_feature_is_422`; `test_api_contract_coverage.py::test_unknown_chart_is_404` |
| TC-API-30 | FR009 | pytest + | Predict, list, then DELETE one | History updated | H04b | Pass 17/11 `test_history.py::test_record_flag_controls_storage_and_order`, `test_delete_then_404`; `test_api_contract_coverage.py::test_predictions_list_body_matches_model`, `test_delete_returns_204_with_empty_body` |
| TC-API-31 | FR009 | pytest - | DELETE unknown id | 404 `{detail, code}` | H04b | Pass 17/11 `test_api_contract_coverage.py::test_unknown_history_id_is_404`; `test_history.py::test_delete_then_404` |
| TC-API-40 | FR009, FR010, NFR001, NFR004, OOS03, OOS07 | pytest +/- | POST `/api/chat` with FraudLM off (`tests/test_chat.py`, 67 tests) | Every intent answered from templates; numbers equal `/api/model` and `/api/stats/*`; 422 for empty, over-500-character, unknown-key and protected-factor bodies with no echo; 404 unknown id; FraudLM-on fallback with note; max 4.8 ms over 20 calls | H05 | Passed 17/11 |
| TC-API-50 | FR009 | pytest + | GET `/api/files/formats`; POST `/api/files/analyze` with each of the seven sample formats (`docs/samples/`, built in memory) | 200; exact formats body; contract shape for every format; `found = scored + invalid_count` | H12 | Pass 01/12 `test_files_api.py::test_formats_match_the_contract`, `test_every_sample_format_is_analysed` (7) |
| TC-API-51 | FR009, FR004 | pytest + | Analyse the reference-case CSV at 0.05 and 0.01; XLSX with schema labels as headers | Scores (12 dp), thresholds and labels equal the H02 expected values; rows sorted, at most 3 factors, common factors counted from flagged rows | H12 | Pass 01/12 `test_files_api.py::test_csv_scores_equal_the_reference_scores` (2), `test_rows_sorted_with_three_factors`, `test_common_factors_count_flagged_rows`, `test_xlsx_with_labels_matches_csv_scores` |
| TC-API-52 | FR010 | pytest - | Over 5 MB; unknown or mismatched type; no file; empty file; bad `fpr_budget`; over-long `question`; no model; unexpected error | 413 `FILE_TOO_LARGE`, 415 `UNSUPPORTED_FILE_TYPE`, 422 on `body.file` / `fpr_budget` / `question`, 503 `MODEL_UNAVAILABLE`, safe 500 | H12 | Pass 01/12 `test_files_api.py` (15 error tests: `test_too_large_is_413`, `test_size_is_checked_after_reading_too`, `test_unsupported_type_is_415` (4), `test_missing_file_is_422`, `test_text_instead_of_file_is_422`, `test_empty_file_is_422`, `test_bad_budget_is_422` (3), `test_long_question_is_422_and_blank_is_ignored`, `test_model_unavailable_is_503`, `test_unexpected_error_is_a_safe_500`) |
| TC-API-53 | FR010, NFR004 | pytest - | Zip bomb (size and entries), VBA part and macro extensions, password-protected PDF and Office, wrong magic bytes, damaged zip, JSON depth 21 and 5,000, undecodable text, 51 pages, 101 slides, path in the file name | 422 `file_too_complex` / `file_has_macros` / `file_encrypted` / `file_unreadable` or 415; fixed messages with no trace, path or content | H12 | Pass 01/12 `test_files_security.py` (26 tests) |
| TC-API-54 | OOS03, OOS07 | pytest - | Run the A2 guard's decision and protected-attribute checks over every playbook step, every summary variant and every response; injection text in a TXT file | No decision wording, no protected attribute as a reason; injection reported as `instructions_to_ai`, scores and labels unchanged | H12 | Pass 01/12 `test_files_records.py::test_step_wording_passes_the_guard` (25), `test_template_summary_passes_the_guard` (5); `test_files_api.py::test_wording_never_decides`; `test_files_security.py::test_injection_text_does_not_change_the_result` |
| TC-API-55 | FR009, rubric AI integration | pytest +/- | Parsers per format; header mapping and coercion; signal rules (English and Vietnamese); FraudLM summary with a stand-in backend; `explain_many` against `explain` | Same values as the single-case path; one SHAP call per batch; FraudLM never receives file text; unsafe replies replaced by the template with a note | H12 | Pass 01/12 `test_files_parsers.py` (15), `test_files_records.py` (100), `test_files_api.py::test_fraudlm_summary_never_sees_file_text`, `test_explain.py::test_explain_many_equals_explain_per_row`, `test_explain_many_uses_one_shap_call` |
| TC-API-56 | FR010, NFR004 | pytest - | POST `/api/files/analyze` as a chunked body with no Content-Length; read Starlette's multipart spool limit after importing the router | 411 `LENGTH_REQUIRED` before any parsing; spool limit above the 5 MB file cap, so an accepted upload never reaches the disk | H12 | Pass 01/12 `test_files_api.py::test_chunked_upload_without_length_is_411`, `::test_spool_limit_keeps_accepted_files_in_memory` |
| TC-API-57 | FR009, FR001, FR004 | pytest + | POST `/api/files/import` with the CSV and XLSX samples; one row's `application` sent to `POST /api/predict`; `fpr_budget=0.01` | Counts, scores and labels equal `/api/files/analyze` for the same file; each row carries exactly the 26 model fields; the row's score and label equal `/api/predict`; threshold 0.567526347484 at 1% | H13 | Pass 03/12 `test_files_import.py::test_counts_match_analyze` (2), `test_rows_hold_exactly_the_26_fields`, `test_row_score_equals_predict`, `test_one_percent_budget_threshold` |
| TC-API-58 | FR010 | pytest - | Import a PDF, JSON or DOCX; over 5 MB; no file; bad `fpr_budget`; a CSV with no model columns | 415 `UNSUPPORTED_FILE_TYPE` ("Import takes a CSV or XLSX file"), 413, 422 `file_missing`, 422 on `fpr_budget`; `applications: null` | H13 | Pass 03/12 `test_files_import.py::test_other_formats_are_415` (3), `test_too_large_is_413`, `test_missing_file_is_422`, `test_bad_budget_is_422`, `test_no_matching_columns_gives_null_applications` |
| TC-API-59 | NFR004, OOS07, D23 | pytest - | Import a CSV whose notes column holds a unique marker; read History and the `fraud_api` log; analyse the same file | History unchanged; no cell value in the log; protected columns ignored; `/api/files/analyze` rows still carry no `application` | H13 | Pass 03/12 `test_files_import.py::test_no_history_entry_and_no_content_in_logs`, `test_analyze_rows_have_no_application_key` |
| TC-API-60 | FR009, FR010 | pytest +/- | Edge files: a title row above the header (XLSX, CSV); semicolons with decimal commas; UTF-16 CSV; decimal-comma parsing incl. "1,200"; `MemoryError` in a parser | Same records and scores as the plain file; "1,200" left for validation; `MemoryError` not turned into 422 `file_unreadable` | H12 | Pass 03/12 `test_files_edge_cases.py` (title row, Vietnamese CSV, UTF-16, 6 decimal cases, memory) |
| TC-API-61 | FR010, OOS03 | pytest - | Model mode: a recipe TXT and a grades CSV (nothing to score); import of .xls, .png, .pdf, .docx; 1,005-row import | Template summary at once and FraudLM never called; 415 "CSV or XLSX" without the assistant's list; `truncated` true with 1,000 scored | H12, H13 | Pass 03/12 `test_files_edge_cases.py` (2 + 4 + 1) |
| TC-API-62 | FR004, FR009, D28 | pytest + | FraudLM case reply with the prompt's 4-decimal score and threshold (0.3778, 0.3008); a near tie (0.300790 vs 0.300831); numbers that only contain the score (0.37781, 10.3778) | Reply shows 0.378 and 0.301 like the result page; the near tie keeps its extra decimals; other numbers unchanged; the good case reply still passes the guard | H14 | Pass 05/12 (`test_fraudlm.py::test_reply_shows_score_and_threshold_as_the_page_does`, `test_good_case_reply_is_used_and_grounded_on_the_case`) |
| TC-API-63 | FR010, NFR007, D26 | pytest - | Model mode on a computer that reports 7.8 GB of RAM; RAM read on this PC | Loader status `failed` at once, no backend, log names `MemoryError` and the RAM; chat stays on prepared answers; this PC reads 31.3 GB | H15 | Pass 05/12 (`test_fraudlm.py::test_computer_under_16_gb_does_not_load_fraudlm`, `test_total_memory_is_read`) |
| TC-E2E-01 | C07 | manual browser + | Form to result; compare with API response | Label, score, threshold match | K08, K10 | Pass 17/11 `.a3/scratch/pw/e2e.mjs` against the real back end: V01, V02, V09 at 5% and 1%, 6 of 6 UI scores, thresholds and labels equal a direct `POST /api/predict`; log in `.a3/evidence/K10/e2e.txt` |

## 7. Front-end and review tests (P03, P04, P11)

| Test ID | Req | Type | Check | Owner | Status |
|---|---|---|---|---|---|
| TC-FE-10 | FR002 | Vitest +/- | Validation rules: range, int, category, binary, nullable | K07 | Pass 17/11 `validation.test.js`, `validation.edge.test.js` |
| TC-FE-11 | FR010 | Vitest - | API error normaliser: 422, 404, 503, 500, timeout, network down | K08 | Pass 17/11 `errors.test.js`, `errors.edge.test.js`, `ErrorNotice.test.jsx` |
| TC-FE-20 | FR004 | Vitest + | Result view shows API values unchanged | K08 | Pass 17/11 `ResultPage.test.jsx` |
| TC-FE-21 | FR004 | Vitest - | Missing fields in response give a safe fallback | K08 | Pass 17/11 `ResultPage.test.jsx` (API label shown as returned; empty state without state) |
| TC-FE-30 | FR001, NFR005 | Vitest +/- | Attach a file: labelled paperclip button, real file input, chip and remove, drag-drop; type and size refused on the client with the limit from `GET /api/files/formats` | T18 | Pass 01/12 `FileAnalysis.test.jsx` (4 tests), `api/files.test.js` "checks type, emptiness and size" |
| TC-FE-31 | FR003, FR009 | Vitest + | Multipart POST with `FormData` and the multipart header (the client defaults to JSON); file, budget and question sent; empty question left out; upload progress reported | T18 | Pass 01/12 `api/files.test.js` (3 tests), `FileAnalysis.test.jsx` "sends the typed question with the file" |
| TC-FE-32 | FR004, FR005, OOS03, OOS07 | Vitest + | File alone sent with Enter; card shows summary and source, counts by label, scored rows, common factors, signals, review steps, ignored columns, notice and disclaimer; empty state with "Attach another file" | T18 | Pass 01/12 `FileAnalysis.test.jsx` (2 tests) |
| TC-FE-33 | FR010, NFR007 | Vitest - | Upload progress then reading, Cancel; 413, 415, 422 on the file (server text), 503, network and timeout each shown with Retry; error normaliser maps 413/415/422-file and keeps other kinds | T18 | Pass 01/12 `FileAnalysis.test.jsx` (3 tests incl. `it.each`), `api/files.test.js` (2 tests) |
| TC-FE-34 | FR005, NFR004 | Vitest + | "Ask about this row" sends the row's full model score, threshold, budget, label and factors as chat context; no History entry | T18 | Pass 01/12 `FileAnalysis.test.jsx` |
| TC-FE-35 | NFR004 | Vitest + | CSV export holds row, where, model score, label and factors only (no input values), formula-like cells quoted; nothing written to local or session storage | T18 | Pass 01/12 `FileAnalysis.test.jsx`, `api/files.test.js` "quotes formula-like cells in the export" |
| TC-UI-70 | FR010, NFR005, NFR006 | browser (Playwright) +/- | Attach each of the 7 samples in `docs/samples/` on the Assistant page, 2 in the drawer and the XLSX beside a result, at 1440, 768 and 360 px with reduced motion; focus stays in the composer | T18, H12 | Pass 01/12: 30 uploads, all 200 with a card, overflow none, axe 0 violations, 0 console errors (`.wt/_pw/files-t18.cjs`; `.a3/evidence/H12-T18/`) |
| TC-FE-36 | FR001, FR010, NFR004 | Vitest +/- | Import tab: CSV upload shows the counts and rows; "Open in form" passes the row; a PDF is refused inline with no request; template header is the 26 schema names; a budget change re-sends the kept file; empty state and error with Retry | T19 | Pass 03/12 `FileImport.test.jsx` (6 tests) |
| TC-FE-37 | FR001, NFR005 | Vitest + | `?tab=file` opens the Import tab and the tabs switch back; opening a row fills 26/26 fields with the "Filled from" banner, which Clear form removes | T19 | Pass 03/12 `AssessImport.test.jsx` (2 tests) |
| TC-FE-38 | FR009, NFR004 | Vitest + | `importFile` posts multipart to `/api/files/import` with the budget and no question, and throws a typed error; export of rows that carry `application` holds no input values | T19 | Pass 03/12 `api/files.test.js` (3 tests) |
| TC-UI-71 | FR001-FR005, FR010, NFR004, NFR006 | browser (Playwright) +/- | Running app: import `applications.csv`, template, Open in form, Get model score, back to the file results, 1% budget, XLSX, PDF, the downloaded template, 768 and 360 px, ArrowRight on the tabs | T19, H13 | Pass 03/12: 19/19 checks (4 review / 6 below / 1 not scored; result score 0.954 equals the row; History +1 only after submit; results kept; 1% threshold 0.568; overflow 0 px; 0 console errors) (`.wt/_pw/import-t19.cjs`; `.a3/evidence/T19/`) |
| TC-UI-72 | FR010, NFR001, NFR004 | API + browser (Playwright) +/- | FraudLM mode, running app: 7 samples and 21 edge files (unrelated PDF, DOCX, PPTX, TXT, JSON, CSV, XLSX; blank scan; empty; header only; title row; decimal commas; UTF-16; upper-case and Vietnamese file names; legacy .xls/.doc; PNG; a PNG renamed .csv; 1,500 rows) to both endpoints, then 12 of them dropped in the assistant and 6 on the Import tab | H12, H13, T19 | Pass 03/12: no 5xx, every file answered with a card, an empty state or a clear 415/422; unrelated files under 1 s; server 9.03 GB private memory; 0 console errors (`.wt/_pw/files-edge.cjs`; `.a3/evidence/files-edge-03-12/`) |
| TC-FE-39 | FR010, NFR007, D26 | Vitest +/- | Model-mode reply still pending at 59 s and at 60 s | Up to 59 s "usually takes 20 to 60 seconds"; from 60 s "the model has reached its time limit, so a prepared answer will be shown"; failed mode names the 16 GB need | T22 | Pass 05/12 (`ChatModes.test.jsx`) |
| TC-FE-40 | Rubric UI/UX, D24 | Vitest + | About page | Five members each with a described photo, name and role; every credit group with its entries and "Used for"; BAF licence shown | T20 | Pass 05/12 (`AboutPage.test.jsx`); nav tests list five destinations |
| TC-FE-41 | Rubric real-time, chart performance, D27 | Vitest + | Live feed poll that returns the same history, then a new item | Same `items` object kept (no chart redraw); the new item replaces it | P14 | Pass 05/12 (`liveCharts.test.jsx`) |
| TC-UI-73 | NFR006, rubric UI | browser (Playwright) + | Footer and page length at 1440, 768 and 360 px (and 1440x1400) on every page and after each interaction: import tab, result, what-if add x3, typing, invalid value, reset, a question, budget switch, refresh, filter, table view; every frame sampled during what-if | Footer height, the 96 px gap above it and the space below it never change; short pages (404, refreshed result) keep the footer at the window bottom; no sideways scroll; 0 console errors | T22 | Pass 05/12 after the flex-column fix (before it, short pages left 277-512 px of empty page under the footer) (`.wt/_pw/footer-check.cjs`, `.a3/evidence/T20-T22/footer-check.txt`) |
| TC-UI-74 | FR007, D25 | browser (Playwright) + | Category chart as a dot plot; About page at 1440 and 360 | Dots with 95% interval whiskers and the dashed overall line; About page without sideways scroll; 0 console errors | T21, T20 | Pass 05/12 (`.a3/evidence/T20-T22/category-dot-*.png`, `about-*.png`) |
| TC-UI-75 | FR010, NFR007, D26 | browser (Playwright) +/- | Running app with forced conditions: score delayed 4.5 s; score with no answer; health `failed`; model reply held, page clock run to 5 s and 61 s | "Scoring… usually under 3 seconds.", then "Still working…" after 3 s and the result; timeout notice with Retry at 10 s; "Prepared answers" with the 16 GB reason; "usually takes 20 to 60 seconds" at 5 s and the time-limit text at 61 s | H15, T22 | Pass 05/12, 7 of 7 (`.wt/_pw/conditions-check.cjs`, `.a3/evidence/T20-T22/conditions-check.txt`) |
| TC-UI-76 | NFR005, U12-D1 | Vitest + browser (Playwright) + | Wide screen: open the assistant drawer from the Ask bar, close it with Escape, the Close button and the overlay on Home, Data & model and About; then History with Escape | Focus is back on the Ask bar after every close; History still returns focus to its button; no console error | U12 | Pass 06/12, 9 of 9 on the Ask bar, History pass, 0 console errors (`.wt/_pw/u12-askbar-fix.cjs`, `.a3/evidence/U12/askbar-fix-retest.txt`); `App.test.jsx` "returns focus to the Ask bar after its drawer closes". Failed before fd9d7b7 (focus on the page body) |
| TC-UI-01 | FR001 | manual browser + | Sample case filled, submitted | K07 | Pass 17/11 .a3/evidence/P03/S03-success-*.png |
| TC-UI-03 | FR005 | manual browser + | Factor chart and review notice shown | T11 | Pass 17/11 `.a3/evidence/T05-T11/result-factors-*.png`, `result-factors-table-1440.png`; Vitest `ResultPage.test.jsx`; E2E `.a3/evidence/K10/e2e.txt` |
| TC-UI-04, 05 | FR006 | manual browser +/- | Overview with data; with stats endpoint down | T13, T08 | Pass 17/11 (04: `.a3/evidence/T08/overview-*.png`, `.a3/evidence/P04/overview-*.png`, Vitest `OverviewPage.test.jsx`; 05: `.a3/evidence/T08/down-overview-360.png`) |
| TC-UI-10..13 | FR007 | manual browser + | Zoom, hover, legend toggle, PNG export per chart | T03-T05, T11 | Pass 17/11 for four chart types (monthly line, category bar, score histogram, factor bar): `.a3/evidence/T03-T04/`, `T05-T11/`, `T06-T12/png-*.png` (PNG export); Vitest `charts.test.jsx`, `liveCharts.test.jsx`. Zoom and legend toggle are Plotly built-ins; no separate screenshot of each gesture |
| TC-UI-14 | FR007 | manual browser - | Empty chart message | T04 | Pass 17/11 `.a3/evidence/P03/S04-empty-*.png` ("No data for this selection" with Reset filters) |
| TC-UI-15, 16 | FR008 | manual browser +/- | Month range and feature filter; Reset; no page reload | T04 | Pass 17/11 `.a3/evidence/T03-T04/insights-1440-filtered.png`, `.a3/evidence/P04/keyboard-insights-reset.png`; filter redraw 234 ms in `.a3/evidence/P05/performance.md`; filter errors TC-API-22 |
| TC-UI-17 | Rubric real-time | manual browser + | Score histogram and History update after a new prediction | T05, H04b | Pass 17/11 live marker via 3 s poll about 2.99 s (`.a3/evidence/P05/performance.md`); Vitest `liveCharts.test.jsx`, `HistoryPanel.test.jsx`; `.a3/evidence/T06-T12/history-*.png` |
| TC-UI-30 | NFR004 | manual browser + | Synthetic-data notice visible | K08 | Pass 17/11 (footer and top bar text in every screenshot; `App.test.jsx`) |
| TC-UI-40..43 | NFR005 | manual browser | Keyboard-only flow; labels; contrast 4.5:1; axe | P04 | Pass 17/11 with 1 Low defect (P04-D1). 40 keyboard: full flow completed, 54 Tab stops, focus visible on all, drawer trap-free and Esc returns focus (`keyboard-walkthrough.md`). 41 labels: 41 of 41 Assess controls have a visible label (`labels-motion-zoom.md`). 42 contrast: 0 text failures below 4.5:1 on 8 views, input outline 3.69:1 (`contrast.txt`). 43 axe 4.14.1 WCAG 2.0/2.1/2.2 A and AA: 0 violations on 30 views (`axe.txt`). Reduced motion and 200% zoom pass. |
| TC-UI-40R..43R | NFR005 | manual browser | Re-test on the shadcn build: keyboard walk, labels, contrast, axe | P13, U12 | Pass 06/12 (U12, Playwright and axe-core): 0 WCAG A and AA violations in 36 checks (12 views at 360, 768 and 1440 px), no horizontal overflow, 0 console errors; focus returns to the opener for History (P13-D1) and the Ask bar (U12-D1, fixed in fd9d7b7); button focus ring solid 2 px, 16.81:1 (P13-D2); `.a3/evidence/U12/axe-overflow-retest-after-fix.txt`. Earlier: partial pass 18/11, 1 Medium and 1 Low defect open (P13-D1, P13-D2). 93 Tab stops over six phases (54 for the Assess pass), 0 without a visible focus indicator, 0 off-screen; focus does not return to the opener after closing a sheet (P13-D1). Labels: 34 of 34 Assess controls. Worst text contrast 5.06:1 on the four main screens, 5.42:1 on States and Not found, 5.81:1 on both sheets, 0 failures. Button focus ring 2.79:1 (P13-D2). axe 4.14.1: 0 violations on 24 views. `.a3/evidence/P13/summary.md` |
| TC-PERF-01R | NFR001 | timing + | 20 `POST /api/predict` after 3 warm-ups, FraudLM loaded and idle | P13 | Pass 18/11: median 49.6 ms, p95 53.1 ms, max 55.5 ms, 20 of 20 under 3 s (`.a3/evidence/P13/api_predict.csv`) |
| TC-PERF-02R | FR007, rubric chart performance | timing + | First chart drawn and all three charts drawn on Insights; filter redraw; Assess score time | P13 | Pass 18/11: first chart 333 ms cold, all charts 434 ms cold, filter 221 ms, score shown 203 ms, all under 1 s (`.a3/evidence/P13/charts_raw.json`) |
| TC-PERF-04 | NFR001, NFR006, rubric chart performance | timing (Playwright + DevTools) +/- | Production build, 3 runs: an 8 GB laptop profile (1366x768, CPU 4x) and a mid-range phone (360x780, DPR 3, CPU 6x); load, scroll frames, INP, actions, heap over a long session | P14 | Pass with notes 05/12: laptop LCP 436-1448 ms, 57-103 fps, INP 192 ms or less; phone LCP 784-2632 ms, INP 160 ms on the result and 320 ms on the Data & model filter, first scroll over the charts 24-41 fps (second 99-111); JS heap 5-28 MB, no growth over 15 scores and 20 page changes; API about 140 MB. Fixed on the way: Home prefetch freeze, chart redraw on every poll (D27) (`.a3/evidence/P14/summary.md`) |
| TC-E2E-10 | FR009, FR010, OOS03, rubric AI integration | manual browser + | FraudLM model mode in the browser: badge, two case questions, one general question | P13 | Pass 18/11: badge "Model loading…" to "FraudLM model" in 10.6 s; replies 17.0 s and 19.4 s with source `fraudlm`; general question 0.29 s with source `template` (`.a3/evidence/P13/chat-e2e.log`) |
| TC-E2E-11 | FR010, NFR007 | manual browser - | Cancel during a pending model reply; ask again while the model is still busy | P13 | Pass 18/11: "Question cancelled" shown, input re-enabled; next answer is a template with the busy note, visible at 1440 and 360 px (`.a3/evidence/P13/chat-e2e-2.log`, `chat-fraudlm-fallback-note-*.png`) |
| TC-UI-60, 61 | OOS03, OOS07 | manual browser | Labels and wording; no protected-field inputs | K08, K07 | Pass 17/11: result screens show "Needs review" and "Below review threshold" (`.a3/evidence/K08/result-*.png`); no input for age, income or employment (41 of 41 Assess controls reviewed in `labels-motion-zoom.md`; `test_schema_has_exactly_the_26_model_fields`) |
| TC-REV-01 | OOS03 | review | grep for approve, reject, block, "probability" in UI text | P11 | Pass 17/11: grep of `frontend/src` and `backend/app` finds no user-facing "approve", "block" or "probability"; matches are code comments, CSS `display: block` and the neutral error text "The service rejected the values." |
| TC-REV-02, 03 | Rubric comments, structure | review | Module and function docstrings; layout matches the architecture in README.md | P11 | Pass 17/11 (02: AST scan of `backend/app` and `backend/scripts`: every module has a docstring, 1 nested helper without one, logged as P11-O1; 03: folders match the README tree, 216 files listed by `make_zip.py`) |
| TC-DOC-01..03 | NFR008 | review | README endpoints; clean-machine run; deviation log | U05 | Pass 17/11 clean-machine run, deviations D1 and D2 fixed in the README (`.a3/evidence/U05/clean-machine.md`); `npm ci`, lint, test and build re-run from a clean checkout (`.a3/evidence/final/`) |

## 8. A1 closure criteria (A1 plan, closure table)

| ID | Criterion (short) | Covered by | Status |
|---|---|---|---|
| C01 | Prototype S01-S05 with all states | T01 design, TC-UI-20..24 | Pass 17/11 (screens in `.a3/design/`, states TC-UI-20..24) |
| C02 | Heuristic walkthrough; 3-5 proxy-user sessions in A3 | P06 sessions (humans run; no invented results) | Planned - human |
| C03 | BAF profiled; preprocessing fitted on training months | A2 evidence, TC-MOD-09 | Pass 17/11 (reproduction tests ran with `Base.csv.zip`, 0 skipped) |
| C04 | Model frozen on months 0-5, scored once on 6-7; fairness by age | TC-MOD-09, model card | Pass 17/11 (`test_a2_test_month_results_are_reproduced`, `test_model_card_matches_thresholds_json`) |
| C05 | Packaged model reproduces notebook on reference cases; model card | TC-MOD-05, TC-MOD-09 | Pass 16/11 (reference cases) |
| C06 | POST /predict and a documented GET; contract tests | TC-API-01..15 | Pass 17/11 (366 back-end tests) |
| C07 | Form to result matches API | TC-E2E-01 | Pass 17/11 (6 of 6 cases, K10) |
| C08 | Three or more interactive charts; filter without reload; figures reconcile | TC-UI-10..16, TC-API-20 | Pass 17/11 |
| C09 | States, 360/768/1440, keyboard/labels/contrast, 19 of 20 under 3 s | sections 4, 5, TC-PERF-01, TC-UI-40..43 | Pass 17/11 (states, 0 px overflow at three widths, keyboard, labels, contrast, 20 of 20 under 3 s) |
| C10 | Every Must tested; no critical/high defect open; safe failures; no stored data | this register, `DEFECT_LOG.md`, TC-PRIV-01..03 | Pass 17/11 (five logged defects fixed; no critical or high open; TC-PRIV-01..03 pass) |
| C11 | References, licence, no real personal data | TC-DOC, P11 review | Planned - human (licence and references check at P11/U02; synthetic-data notice TC-UI-30 passes) |
| C12 | Project records complete | Human task, not tested here | Planned - human |

## 9. Rubric lines (45 points)

| Rubric line | Tests | Status |
|---|---|---|
| Report format, architecture, API docs (1, 2, 2) | TC-DOC-01, P11 checklist | Partly Pass (README endpoints pass; report format Planned - human at U02) |
| Code execution (2) | TC-DOC-02 clean-machine run, CI | Pass 17/11 |
| Code comments (1) | TC-REV-02 | Pass 17/11 (1 Low open item P11-O1) |
| Code structure (2) | TC-REV-03 | Pass 17/11 |
| AI integration (3) | TC-MOD-01..09, TC-API-10, 14 | Pass 17/11 |
| Front-end/back-end communication (4) | TC-E2E-01, TC-FE-11, TC-UI-16 | Pass 17/11 |
| Error handling (3) | TC-API-11..13, TC-UI-20..24, TC-FE-11 | Pass 17/11 |
| API design (4) | TC-API-01..08, 20, 30, 31, 40 | Pass 17/11 |
| Real-time (4) | TC-UI-15, 16, 17 | Pass 17/11 |
| Charts: diversity, interactivity, clarity, performance (3, 4, 2, 2) | TC-UI-10..14, TC-PERF-02 | Pass 17/11 |
| UI (3), UX (3) | TC-UI-40..52 Pass 17/11; usability sessions P06 | Partly Pass; sessions Planned - human |

## 10. Back-end run, 17/11/2026 (P02)

`python -m pytest -p no:cacheprovider -v` in `backend`: 258 passed, 0 failed, 0 skipped. Full output: `.a3/evidence/P02/pytest.txt`.
New module `backend/tests/test_api_contract_coverage.py` (40 tests): response-model validation for every documented GET, POST and DELETE, 405 on seven path and method pairs, 422 per field type, 503 and 500 paths, CORS preflight (allowed and refused origin), and one test that hits every error path and checks no body holds a stack trace, file path or source file name. The history clear now runs before every test through `tests/conftest.py`. Chat is covered by TC-API-40 (Passed). TC-API-14 and TC-API-15 passed on 17/11 with H11.

## 11. Front-end run, 17/11/2026 (P03)

Vitest (`npm run test` in `frontend`, branch `task/P03-frontend-checks`): 11 files, 83 tests passed, 0 failed.
New files: `src/api/errors.edge.test.js` (404, odd 422 bodies, cancel, no trace leak), `src/utils/validation.edge.test.js`
(limits, number text, validateAll, summary sentence), `src/components/ErrorNotice.test.jsx` (every error kind, Retry).
Coverage report: `@vitest/coverage-v8` is not installed, so no coverage run (no dependency added).

Browser walk against the real API (port 8018) through Vite (5191), Chrome at 1440 and 360 px, no horizontal overflow
in any state. Screenshots: `.a3/evidence/P03/`.

| State | S02 Assess | S03 Result | S04 Insights |
|---|---|---|---|
| Loading | Pass: "Scoring..." disabled button, status after 3 s "Still working" | Not run in browser (budget switch covered by `ResultPage.test.jsx`) | Pass: 3 skeletons |
| Success | Pass: sample scores | Pass: Needs review, 0.953 vs 0.301 | Pass: 3 plots |
| Invalid | Pass: error summary, 0 predict requests | n/a | n/a |
| Empty | n/a | Pass: "No result yet" with 2 actions | Pass: "No data for this selection" + Reset filters |
| Service error (stopped, aborted, 503) | Pass: Retry, entries kept, no trace; Retry after recovery reaches S03 | Gap: not run in browser | Pass: Retry on every chart, no trace |

503 run: the API was started through a scratch launcher that makes the model load fail (no app code changed);
`/api/health` reported `degraded`, predict showed "Model not available" with Retry. S04 charts still load (stats need no model).

Gaps at the time of the P03 run (closed since, see section 7 and `DEFECT_LOG.md`): FR006 overview page was a placeholder, so TC-UI-04 and TC-UI-05 were Planned; no component test of the
history panel (being changed by another task).

### Defects (P03)

| ID | Severity | Owner | Finding |
|---|---|---|---|
| P03-D1 | Low (fixed in T08, see `DEFECT_LOG.md`) | K08 / T08 | With the API stopped, the Vite dev proxy answers 500, so the screens say "Something went wrong on the service" instead of "Service not reachable". Direct network failures show the right text (aborted-request run). Fix by treating a proxy 500 with no JSON `code` as unreachable, or document the dev-only behaviour. |
| P03-D2 | Low (fixed in T08) | T08 | After a 503 the top-bar health Retry and the form Retry both show (2 Retry buttons); harmless but worth a unique accessible name. |

### Defects (P04)

| ID | Severity | Owner | Finding |
|---|---|---|---|
| P04-D1 | Low (fixed in K10) | T13 (app shell) | `GET /favicon.ico` returns 404, so the browser console logs "Failed to load resource: 404" on the first page load of a session. No icon is declared in `index.html` and `public/` is absent. Add an icon or an empty `<link rel="icon" href="data:,">`. No effect on NFR005 or NFR006. |

P04 observations, not defects: Escape returns focus to the History or Ask button that opened the drawer; the radio focus ring on the Result page overlaps the "5%" label text slightly (cosmetic); the Insights month sliders are named "First month" and "Last month" with the visible caption "Months 0 to 5" beside them; axe lists "incomplete" colour-contrast items on chart and drawer-backdrop regions, which were checked by computed styles instead (`contrast.txt`; chart text inside Plotly SVG was not machine-checked). The History drawer counts every prediction in the session, so counts differ between runs.
