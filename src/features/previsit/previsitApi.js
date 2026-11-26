import http from "../../api/httpClient";

export const toPatientKey = (name) => (name || "").toLowerCase().trim().split(/\s+/).join("_");

export const startPrevisit = (data) => http.post("/v1/previsit/runs", data, { withAuth: true });

export const getPrevisitRun = (runId) => http.get(`/v1/previsit/runs/${runId}`, { withAuth: true });

export const getLatestPrevisit = (patientKey) =>
  http.get(`/v1/previsit/patients/${encodeURIComponent(patientKey)}/latest`, { withAuth: true });

export const downloadPrevisitPdf = (runId) =>
  http.get(`/v1/previsit/runs/${runId}/pdf`, { withAuth: true, responseType: "blob" });

export const startExamPlan = (data) => http.post("/v1/diagnosis-report/runs", data, { withAuth: true });

export const getExamPlanRun = (runId) => http.get(`/v1/diagnosis-report/runs/${runId}`, { withAuth: true });

// Assumed routes until BE confirms the save and PDF APIs.
export const saveExamPlan = (runId, data) => http.put(`/v1/diagnosis-report/runs/${runId}`, data, { withAuth: true });

export const downloadExamPlanPdf = (runId) =>
  http.get(`/v1/diagnosis-report/runs/${runId}/pdf`, { withAuth: true, responseType: "blob" });

const DUMMY_TRANSCRIPT =
  "Doctor: Good morning, how have you been feeling since the last visit? Patient: Mostly okay, but I get short of breath when I climb the stairs. " +
  "Doctor: Any chest pain or swelling in your legs? Patient: No chest pain. My ankles swell a little by the evening. " +
  "Doctor: Are you taking the water pill every day? Patient: Most days, I sometimes skip it when I go out. " +
  "Doctor: Okay, let's check your blood pressure and listen to your lungs.";

// Dummy until BE adds GET /ambient-ai/session/:session_id
export const getAmbientSession = (sessionId) =>
  new Promise((resolve) => {
    setTimeout(() => resolve({ session_id: sessionId, transcript: DUMMY_TRANSCRIPT }), 600);
  });

export const getLatestExamPlan = (patientKey) =>
  http.get(`/v1/diagnosis-report/patients/${encodeURIComponent(patientKey)}/latest`, { withAuth: true });
