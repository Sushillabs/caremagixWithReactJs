import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { extractCms485, getCms485Status, saveCms485, createCms485Pdf } from "./api/cms485Api";

const POLL_MS = 2500;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function errorText(err, fallback) {
  const data = err?.response?.data;
  if (data?.error || data?.message) return data.error || data.message;
  if (err?.response?.status === 503) return "Service is busy. Please try again in a minute.";
  if (err?.isAxiosError) return fallback;
  return err?.message || fallback;
}

export default function useCms485Form({ patient_name, patient_type, dates }) {
  const identity = useMemo(
    () => ({ form_name: "POC", patient_name, patient_type, dates }),
    [patient_name, patient_type, dates]
  );

  const [phase, setPhase] = useState("loading");
  const [form, setForm] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressMessage, setProgressMessage] = useState("");
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfLink, setPdfLink] = useState(null);

  const session = useRef(0);
  const hasForm = useRef(false);

  const showForm = useCallback((nextForm) => {
    hasForm.current = true;
    setForm(nextForm);
    setDirty(false);
    setError(null);
    setPhase("ready");
  }, []);

  const runExtract = useCallback(
    async (id, regenerate) => {
      const live = () => session.current === id;
      setPhase(regenerate ? "filling" : "loading");
      setProgress(0);
      setProgressMessage("Filling from patient chart...");
      setError(null);

      try {
        const start = await extractCms485({ ...identity, regenerate });
        if (!live()) return;

        if (start?.form) {
          showForm(start.form);
          return;
        }
        if (!start?.job_id) throw new Error(start?.error || "Could not load the form. Please try again.");

        setPhase("filling");
        while (live()) {
          await sleep(POLL_MS);
          if (!live()) return;
          const res = await getCms485Status(start.job_id);
          if (!live()) return;

          if (res?.status === "COMPLETED") {
            if (!res.form) throw new Error("The filled form was not returned. Please try again.");
            showForm(res.form);
            return;
          }
          if (res?.status === "FAILED") throw new Error(res.message || "Could not fill the form from the chart.");

          setProgress(Number(res?.progress) || 0);
          if (res?.message) setProgressMessage(res.message);
        }
      } catch (err) {
        if (!live()) return;
        const message = errorText(err, "Could not load the form. Please try again.");
        if (hasForm.current) {
          toast.error(message, { id: "cms485-fill" });
          setPhase("ready");
        } else {
          setError(message);
          setPhase("error");
        }
      }
    },
    [identity, showForm]
  );

  useEffect(() => {
    const runs = session;
    const id = ++runs.current;
    runExtract(id, false);
    return () => {
      runs.current++;
    };
  }, [runExtract]);

  const retry = () => runExtract(session.current, false);

  const fillAgain = () => runExtract(session.current, true);

  const updateForm = (updater) => {
    setForm(updater);
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await saveCms485({ ...identity, form });
      if (res?.form) setForm(res.form);
      setDirty(false);
      toast.success("Plan of Care saved.", { id: "cms485-save" });
    } catch (err) {
      toast.error(errorText(err, "Could not save. Please try again."), { id: "cms485-save" });
    } finally {
      setSaving(false);
    }
  };

  const downloadPdf = async () => {
    const tab = window.open("", "_blank");
    setPdfLoading(true);
    setPdfLink(null);
    try {
      const res = await createCms485Pdf({ ...identity, form });
      if (!res?.form_link) throw new Error("PDF link was not returned. Please try again.");
      if (tab) {
        tab.opener = null;
        tab.location.href = res.form_link;
      } else {
        setPdfLink(res.form_link);
      }
    } catch (err) {
      tab?.close();
      const fallback =
        err?.response?.status === 404 ? "Save the form first, then download." : "Could not create the PDF. Please try again.";
      toast.error(errorText(err, fallback), { id: "cms485-pdf" });
    } finally {
      setPdfLoading(false);
    }
  };

  return {
    phase,
    form,
    dirty,
    progress,
    progressMessage,
    error,
    saving,
    pdfLoading,
    pdfLink,
    retry,
    fillAgain,
    updateForm,
    save,
    downloadPdf,
  };
}
