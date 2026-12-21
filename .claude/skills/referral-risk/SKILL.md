---
name: referral-risk
description: Use when changing the Referral button in Patient Details (Basalt-style review from POST /v1/hospitalization_risk + packet pages from POST /v1/referral_packet_page), its findings, packet viewer, "to resolve" pill, or how it switches back to the normal chat data.
---

# Referral — Hospitalization risk

## Where
- Button + doc pick: `src/features/patients/PatientDetails.jsx` (`latestReferralDoc`, `handleReferral`, desktop button + mobile action).
- API: `getHospitalizationRisk` + `getReferralPacketPage` in `src/api/hospitalApi.js`.
- State: `fetchReferralRisk` + `toReferral` in `src/redux/chatSlice.js` → `askQ.referral`, `askQ.mode = "referral"`.
- UI: `src/features/patients/ConversationCard.jsx` (same card, same 3 tabs). Summary tab = `ReferralReview.jsx` (top facts panel) → `ReferralFindings.jsx` (right) + `ReferralPacketViewer.jsx` (left, react-query; on phones inside `ReferralPacketSheet.jsx`). Helpers: `referralUtils.js`.
- Design: `docs/referral-ui-mockup-v2-basalt-style.png`, BE contract `docs/referral-be-response.png`.
- Role: `referralRisk` in `src/config/features.js` (caregiver, physician).
- Docs: `docs/referral_hospitalization_risk_frontend_flow.txt` (click → API → UI), `docs/referral_hospitalization_risk_state_flow.txt` (Redux data travel). Update them first when API or flow changes.

## Rules
- No new screen. Referral reuses ConversationCard; only the data source changes, by `askQ.mode`.
- Document = most recent `patient_type: "Referral"` doc of the patient. `dates` are ISO text (`2026-08-06-05:24:31 (Referral)`), so text sort is correct. No Referral doc → button disabled with tooltip.
- Payload: `patient_name, patient_type, patient_date, dates, refresh: false`. No `patient_id` (FE `patient.id` is a random UUID per fetch) and no `user_id` (BE reads the token).
- Referral must never write `askQ.data` or `askQ.initialData`. Home (`restoreInitialChat`) brings the old `/generate_questions` data back from them.
- Clear `askQ.referral` wherever mode returns to `"discharge"`. Late API results are ignored when mode is no longer `"referral"`.
- Only one view (old markdown view removed). Header pill = "N to resolve" = FE count of verdict risk + review. No "N of M risk factors" badge (two numbers confused the nurse).
- `verdict` missing (old BE) → FE maps `status`: yes→risk, unknown→review, no→clear; `reason` falls back to `evidence`.
- `chart_found: false` → "Risk: Not available" pill + "No chart data found." (never show as 0 / low). Errors (400/500) → error text in Summary; `questions` still feed the Conversation tab.
- Packet panel shows only when BE sends `packet.total_pages` or any `factors[].source`; else findings take full width.
- Highlight = exact `source.quote` found in page `text` (`splitByQuotes`). Selected = blue, other quotes on page = underline. Not found → page + "exact line not found" note. FE never guesses.
- `source.page` is 1-based. Packet pages are cached by react-query (not Redux).
- Below 1024px the packet panel is hidden; tapping a finding with a source opens `ReferralPacketSheet` (same viewer, same cache). Desktop keeps two panels. Check 320x524 when changing the sheet.

## Later (agreed, not built)
- Regenerate button (`refresh: true`).
- Accept / Decline referral button (needs BE API + role rule).

## Working rules
- Ask before every commit; write `CHANGELOG.md` (short lines) only right before a commit.
- Phone check at 320px when header buttons or the badge change (they wrap).
