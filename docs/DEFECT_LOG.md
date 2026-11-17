# Defect log

Maintained by QA (P07). Severity: critical, high, medium, low. Last updated 18/11/2026 (P13 re-test of `main` at a8b90da after T14 and H06).
Full test runs for the totals are in `.a3/evidence/P13/` and `.a3/evidence/final/summary.md` (422 back-end tests passed and 1 skipped, 163 front-end tests, lint and build clean).

| ID | Found in | Severity | Steps | Owner | Fix | Status | Re-test result (date) |
|---|---|---|---|---|---|---|---|
| K05-D1 | K05 review, `POST /api/predict` | Medium | Send a JSON integer too large for a float (for example `velocity_6h` = 10^400). The request ended in a 500 instead of a field error. | K05 | Commit e9c152d, merged with K05 (f3da769): 422 `float_type` for that field | Fixed | Pass 17/11: `tests/test_predict.py` case `velocity_6h` 10**400 expects 422 `float_type`; 65 tests in `test_predict.py` and `test_history.py` passed (`retests.txt`) |
| H11-D1 | H11 / P02 | Low (test only) | `test_history.py` privacy test compared field names, so it failed on values that were not stored. The product behaviour was correct. | H11 | Commit 60e1d6d: test now checks stored values, not names | Fixed | Pass 17/11: `test_no_application_values_are_stored_or_written` passes in the final run (`pytest.txt`) |
| P03-D1 | P03 browser walk | Low | Stop the API with the Vite dev proxy running. Screens said "Something went wrong on the service" instead of "Service not reachable". | T08 | Commit 75fee84: a 5xx with no JSON body is treated as unreachable | Fixed | Pass 17/11: `errors.test.js` ("treats a 5xx with ... body as the service being unreachable") and `App.test.jsx` ("shows Retry when the service is unreachable") passed, 22 tests (`retests.txt`); T08 evidence `.a3/evidence/T08/down-assess-360.png`, `down-overview-360.png` |
| P03-D2 | P03 browser walk | Low | After a 503 the top-bar health Retry and the form Retry had the same accessible name. | T08 | Commit 75fee84: health button named "Retry service check"; form Retry is "Retry: <what>" | Fixed | Pass 17/11: `App.test.jsx` finds the button by name "Retry service check"; `ErrorNotice.jsx` sets a distinct `aria-label`; axe 0 violations (`.a3/evidence/T08/axe.txt`) |
| P04-D1 | P04 console check | Low | First page load logged `GET /favicon.ico` 404. | K10 | Commit 87b718d: `public/favicon.svg` and a `<link rel="icon">` in `index.html` | Fixed | Pass 17/11: `vite preview` build served `/favicon.svg` with HTTP 200 (`retests.txt`); the 404 request no longer occurs because the icon is declared |
| P13-D1 | P13 keyboard walk on the shadcn build | Medium | Press Enter on the "History" or "Ask about the tool" button, then Escape or the Close button. Focus lands on the page body (the next Tab goes to the skip link) instead of returning to the button that opened the sheet. The MUI build returned focus to the button (P04). WCAG 2.4.3. Evidence: `.a3/evidence/P13/keyboard-walkthrough.md` phases 4 and 5. | T14 | Fixed 18/11 in T15 | Fixed, awaiting re-test |
| P13-D2 | P13 contrast check | Low | Keyboard focus on a shadcn button shows a 3 px ring of `rgba(30,58,95,0.5)`, which is 2.79:1 against the white page (WCAG 1.4.11 asks 3:1). Links, inputs and radios use a solid 2 px navy outline and are fine. Evidence: `.a3/evidence/P13/summary.md` section 2. | T14 | Fixed 18/11 in T15 | Fixed, awaiting re-test |

## Open items

No critical or high defect is open. P13-D1 (medium) and P13-D2 (low), found on 18/11, were fixed the same day in T15.

| ID | Found in | Severity | Note | Owner | Status |
|---|---|---|---|---|---|
| P11-O1 | P07 docstring scan | Low | One nested helper, `case` in `backend/scripts/build_reference_cases.py:100`, has no docstring (all other app and script modules and functions have one). Rubric comments criterion. | H02 / any | Fixed 17/11, optional fix |
| P04-O1 | P04 observations | Low | Radio focus ring on the Result page slightly overlaps the "5%" text (cosmetic). Plotly chart text inside SVG was not machine-checked for contrast. | T08 | Open, accepted |
| P13-O1 | P13 FraudLM check | Info | Cancel in the chat stops the wait in the browser, but the model keeps writing until it finishes or hits the 60 s limit. A question asked straight after gets a template answer with the note "The language model is answering another question, so this is a template answer." This is the documented busy fallback, not a fault. | H06 | Accepted |
