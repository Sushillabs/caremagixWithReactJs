import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { Check, Download, FileText, Loader2, Pencil } from "lucide-react";
import BriefView from "./BriefView";
import ExamPlanView from "./ExamPlanView";
import ExamPlanEditor from "./ExamPlanEditor";
import VisitTranscript from "./VisitTranscript";
import PhysicianAmbientAiPanel from "../patients/PhysicianAmbientAiPanel";
import cleanPlan from "./cleanPlan";
import useBriefJob from "./useBriefJob";
import useExamPlanJob from "./useExamPlanJob";
import useAmbientVisit from "./useAmbientVisit";
import { toPatientKey } from "./previsitApi";
import { examPlanProgress, previsitProgress } from "./useVisitPrepRun";
import { visibleVisitPrep } from "./visibleVisitPrep";

const STEPS = [
  { key: "brief", label: "Pre-Visit Brief", short: "Brief" },
  { key: "visit", label: "Visit Notes(Ambient)", short: "Visit" },
  { key: "exam", label: "Exam Plan", short: "Exam Plan" },
];

const PRIMARY_BTN = "min-h-8 shrink-0 rounded-md bg-emerald-800 px-2.5 text-xs font-medium text-white hover:bg-emerald-900 disabled:opacity-50";
// BE sends UTC times without a timezone ("2026-11-30T07:35:33"), which the browser would read as local time.
const asUtc = (value) => (/(Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}Z`);

const formatWhen = (value) =>
  value ? new Date(asUtc(value)).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";

const isLater = (a, b) => !!a && !!b && new Date(asUtc(a)) > new Date(asUtc(b));

const UNSAVED_PHASES = ["recording", "generating", "review", "saving"];

function VersionPicker({ versions, selectedRunId, onSelect }) {
  if (versions.length < 2) return null;
  return (
    <label className="inline-flex max-w-full items-center gap-1.5 text-gray-600">
      Version
      <select
        value={selectedRunId || ""}
        onChange={(e) => onSelect(e.target.value)}
        className="min-h-8 max-w-full rounded-md border border-gray-300 bg-white px-2 text-xs text-gray-700"
      >
        {versions.map((v) => (
          <option key={v.run_id} value={v.run_id}>
            {`v${v.version}${v.is_active ? " (active)" : ""} · ${formatWhen(v.created_at || v.updated_at)}`}
          </option>
        ))}
      </select>
    </label>
  );
}

const SECONDARY_BTN =
  "flex min-h-8 shrink-0 items-center gap-1 rounded-md border border-gray-300 bg-white px-2.5 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50";

function StepBar({ active, done, onSelect }) {
  return (
    <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-gray-100 px-2 py-1 text-xs [scrollbar-width:none]">
      {STEPS.map((step, i) => {
        const isDone = done[step.key];
        const isActive = active === step.key;
        return (
          <div key={step.key} className="flex shrink-0 items-center gap-1">
            {i > 0 && <span className="h-px w-3 bg-gray-300 sm:w-6" />}
            <button
              type="button"
              onClick={() => onSelect(step.key)}
              title={`Go to ${step.label}`}
              aria-current={isActive ? "step" : undefined}
              className={`flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border px-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                isActive
                  ? "border-emerald-200 bg-emerald-50 font-semibold text-emerald-800 hover:bg-emerald-100"
                  : "border-transparent text-gray-500 hover:border-gray-200 hover:bg-gray-100 hover:text-gray-800"
              }`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[0.7rem] ${
                  isDone ? "bg-emerald-600 text-white" : isActive ? "border border-emerald-600 text-emerald-700" : "border border-gray-300"
                }`}
              >
                {isDone ? <Check size={12} /> : i + 1}
              </span>
              <span className="sm:hidden">{step.short}</span>
              <span className="hidden sm:inline">{step.label}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}

function RunningBanner({ text }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md bg-emerald-50 px-2.5 py-1.5 text-sm text-emerald-800">
      <Loader2 size={16} className="animate-spin" />
      <span>Generating... {text}</span>
      <Link to="/app/jobs" className="ml-auto inline-flex min-h-8 items-center text-xs font-medium underline">
        View on Jobs page
      </Link>
    </div>
  );
}

