import { useCallback, useEffect, useRef, useState } from "react";
import { saveOasisForm, getOasisForm, clearOasisForm } from "../api/oasisApi";
import { buildSavePayload } from "./payload";
import { AGENCY_KEY, agencyWithTitles } from "../agency/agencySections";

const AUTOSAVE_DEBOUNCE_MS = 1500;

const FORM_META = {
  spec_version: "3.02.0",
  omb_control: "0938-1279",
  omb_expiration: "12/31/2028",
  effective_date: "04/01/2026",
};

function draftKey(formKey, patientId) {
  return `oasis_draft_${formKey}_${patientId}`;
}

/**
 * Local draft (debounced, every change) + server save/load for one OASIS form
 * instance. This hook only exposes `loadFromServer`; when to call it and whether
 * to apply the saved answers (review only) is the Form Shell's decision.
 */
export function useOasisSaveLoad({ formKey, patientId, patientName, schema }) {
  const [status, setStatus] = useState("idle"); // idle | saving | saved | error
  const timerRef = useRef(null);
  const hasAgency = schema.sections.some((section) => section.agency);

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  const saveLocalDraft = useCallback(
    (values) => localStorage.setItem(draftKey(formKey, patientId), JSON.stringify(values)),
    [formKey, patientId]
  );

  const loadLocalDraft = useCallback(() => {
    const raw = localStorage.getItem(draftKey(formKey, patientId));
    return raw ? JSON.parse(raw) : null;
  }, [formKey, patientId]);

  const clearLocalDraft = useCallback(
    () => localStorage.removeItem(draftKey(formKey, patientId)),
    [formKey, patientId]
  );

  // Debounced local draft on every change — server save stays an explicit action,
  // matching legacy's scheduleSave()/doLocalSave() split.
  const scheduleLocalSave = useCallback(
    (values) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => saveLocalDraft(values), AUTOSAVE_DEBOUNCE_MS);
    },
    [saveLocalDraft]
  );

  const saveToServer = useCallback(
    async (values, { patientDetails, reviewerEmail } = {}) => {
      // Backend requires patient_id to update (aerial-view doc §I) — mirror legacy's
      // client-side block so a save never fires a request we know will 400.
      if (!patientId) {
        setStatus("error");
        throw new Error("Patient id is required to save.");
      }
      setStatus("saving");
      const cmsPayload = buildSavePayload(schema, values);
      const payload = hasAgency ? { ...cmsPayload, [AGENCY_KEY]: agencyWithTitles(values[AGENCY_KEY]) } : cmsPayload;
      try {
        await saveOasisForm({
          patient_name: patientName,
          patient_id: patientId,
          form_name: formKey,
          submitted_at: new Date().toISOString(),
          raw_data: payload,
          mapped_data: payload,
          ...(patientDetails ? { patient_details: patientDetails } : {}),
          ...(reviewerEmail ? { reviewer_email: reviewerEmail, form_meta: { form: formKey, ...FORM_META } } : {}),
        });
        setStatus("saved");
      } catch (err) {
        setStatus("error");
        throw err;
      }
    },
    [formKey, patientId, patientName, schema, hasAgency]
  );

  const loadFromServer = useCallback(async () => {
    const res = await getOasisForm({ patient_name: patientName, patient_id: patientId, form_name: formKey });
    const values = res?.raw_data || res?.mapped_data || null;
    return {
      values,
      patientDetails: res?.patient_details ?? null,
      agency: values?.[AGENCY_KEY] ?? null,
    };
  }, [formKey, patientId, patientName]);

  const clearOnServer = useCallback(
    async (agency) => {
      clearLocalDraft();
      if (!patientId && !patientName) return;
      await clearOasisForm({ patient_id: patientId, patient_name: patientName, form_name: formKey });
      if (!hasAgency || !agency) return;
      // The BE clear empties the whole form column, so put the non-CMS data back.
      const agencyOnly = { [AGENCY_KEY]: agencyWithTitles(agency) };
      await saveOasisForm({
        patient_name: patientName,
        patient_id: patientId,
        form_name: formKey,
        submitted_at: new Date().toISOString(),
        raw_data: agencyOnly,
        mapped_data: agencyOnly,
      });
    },
    [clearLocalDraft, formKey, patientId, patientName, hasAgency]
  );

  return {
    status,
    scheduleLocalSave,
    loadLocalDraft,
    clearLocalDraft,
    saveToServer,
    loadFromServer,
    clearOnServer,
  };
}
