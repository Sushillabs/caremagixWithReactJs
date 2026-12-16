---
name: referral-risk
description: Use when changing the Referral button in Patient Details (hospitalization risk summary + 8 fixed questions from POST /v1/hospitalization_risk), its risk badge, summary chips, or how it switches back to the normal chat data.
---

# Referral — Hospitalization risk

## Where
- Button + doc pick: `src/features/patients/PatientDetails.jsx` (`latestReferralDoc`, `handleReferral`, desktop button + mobile action).
- API: `getHospitalizationRisk` in `src/api/hospitalApi.js`.
- State: `fetchReferralRisk` + `toReferral` in `src/redux/chatSlice.js` → `askQ.referral`, `askQ.mode = "referral"`.
- UI: `src/features/patients/ConversationCard.jsx` (same card, same 3 tabs). Summary styles: `riskSummaryComponents` in `src/utils/markdownComponents.jsx`.
- Role: `referralRisk` in `src/config/features.js` (caregiver, physician).
- Docs: `docs/referral_hospitalization_risk_frontend_flow.txt` (click → API → UI), `docs/referral_hospitalization_risk_state_flow.txt` (Redux data travel). Update them first when API or flow changes.

## Rules
- No new screen. Referral reuses ConversationCard; only the data source changes, by `askQ.mode`.
- Document = most recent `patient_type: "Referral"` doc of the patient. `dates` are ISO text (`2026-08-06-05:24:31 (Referral)`), so text sort is correct. No Referral doc → button disabled with tooltip.
- Payload: `patient_name, patient_type, patient_date, dates, refresh: false`. No `patient_id` (FE `patient.id` is a random UUID per fetch) and no `user_id` (BE reads the token).
- Referral must never write `askQ.data` or `askQ.initialData`. Home (`restoreInitialChat`) brings the old `/generate_questions` data back from them.
- Clear `askQ.referral` wherever mode returns to `"discharge"`. Late API results are ignored when mode is no longer `"referral"`.
- Badge = `risk_count` of `factors.length` — not `question_count` (that counts questions and can be 12), not a fixed 8. `chart_found: false` → "Risk: Not available" (never show it as 0 / low).
- Errors (400/500) still carry `questions` → keep showing the question buttons; error text goes in the Summary tab, not `askQ.error`.
- Summary is free markdown from the model; its format changes (seen: 4-column table + plain factor lines). Render it full width with risk styles + `markdownTableComponents`; never depend on its wording. Chips appear only when BE bolds the status word.
- Long term: ask BE for fixed JSON (`overview.*`, `factors[]`) and draw the layout from that.

## Later (agreed, not built)
- High / Low label (needs BE `risk_level` or an agreed cutoff).
- Regenerate button (`refresh: true`).
- Factors list from `factors[]`.

## Working rules
- Ask before every commit; write `CHANGELOG.md` (short lines) only right before a commit.
- Phone check at 320px when header buttons or the badge change (they wrap).
