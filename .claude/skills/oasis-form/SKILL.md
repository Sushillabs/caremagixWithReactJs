---
name: oasis-form
description: Use when adding or changing OASIS forms (SOC, ROC, FU, DC, DAH, TRN) — CMS items in schemas, or the non-CMS "Additional Fields" tab (agency content) saved under agency_assessment.
---

# OASIS forms

## CMS version
- Follow **CMS OASIS-E2** (effective 2026-04-01). Source: https://www.cms.gov/medicare/quality/home-health/oasis-data-sets
- Agency paper forms may be older (e.g. "RN SOC (1/2023)" = OASIS-E). Do NOT add items CMS removed:
  - M0110 Episode Timing, M2200 Therapy Need (removed in E1, 2025-01-01)
  - GG0130 / GG0170 Discharge Goal column (removed in E1)
  - A1250 Transportation → replaced by A1255 (E2)

## CMS items (`src/features/oasis/schemas/*.schema.js`)
- Field keys, option codes and max lengths stay exactly as the legacy form. Flow/design is shared across forms.
- Patient demographics (M0018, M0014, M0016, M0030, M0040, M0050, M0060, M0063–M0066, M0150) live in `wizard/PrefillDemographics.jsx`, not in the schema.

## Non-CMS agency content (SOC only for now)
- Lives in `src/features/oasis/agency/`:
  - `agencySections.js` — section config (`blocks`), `agencyValues()` (blank + merge saved), `agencyProgress()`, `agencySection` (added at the end of `soc.schema.js` sections)
  - `AgencyAssessment.jsx` — collapsible cards, one per section; picks the renderer per block type
  - `YesNoDateRows.jsx` — block `yesNo`: Yes/No (tap again to clear) + Date(s), optional Specify text and L/R checks
  - `AgencyBlocks.jsx` — block `checks` (checkbox + optional inline detail input/select; `wide: true` = one per line for long labels), `inputs` (labelled text grid; `wide: true` = one per line, `pairs: true` = always 2 columns), `notes` (textarea; `lines` = height), `choice` (single-select buttons, tap again to clear), `choices` (list of choice rows, e.g. Yes/No/NA, each with optional `detail` input), `image` (static picture, no input)
  - Block props: `rows` is always a list (yesNo/score/choices); never reuse it for a number.
  - Supplies use `supplyGroup(group, title, labels)` — keys are `<group>_<slug(label)>` because labels repeat across groups (e.g. `dressing_tape`, `iv_tape`, `gi_tape`); each group gets `<group>_other` + `<group>_other_detail`.
  - `ScoreBlocks.jsx` — block `score` (rows of scored buttons; optional `suggest` from CMS answers with a "Use" button — never auto-fills) and `total` (auto total + risk level, written to `<section>.total` / `<section>.risk_level`; total stays blank until every scored row is answered)
  - `SignatureBlock.jsx` — block `signature` (last card, `agency_assessment.signature.{image, title, date, time}`): `react-signature-canvas` like Visit Notes AI; saves the trimmed PNG as a data URL; fills date/time on first stroke; a saved signature shows as an image with "Clear and sign again". Cards start collapsed (`hidden`), so the canvas mounts at 0px — the ResizeObserver resize is required, don't remove it.
  - `AgencyBlocks.jsx` `MedTableBlock` — block `medTable` (Medications card, before Signature): 2 columns "Medication name & strength" + "Dosage", "+ Add medication" adds a row, ✕ removes one (on the last row it clears instead). Uses `useFieldArray` on `agency_assessment.medications.rows = [{ name, dosage }]`; `sectionValues()` always gives at least 1 blank row; progress counts it filled when any row has a name. Phone: name and dosage stack. Auto-fill of dosage from a BE medication API is a later phase (API not ready).
  - Any block can have `showWhen(sectionValues)` — hidden blocks keep their values (e.g. fall-risk referral shows at total ≥ 10).
  - `images/` — drawings cropped from the agency SOC PDF (p19 pain, p20 skin, p30 fall algorithm). Shown read-only; clickable body map is deferred — nurses write location in text fields.
- CMS suggestion mapping (Fall Risk): A ← M1700 (0→0, 1–3→4 intermittent, 4→2 disoriented), C ← M1860 ≥4 → 2 else M1610=1 or M1620≥1 → 4 else 0, D ← B1000 (0→0, 1–2→2, 3–4→4). No suggestion for B, F, G, H (no matching CMS item). Read CMS codes with `parseInt` (values can be "0" or "00").
- Form state:
  - `yesNo` rows: `agency_assessment.<section>.<row>.{answer, date, specify?, left?, right?}`; `answer` is `"yes" | "no" | ""`
  - other blocks: flat keys `agency_assessment.<section>.<key>` (checkbox → boolean, detail/input/notes → string)
