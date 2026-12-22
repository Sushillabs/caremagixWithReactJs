import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { setJobsId } from "../../redux/jobsIdslice";
import {
  downloadExamPlanPdf,
  getExamPlanVersions,
  getLatestExamPlan,
  saveExamPlan,
  startExamPlan,
  toPatientKey,
} from "./previsitApi";
import { isRunDone, useVisitPrepRun } from "./useVisitPrepRun";
import { pdfFileName, saveBlob } from "./downloadPdf";

function startErrorText(err) {
  const status = err?.response?.status;
  const message = err?.response?.data?.message || "";
  if (status === 503) return "Service busy. Please try again in a moment.";
  if (status === 403) return "Physician or caregiver access required";
  if (message.startsWith("No completed pre-visit brief")) return "Generate the Pre-Visit Brief first.";
  if (message.startsWith("No Ambient AI conversation")) return "Record the visit with Ambient AI first.";
  if (message.startsWith("Ambient session not found")) return "Visit recording expired. Record again.";
  if (message.startsWith("Ambient session has no transcript")) return "Visit recording is empty.";
  return message || err?.message || "Could not start the exam plan";
}

function saveErrorText(err) {
  const status = err?.response?.status;
  if (status === 404) return "Exam plan not found.";
  if (status === 409) return "Exam plan is not ready yet.";
  return err?.response?.data?.message || "Could not save. Please try again.";
}

function pdfErrorText(err) {
  const status = err?.response?.status;
  if (status === 404) return "No exam plan to download.";
  if (status === 409) return "Exam plan is not ready yet.";
  return "Could not create the PDF. Please try again.";
}

const notFoundAsNull = (request) =>
  request.catch((err) => {
    if (err?.response?.status === 404) return null;
    throw err;
  });

export default function useExamPlanJob(patientName, visit) {
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const patientKey = toPatientKey(patientName);
  const jobs = useSelector((state) => state.jobsId.examPlanJobs) || [];
  const lastJob = [...jobs].reverse().find((job) => job.patient_key === patientKey);

  const [cachedResult, setCachedResult] = useState(null);
  const [selectedRunId, setSelectedRunId] = useState(null);
  const [isStarting, setIsStarting] = useState(false);
  const [startError, setStartError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [pdfError, setPdfError] = useState(null);

  const latest = useQuery({
    queryKey: ["examPlan", "latest", patientKey],
    queryFn: () => getLatestExamPlan(patientKey),
    enabled: !!patientKey,
    retry: false,
    staleTime: 0,
  });

  const versions = useQuery({
    queryKey: ["examPlan", "versions", patientKey],
    queryFn: () => notFoundAsNull(getExamPlanVersions(patientKey)),
    enabled: !!patientKey,
    retry: false,
    staleTime: 0,
  });

  const runQuery = useVisitPrepRun("examPlan", lastJob?.job_id);
  const run = runQuery.data;
  const isRunning = !!lastJob && !runQuery.isError && !isRunDone(run);

  const selectedQuery = useVisitPrepRun("examPlan", selectedRunId);

  useEffect(() => {
    if (run?.status !== "completed") return;
    queryClient.invalidateQueries({ queryKey: ["examPlan", "latest", patientKey] });
    queryClient.invalidateQueries({ queryKey: ["examPlan", "versions", patientKey] });
  }, [run?.status, patientKey, queryClient]);

  const generate = async (sessionId = visit?.session_id) => {
    setStartError(null);
    setCachedResult(null);
    setSelectedRunId(null);
    setIsStarting(true);
    try {
      const res = await startExamPlan({
        patient_name: patientName,
        ...(sessionId ? { ambient_session_id: sessionId } : {}),
      });
      if (res?.status === "completed" && res.visit_plan) {
        setCachedResult(res);
        queryClient.invalidateQueries({ queryKey: ["examPlan", "versions", patientKey] });
      } else if (res?.run_id) {
        dispatch(setJobsId({ examPlanJobs: { job_id: res.run_id, patient_name: patientName, patient_key: patientKey } }));
      }
    } catch (err) {
      setStartError(startErrorText(err));
    } finally {
      setIsStarting(false);
    }
  };

  const activeResult = cachedResult || (run?.status === "completed" ? run : null) || latest.data;
  const result = selectedRunId ? selectedQuery.data : activeResult;
  const isOldVersion = !!selectedRunId && result?.is_active === false;

  const save = async (visitPlan, asNewVersion) => {
    setSaveError(null);
    setIsSaving(true);
    try {
      const res = await saveExamPlan(result.run_id, { visit_plan: visitPlan, save_as_new_version: !!asNewVersion });
      const saved = { ...result, ...res, visit_plan: res?.visit_plan || visitPlan };
      setCachedResult(saved);
      setSelectedRunId(null);
      queryClient.setQueryData(["examPlan", "latest", patientKey], saved);
      queryClient.invalidateQueries({ queryKey: ["examPlan", "versions", patientKey] });
      return true;
    } catch (err) {
      setSaveError(saveErrorText(err));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const downloadPdf = async () => {
    setPdfError(null);
    setIsDownloading(true);
    try {
      const blob = await downloadExamPlanPdf(result.run_id);
      saveBlob(blob, pdfFileName(patientKey, `Exam_Plan_Prevention_v${result.version || 1}`));
    } catch (err) {
      setPdfError(pdfErrorText(err));
    } finally {
      setIsDownloading(false);
    }
  };

  let error = startError || pdfError;
  if (!error && run?.status === "failed" && !cachedResult) error = run.error || "Exam plan failed. Please try again.";
  if (!error && runQuery.isError) error = "Could not check the exam plan status. Please try again.";
  if (!error && selectedQuery.isError) error = "This version is not available.";
  if (!error && latest.isError && latest.error?.response?.status !== 404) {
    error = latest.error?.response?.data?.message || "Could not load the exam plan";
  }

  const edited = !!result?.updated_at && !!result?.completed_at && result.updated_at > result.completed_at;

  return {
    plan: result?.visit_plan,
    runId: result?.run_id,
    version: result?.version,
    isOldVersion,
    versions: versions.data?.runs || [],
    selectedRunId: selectedRunId || activeResult?.run_id || null,
    selectVersion: (runId) => setSelectedRunId(runId === activeResult?.run_id ? null : runId),
    edited,
    editedAt: result?.updated_at,
    run,
    isSaving,
    saveError,
    save,
    isDownloading,
    downloadPdf,
    isLoading: latest.isLoading || (!!selectedRunId && selectedQuery.isLoading),
    isStarting,
    isRunning,
    error,
    generate,
  };
}
