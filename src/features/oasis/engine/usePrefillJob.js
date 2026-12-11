import { useCallback, useEffect, useRef, useState } from "react";
import { getOasisPrefillStatus, startOasisPrefill } from "../api/oasisApi";

const POLL_MS = 2000;
const MAX_WAIT_MS = 5 * 60 * 1000;
const MAX_NETWORK_ERRORS = 3;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function errorText(err) {
  const status = err?.response?.status;
  const body = err?.response?.data;
  if (status === 503) return "Prefill is busy. Please try again later.";
  if (status === 404 && body?.error === "Job not found") return "Prefill expired. Please try again.";
  return body?.error || body?.message || err?.message || "Prefill failed.";
}

export default function usePrefillJob({ formKey, patientId }) {
  const [running, setRunning] = useState(false);
  const [percentage, setPercentage] = useState(0);
  const [message, setMessage] = useState("");
  const activeRef = useRef(false);

  useEffect(() => () => {
    activeRef.current = false;
  }, []);

  const showProgress = (job) => {
    setPercentage(job?.percentage ?? 0);
    setMessage(job?.message ?? "");
  };

  const run = useCallback(async () => {
    activeRef.current = true;
    setRunning(true);
    showProgress({ percentage: 0, message: "Starting…" });
    try {
      const started = await startOasisPrefill({ form_name: formKey, patient_id: patientId });
      if (!activeRef.current) return null;
      if (!started?.job_id) return { status: "NO_JOB", message: started?.message || "Nothing to fill from the chart." };

      showProgress(started);
      const deadline = Date.now() + MAX_WAIT_MS;
      let networkErrors = 0;
      while (Date.now() < deadline) {
        await wait(POLL_MS);
        if (!activeRef.current) return null;
        try {
          const job = await getOasisPrefillStatus(started.job_id);
          if (!activeRef.current) return null;
          networkErrors = 0;
          showProgress(job);
          if (job?.status === "COMPLETED" || job?.status === "FAILED") return job;
        } catch (err) {
          if (err?.response) return { status: "ERROR", message: errorText(err) };
          networkErrors += 1;
          if (networkErrors >= MAX_NETWORK_ERRORS) return { status: "ERROR", message: "Could not reach the server." };
        }
      }
      return { status: "ERROR", message: "Prefill is taking too long. Please try again." };
    } catch (err) {
      return activeRef.current ? { status: "ERROR", message: errorText(err) } : null;
    } finally {
      if (activeRef.current) setRunning(false);
      activeRef.current = false;
    }
  }, [formKey, patientId]);

  return { running, percentage, message, run };
}