export default function VisitPrepPanel({ patientName, initialStep }) {
  const [active, setActive] = useState(STEPS.some((step) => step.key === initialStep) ? initialStep : "brief");
  const patientKey = toPatientKey(patientName);
  const ambient = useAmbientVisit(patientKey);
  const visit = ambient.visit;
  const [isRecordingAgain, setIsRecordingAgain] = useState(false);
  const [recorderPhase, setRecorderPhase] = useState("idle");
  const briefJob = useBriefJob(patientName);
  const examJob = useExamPlanJob(patientName, visit);
  const { setAssistantHidden } = useOutletContext() || {};

  useEffect(() => {
    setAssistantHidden?.(true);
    return () => setAssistantHidden?.(false);
  }, [setAssistantHidden]);

  useEffect(() => {
    visibleVisitPrep.patientKey = patientKey;
    return () => {
      visibleVisitPrep.patientKey = null;
    };
  }, [patientKey]);

  const hasBrief = !!briefJob.brief;
  const done = { brief: hasBrief, visit: !!visit, exam: !!examJob.plan };

  const hasUnsavedVisit = active === "visit" && UNSAVED_PHASES.includes(recorderPhase);
  const showRecorder =
    active === "visit" && (isRecordingAgain || hasUnsavedVisit || (!ambient.isLoading && !ambient.error && !visit));

  const activePlan = examJob.versions.find((v) => v.is_active);
  const hasNewerVisit = isLater(visit?.saved_at, activePlan?.created_at);

  const [draft, setDraft] = useState(null);
  const [justSaved, setJustSaved] = useState(false);
  const [saveAsNew, setSaveAsNew] = useState(false);
  const isEditing = !!draft;
  const isDirty = isEditing && JSON.stringify(draft) !== JSON.stringify(examJob.plan);

  const confirmDiscard = () => !isDirty || window.confirm("Discard unsaved changes?");

  const startEdit = () => {
    setJustSaved(false);
    setSaveAsNew(false);
    setDraft(structuredClone(examJob.plan));
  };

  const cancelEdit = () => {
    if (confirmDiscard()) setDraft(null);
  };

  const saveEdit = async () => {
    const ok = await examJob.save(cleanPlan(draft), saveAsNew);
    if (ok) {
      setDraft(null);
      setJustSaved(true);
    }
  };

  const selectStep = (key) => {
    if (key === active || recorderPhase === "saving" || !confirmDiscard()) return;
    if (hasUnsavedVisit && !window.confirm("Leave this recording? The visit note is not saved yet.")) return;
    setDraft(null);
    setIsRecordingAgain(false);
    setRecorderPhase("idle");
    setActive(key);
  };

  const selectVersion = (runId) => {
    setJustSaved(false);
    examJob.selectVersion(runId);
  };

  const generateExamPlan = (sessionId) => {
    if (!confirmDiscard()) return;
    if (examJob.edited && !window.confirm("Generate a new AI exam plan? It replaces the plan shown here. Your saved edits stay on the old plan.")) {
      return;
    }
    setDraft(null);
    setJustSaved(false);
    examJob.generate(sessionId);
  };

  const handleVisitSaved = (sessionId) => {
    setIsRecordingAgain(false);
    setRecorderPhase("idle");
    setActive("exam");
    const isPlanBusy = examJob.isStarting || examJob.isRunning;
    if (hasBrief && !isPlanBusy) generateExamPlan(sessionId);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-gray-200 bg-white">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-gray-100 bg-[#F0FDF4] px-3 py-1.5">
        <h3 className="mr-auto text-xs font-bold text-gray-800">KAIROS Clinical Decision Support System</h3>
        {active === "brief" && (
          <>
            {briefJob.brief && briefJob.runId && (
              <button type="button" onClick={briefJob.downloadPdf} disabled={briefJob.isDownloading} className={SECONDARY_BTN}>
                <Download size={14} />
                {briefJob.isDownloading ? "Downloading..." : "Download PDF"}
              </button>
            )}
            <button
              type="button"
              onClick={briefJob.generate}
              disabled={briefJob.isStarting || briefJob.isRunning || !patientName}
              className={PRIMARY_BTN}
            >
              {briefJob.isStarting ? "Starting..." : briefJob.brief ? "Generate new" : "Generate Brief"}
            </button>
          </>
        )}
        {active === "visit" && visit && !showRecorder && (
          <>
            {visit.pdf_path && (
              <button type="button" onClick={() => window.open(visit.pdf_path, "_blank")} className={SECONDARY_BTN}>
                <FileText size={14} />
                View SOAP notes
              </button>
            )}
            <button type="button" onClick={() => setIsRecordingAgain(true)} className={PRIMARY_BTN}>
              Record again
            </button>
          </>
        )}
        {active === "exam" && isEditing && (
          <>
            <label className="flex min-h-8 items-center gap-1.5 text-xs text-gray-600">
              <input type="checkbox" checked={saveAsNew} onChange={(e) => setSaveAsNew(e.target.checked)} disabled={examJob.isSaving} />
              Save as new version
            </label>
            <button type="button" onClick={cancelEdit} disabled={examJob.isSaving} className={SECONDARY_BTN}>
              Cancel
            </button>
            <button type="button" onClick={saveEdit} disabled={examJob.isSaving || !isDirty} className={PRIMARY_BTN}>
              {examJob.isSaving ? "Saving..." : "Save"}
            </button>
          </>
        )}
        {active === "exam" && !isEditing && (
          <>
            {examJob.plan && examJob.runId && !examJob.isRunning && (
              <button type="button" onClick={examJob.downloadPdf} disabled={examJob.isDownloading} className={SECONDARY_BTN}>
                <Download size={14} />
                {examJob.isDownloading ? "Downloading..." : "Download PDF"}
              </button>
            )}
            {examJob.plan && examJob.runId && !examJob.isRunning && !examJob.isOldVersion && (
              <button type="button" onClick={startEdit} className={SECONDARY_BTN}>
                <Pencil size={14} />
                Edit
              </button>
            )}
            <button
              type="button"
              onClick={() => generateExamPlan()}
              disabled={examJob.isStarting || examJob.isRunning || !hasBrief || !patientName}
              className={PRIMARY_BTN}
            >
              {examJob.isStarting ? "Starting..." : examJob.plan ? "Generate new" : "Generate Exam Plan"}
            </button>
          </>
        )}
      </div>

      <StepBar active={active} done={done} onSelect={selectStep} />

      {showRecorder && (
        <PhysicianAmbientAiPanel
          embedded
          onSaved={handleVisitSaved}
          onCancel={visit || (ambient.error && isRecordingAgain) ? () => setIsRecordingAgain(false) : undefined}
          onPhaseChange={setRecorderPhase}
        />
      )}

      <div className={`min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5 ${showRecorder ? "hidden" : ""}`}>
        {active === "brief" && (
          <>
            {briefJob.isRunning && <RunningBanner text={previsitProgress(briefJob.run).text} />}
            {briefJob.error && <p className="text-sm text-red-600">{briefJob.error}</p>}
            {briefJob.isLoading && <p className="text-sm text-gray-400">Loading...</p>}
            {!briefJob.isLoading && !hasBrief && !briefJob.isRunning && (
              <p className="text-sm text-gray-500">No brief yet. Generate a summary of the patient's records before the visit.</p>
            )}
            {hasBrief && <BriefView brief={briefJob.brief} />}
          </>
        )}

        {active === "visit" && (
          <>
            {ambient.isLoading && <p className="text-sm text-gray-400">Loading...</p>}
            {ambient.error && (
              <div className="space-y-2">
                <p className="text-sm text-red-600">{ambient.error}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => ambient.refetch()} disabled={ambient.isFetching} className={SECONDARY_BTN}>
                    {ambient.isFetching ? "Loading..." : "Try again"}
                  </button>
                  {!visit && (
                    <button type="button" onClick={() => setIsRecordingAgain(true)} className={PRIMARY_BTN}>
                      Record visit
                    </button>
                  )}
                </div>
              </div>
            )}
            {visit && (
              <>
                <p className="flex items-center gap-2 text-sm text-emerald-800">
                  <Check size={16} />
                  Visit recorded {formatWhen(visit.generated_at || visit.saved_at || visit.started_at)}
                </p>
                <VisitTranscript visit={visit} />
              </>
            )}
          </>
        )}

        {active === "exam" && (
          <>
            {!hasBrief && (
              <p className="text-sm text-gray-600">
                Generate the Pre-Visit Brief first.{" "}
                <button
                  type="button"
                  onClick={() => setActive("brief")}
                  className="inline-flex min-h-8 items-center font-medium text-emerald-700 underline"
                >
                  Go to Pre-Visit Brief
                </button>
              </p>
            )}
            {hasBrief && !ambient.isLoading && !visit && !examJob.plan && !examJob.isRunning && (
              <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-sm text-amber-800">
                No Ambient AI visit found for this patient. Record the visit first.{" "}
                <button type="button" onClick={() => selectStep("visit")} className="inline-flex min-h-8 items-center font-medium underline">
                  Go to Visit Notes
                </button>
              </p>
            )}
            {hasBrief && hasNewerVisit && !isEditing && !examJob.isStarting && !examJob.isRunning && (
              <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-sm text-amber-800">
                New visit recorded after this plan.{" "}
                <button type="button" onClick={() => generateExamPlan()} className="inline-flex min-h-8 items-center font-medium underline">
                  Generate new
                </button>
              </p>
            )}
            {examJob.isRunning && <RunningBanner text={examPlanProgress(examJob.run).text} />}
            {examJob.error && <p className="text-sm text-red-600">{examJob.error}</p>}
            {examJob.isLoading && <p className="text-sm text-gray-400">Loading...</p>}
            {hasBrief && !examJob.isLoading && !examJob.plan && !examJob.isRunning && <p className="text-sm text-gray-500">No exam plan yet.</p>}
            {!isEditing && examJob.plan && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <VersionPicker versions={examJob.versions} selectedRunId={examJob.selectedRunId} onSelect={selectVersion} />
                {examJob.isOldVersion && <span className="text-amber-700">Old version · select the active one to edit</span>}
                {examJob.edited && (
                  <span className="text-gray-500">Edited by physician{examJob.editedAt && ` · ${formatWhen(examJob.editedAt)}`}</span>
                )}
                {justSaved && <span className="text-emerald-700">Saved</span>}
              </div>
            )}
            {examJob.saveError && <p className="text-sm text-red-600">{examJob.saveError}</p>}
            {isEditing && <ExamPlanEditor draft={draft} setDraft={setDraft} />}
            {!isEditing && examJob.plan && <ExamPlanView plan={examJob.plan} />}
          </>
        )}
      </div>
    </div>
  );
}
