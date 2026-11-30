---
name: visit-prep
description: Use when changing Visit Prep in Patient Details (Pre-Visit Brief, Record Visit / Ambient AI transcript, Exam Plan & Prevention) — its APIs, versions, PDF downloads, or the Ambient AI session flow it reads.
---

# Visit Prep (Pre-Visit Brief → Record Visit → Exam Plan)

## Where
- `src/features/previsit/` — `VisitPrepPanel.jsx` (3-step panel, opened from Patient Details "Visit Prep").
- Ambient AI recording itself: `src/hooks/usePhysicianAmbientSession.js` + `src/features/patients/PhysicianAmbientAiPanel.jsx`.
- All routes are in `previsitApi.js` (Ambient write routes are in `src/api/hospitalApi.js`).
- `patient_key` = `toPatientKey(name)`: lower case, spaces → `_` (e.g. `dunn_barbara_l`).

## Step 1 — Pre-Visit Brief (`useBriefJob.js`)
- `POST /v1/previsit/runs`, poll `GET /v1/previsit/runs/{run_id}` (8s), load `GET /v1/previsit/patients/{key}/latest`.
- PDF: `GET /v1/previsit/runs/{run_id}/pdf` (blob) → `<Name>_Previsit_Brief.pdf`.

## Step 2 — Record Visit (`useAmbientVisit.js`, `VisitTranscript.jsx`)
- Source of truth is BE only: `GET /ambient-ai/patients/latest?patient_key=` → `{ success, data }`. 404 = no visit (shown as "No visit recorded yet", not an error).
- Do NOT bring back localStorage for visits (`ambientVisit.js` was removed).
- After Ambient AI Stop, `usePhysicianAmbientSession` invalidates `ambientVisitKey(patientKey)` so this step refreshes.
- Transcript comes from the same response (`data.transcript`); no separate `GET /ambient-ai/session/{id}` call.
- `status: "listening"` + empty transcript → "Recording in progress..." (text is FE-made, not from BE).
- "View SOAP notes" button shows only when `data.pdf_path` exists (status `saved`); opens it with `window.open`, so `pdf_path` must be a public URL.
- Session lives in Redis ~4 h. Start creates the session immediately; leaving before Stop leaves a stuck `listening` session (no cancel API). Known BE bug: `/patients/latest` can return that stuck session instead of a newer `generated` one — fix belongs in BE.

## Step 3 — Exam Plan (`useExamPlanJob.js`, `ExamPlanView/Editor.jsx`, `cleanPlan.js`)
- Generate: `POST /v1/diagnosis-report/runs { patient_name, ambient_session_id? }`, poll `GET /v1/diagnosis-report/runs/{run_id}`.
- Load active: `GET /v1/diagnosis-report/patients/{key}/latest`.
- Versions: `GET /v1/diagnosis-report/patients/{key}/runs` → `{ active_run_id, runs[] }`. Picker shows only when 2+ versions; label uses `created_at` (BE bumps `updated_at` on the old version when it goes inactive).
- Old version: `GET /v1/diagnosis-report/runs/{run_id}`; read-only (Edit hidden), "Viewing old version vN" note.
- Save: `PUT /v1/diagnosis-report/runs/{run_id} { visit_plan, save_as_new_version }`. `model_feedback` lives inside `visit_plan` (no top-level key). Checkbox "Save as new version" = `true`. After save, refetch versions.
- "Edited by physician · time" = `updated_at > completed_at`. BE no longer sends `edited` / `edited_at`.
- PDF: `GET /v1/diagnosis-report/runs/{run_id}/pdf` for the version on screen → `<Name>_Exam_Plan_Prevention_v<N>.pdf`. FE names the file itself (http client returns only the body, no headers).

## Gotchas
- BE dates have no timezone but are UTC (`2026-11-30T07:35:33`). Always format through `formatWhen` in `VisitPrepPanel.jsx` (adds `Z`), never `new Date(value)` directly.
- PDF helper `downloadPdf.js` (`saveBlob`, `pdfFileName`) is shared by Brief and Exam Plan.
- Roles: physician OR caregiver (403 text says both).

## Working rules
- Ask before every commit; write `CHANGELOG.md` (short lines) only right before a commit.
- Phone check at 320px when header buttons change (they wrap).