- Keys are snake_case and unique inside a section.
- Choice values are lowercase snake_case codes, never display text: options are `[value, label]` pairs (`YES_NO`, `YES_NO_NA` → `"yes" | "no" | "na"`; `"good"`, `"see_visit_documentation"`). Same as yesNo rows.
- Exact dates use `date: true` (native date picker, saved as `"YYYY-MM-DD"`). Exception: Neuro history `Date(s)` stays free text — nurses write "2019", "03/2021" or several dates.
- If a paper-form page also holds a CMS item (e.g. M1400 on the Respiratory page), keep it in the CMS tab and add a section `hint` pointing to it.
- One "Save All" button (SOC; other forms keep "Save"), same API: `saveToServer` (`engine/saveLoad.js`) adds `agency_assessment` as one nested key inside `mapped_data` / `raw_data` of `POST /save_oasis_json` when the schema has an agency section. Save, Send for Review and Import JSON all go through it. No separate agency API.
- Load: `/get_oasis_json` → `mapped_data.agency_assessment`, applied in review mode only; fill mode starts blank (same as CMS).
- BE XML and LanceDB only read keys from `xml_tags_*.json`, so the nested key is ignored. XML export still sends CMS-only `collectPayload`.
- No clear for non-CMS: on SOC the button reads "Clear CMS". `/clear_oasis_json` empties the whole `oasis_soc`, so `clearOnServer(agency)` saves `{ agency_assessment }` back right after.
- `FillWizard` "already saved?" check skips `agency_assessment`, so only CMS answers trigger the replace prompt.
- Unsaved dot (all 6 forms): one dot on Save, comparing CMS payload (+ agency object on SOC) to a snapshot taken at load and after each save.
- Never put agency data in CMS validation, skip marks, Export JSON or the XML request. Download PDF is the one export that includes it.
- All agency fields are optional. Totals (Braden, Fall Risk) are auto-calculated; Fall Risk scores are suggested from CMS answers but editable.
- Review mode does not lock fields — same as CMS tabs.

## Download PDF (all 6 forms)
- Header button "Download PDF" in `OasisFormPage.jsx` (`handleDownloadPdf`), after "Fill from chart" (review mode).
- `downloadOasisPdf` in `oasisApi.js`: `POST /v1/oasis/fields-pdf` with token, `responseType: "blob"`.
- Payload: `{ patient_id, patient_name, form_name: schema.formKey, mapped_data, download: true }`.
  - `mapped_data` = values on screen (saved or not): `applySkipMarks(collectPayload(...))` like XML, plus `agency_assessment` when the schema has an agency section (blank structure if nothing filled).
  - `download: true` → BE returns the PDF bytes, not JSON with `file_path` (that path is a public `/tmp` URL, so we don't use it).
- File name is built by the FE (`<formKey>_<Patient_Name>.pdf`); the http client returns only the body, no headers.
- Errors arrive as a Blob → `pdfErrorText` reads it for `message` / `error` / `detail`. A 200 that isn't `application/pdf` is treated as an error, so a JSON reply is never saved as `.pdf`.
- No validation before download; partial forms print.
- If the PDF opens in a tab, check the address bar: `file:///.../Downloads` = browser auto-open setting, not code.

## Prefill from chart (all 6 forms)
- Flow doc: `docs/oasis_prefill_frontend_flow.txt` (not in git, `docs/` is ignored). BE doc: `oasis_prefill_api_documentation.txt`.
- APIs (`oasisApi.js`): `startOasisPrefill` → `GET /v1/oasis/prefill?form_name=&patient_id=`; `getOasisPrefillStatus` → `GET /v1/oasis/prefill/status/{job_id}`.
- Hook `engine/usePrefillJob.js`: start, poll every 2 s, stop on leave, max wait `MAX_WAIT_MS` (5 min, BE to confirm real value). Decide by the body `status` (`COMPLETED` / `FAILED`), never the HTTP code — FAILED comes with 200. A start reply without `job_id` is not applied (toast only).
- Fill mode: starts automatically once the form has loaded. Review mode: header button "Fill from chart" → centered confirm popup (amber note when there are unsaved changes) → same flow.
- While running: `busy` → banner "Filling from chart… N% – <BE message>", `<fieldset disabled>` + `pointer-events-none` over the whole form, all header actions disabled except Back.
- Fill rule (`applyPrefill` in `payload.js`): start from the values on screen; for each key in `extracted_keys` that is a field of this form, set it from `mapped_data`. Every other field stays (fill: blank, review: saved answer). Checkbox `"1"/"0"` → true/false. Non-form keys (`M0040_*`, `M0066_*`, `M0150_*`, `A0810`… patient details) are skipped. `extracted_keys` empty → form unchanged, BE message as toast.
- Never auto-save: unsaved dot shows, user saves. Agency data is never touched.
- Skip marks: prefill gives `""` for skipped items; Save writes `"^"` via the form's skip rules (e.g. ROC `GG0170Q = "0"` → R/RR1/S/SS1 = `^`). Not a bug.
- Known BE issues (open): `mapped_data` still holds saved answers (doc says merge; BE said chart only); `M0100` copied from SOC (`"01"`) into other forms; `M0032` date and NA both sent.

## Confirm popups
- `ConfirmPopup` in `OasisFormPage.jsx` (icon, title, message, optional amber `note`, `danger` for a red confirm). Used for "Fill from chart" and Back with unsaved changes ("Stay" / "Leave without saving"). Clear CMS / Clear All still uses `window.confirm`.

## Adding a new agency section
1. Add the section to `AGENCY_SECTIONS` in `agencySections.js` using existing block types (`yesNo`, `checks`, `inputs`, `notes`, `choice`, `choices`, `image`, `score`, `total`, `signature`, `medTable`); labels as on the paper form.
2. Only if no block type fits: add a new type — its blank values in `blockLeaves()` / `sectionValues()`, its renderer in `AgencyAssessment.jsx` `Block`.
3. Check save payload: data appears only under `mapped_data.agency_assessment`, never as top-level CMS keys.

## Working rules
- One phase per turn; ask before every commit.
- Write `CHANGELOG.md` (short lines) only right before a commit.
