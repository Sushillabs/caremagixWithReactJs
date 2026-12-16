import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { FormProvider, useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { AlertTriangle, ArrowLeft, Download, FileInput, Trash2, Upload, X } from "lucide-react";
import OasisField from "../engine/fields";
import SectionNavigator from "../engine/SectionNavigator";
import { filterVisibleFields } from "../engine/skipLogic";
import { useOasisSaveLoad } from "../engine/saveLoad";
import usePrefillJob from "../engine/usePrefillJob";
import {
  applyDefaults,
  applyPrefill,
  blankValues,
  buildExportData,
  exportFileName,
  collectPayload,
  normalizeLoadedValues,
} from "../engine/payload";
import { applySkipMarks } from "../engine/skipLogic";
import { requestOasisXml, fetchOasisXmlBlob, downloadOasisPdf } from "../api/oasisApi";
import { indexErrors, classifyApiError, errorFieldKeys } from "../engine/validation";
import { ValidationProvider } from "../engine/ValidationContext";
import ValidationErrorPanel from "../engine/ValidationErrorPanel";
import { OasisModeProvider, useOasisMode } from "../engine/ModeContext";
import fuSchema from "../schemas/fu.schema";
import rocSchema from "../schemas/roc.schema";
import dahSchema from "../schemas/dah.schema";
import trnSchema from "../schemas/trn.schema";
import dcSchema from "../schemas/dc.schema";
import socSchema from "../schemas/soc.schema";
import AgencyAssessment from "../agency/AgencyAssessment";
import { AGENCY_KEY, agencyValues, agencyWithTitles } from "../agency/agencySections";

// Phase 1 Step 2: the real Form Shell, proven end-to-end on FU. formType -> schema
// map is intentionally tiny right now (Phase 3/4 add SOC/ROC/DC/DAH/TRN here, nothing
// else in this file changes). Patient identity comes from the URL, same contract
// legacy used (?patient_id=&patient_name=&mode=fill|review) — Phase 2's wizard/landing
// grid is what will actually construct that URL; this page doesn't care who does.
const FORM_SCHEMAS = { FU: fuSchema, ROC: rocSchema, DAH: dahSchema, TRN: trnSchema, DC: dcSchema, SOC: socSchema };

function UnsavedDot() {
  return (
    <span title="Unsaved changes" className="inline-block h-2 w-2 rounded-full bg-amber-300">
      <span className="sr-only">Unsaved changes</span>
    </span>
  );
}

function ConfirmPopup({ icon, title, message, note, cancelLabel = "Cancel", confirmLabel, danger = false, onCancel, onConfirm }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="oasis-confirm-title"
        onClick={(e) => e.stopPropagation()}
        className="w-[calc(100%-32px)] max-w-[380px] rounded-2xl bg-white shadow-lg"
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <h2 id="oasis-confirm-title" className="flex items-center gap-2 text-sm font-semibold text-gray-800">
            {icon}
            {title}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-gray-100 md:h-7 md:w-7"
          >
            <X size={16} className="text-gray-500" />
          </button>
        </div>
        <div className="space-y-3 p-4">
          <p className="text-sm text-gray-700">{message}</p>
          {note && (
            <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              {note}
            </p>
          )}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-11 flex-1 rounded-md border border-gray-200 px-2 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 md:min-h-0"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={
                "min-h-11 flex-1 rounded-md px-2 py-2 text-sm font-medium text-white md:min-h-0 " +
                (danger ? "bg-red-600 hover:bg-red-700" : "bg-emerald-600 hover:bg-emerald-700")
              }
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function OasisFormShell({ schema }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isReview } = useOasisMode();

  const patientId = searchParams.get("patient_id") || "";
  const patientName = searchParams.get("patient_name") || "";

  const methods = useForm({ defaultValues: {} });
  const firstSectionWithFields = schema.sections.find((s) => s.items.length > 0) ?? schema.sections[0];
  const [activeSectionId, setActiveSectionId] = useState(firstSectionWithFields?.id);
  const [loading, setLoading] = useState(true);

  const fileInputRef = useRef(null);
  const scrollRef = useRef(null);
  const [validation, setValidation] = useState({ errors: [], headline: "", topLevel: null });
  const [patientDetails, setPatientDetails] = useState(null);
  const [exportingXml, setExportingXml] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const hasAgency = schema.sections.some((section) => section.agency);
  const withAgency = (values, savedAgency) =>
    hasAgency ? { ...values, [AGENCY_KEY]: agencyValues(savedAgency) } : values;

  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const snapshotOf = (values) =>
    JSON.stringify([collectPayload(schema, values), hasAgency ? values?.[AGENCY_KEY] ?? null : null]);
  const resetAndMarkSaved = (values) => {
    methods.reset(values);
    setSavedSnapshot(snapshotOf(values));
  };
  const markSaved = (values) => setSavedSnapshot(snapshotOf(values));

  const prefill = usePrefillJob({ formKey: schema.formKey, patientId });
  const busy = prefill.running;
  const autoPrefillStarted = useRef(false);

  const runPrefill = async () => {
    const result = await prefill.run();
    if (!result) return;
    if (result.status !== "COMPLETED") {
      toast.error(result.message || "Prefill failed.");
      return;
    }
    const chartAgency = hasAgency ? result.mapped_data?.[AGENCY_KEY] : null;
    if (!result.mapped_data || (!result.extracted_keys?.length && !chartAgency)) {
      toast(result.message || "The chart had no values for this form.");
      return;
    }
    const filled = applyPrefill(schema, methods.getValues(), result.mapped_data, result.extracted_keys);
    if (chartAgency) {
      const newAgency = agencyValues(chartAgency);
      newAgency.signature = methods.getValues(`${AGENCY_KEY}.signature`) ?? newAgency.signature;
      filled[AGENCY_KEY] = newAgency;
    }
    methods.reset(filled);
    dismissValidation();
    toast.success("Filled from chart. Check and save.");
  };

  const [showFillConfirm, setShowFillConfirm] = useState(false);

  const confirmFillFromChart = () => {
    setShowFillConfirm(false);
    runPrefill();
  };

  const { status, saveToServer, loadFromServer, clearOnServer } = useOasisSaveLoad({
    formKey: schema.formKey,
    patientId,
    patientName,
    schema,
  });

  // Fill still fetches for patient_details (XML export needs it) but never applies saved answers.
  useEffect(() => {
    if (!patientId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    loadFromServer()
      .then(({ values, patientDetails: details, agency }) => {
        if (cancelled) return;
        const loaded = isReview && values ? normalizeLoadedValues(schema, values) : {};
        resetAndMarkSaved(withAgency(applyDefaults(schema, { ...blankValues(schema), ...loaded }), isReview ? agency : null));
        setPatientDetails(details);
      })
      .catch(() => {
        if (cancelled) return;
        resetAndMarkSaved(withAgency(applyDefaults(schema, blankValues(schema)), null));
        toast.error("Could not load saved OASIS data — starting blank.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId, schema.formKey, isReview]);

  useEffect(() => {
    if (loading || isReview || !patientId || autoPrefillStarted.current) return;
    autoPrefillStarted.current = true;
    runPrefill();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, isReview, patientId]);

  useEffect(() => {
    const subscription = methods.watch((_, { name }) => {
      if (!name) return;
      setValidation((current) => {
        const errors = current.errors.filter((error) => !errorFieldKeys(error).includes(name));
        return errors.length === current.errors.length ? current : { ...current, errors };
      });
    });
    return () => subscription.unsubscribe();
  }, [methods]);

  const answers = methods.watch();
  const activeSection = schema.sections.find((s) => s.id === activeSectionId) ?? schema.sections[0];
  const validationIndex = useMemo(() => indexErrors(schema, validation.errors), [schema, validation.errors]);

  const isDirty = savedSnapshot !== null && snapshotOf(answers) !== savedSnapshot;

  const handleSave = methods.handleSubmit(async (values) => {
    try {
      await saveToServer(values);
      markSaved(values);
      toast.success("OASIS form saved.");
    } catch (err) {
      toast.error(err.message || "Save failed — please retry.");
    }
  });

  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  const handleBack = () => {
    if (isDirty) setShowLeaveConfirm(true);
    else navigate(-1);
  };

  const handleSendForReview = async (email) => {
    if (!patientName) throw new Error("Patient name is required before sending.");
    if (!patientId) throw new Error("Patient id is required before sending.");
    const values = methods.getValues();
    await saveToServer(values, { patientDetails, reviewerEmail: email });
    markSaved(values);
  };

  const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(buildExportData(schema, methods.getValues()), null, 2)], {
      type: "application/json",
    });
    downloadBlob(blob, exportFileName(schema, patientName));
  };

  const handleExportXml = async () => {
    if (!patientName) return toast.error("Patient name is required to export XML.");
    if (!patientId) return toast.error("Patient id is required to export XML.");

    setExportingXml(true);
    dismissValidation();
    try {
      const res = await requestOasisXml({
        patient_name: patientName,
        patient_id: patientId,
        form_name: schema.formKey,
        mapped_data: applySkipMarks(schema, collectPayload(schema, methods.getValues())),
        patient_details: patientDetails ?? {},
      });
      if (!res?.xml_url) throw new Error("No xml_url in response");

      const blob = await fetchOasisXmlBlob(res.xml_url);
      downloadBlob(blob, `${res.form_name || schema.formKey}_${res.patient_name || patientName}.xml`);
      toast.success("CMS XML exported successfully.");
    } catch (err) {
      const classified = classifyApiError(err);
      if (classified.kind === "unknown") toast.error(`XML export failed: ${classified.message}`);
      else {
        setValidation(classified);
        scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      }
    } finally {
      setExportingXml(false);
    }
  };

  const pdfErrorText = async (err) => {
    const data = err?.response?.data;
    if (data instanceof Blob) {
      try {
        const body = JSON.parse(await data.text());
        return body.message || body.error || body.detail || `Request failed (${err.response.status})`;
      } catch {
        return `Request failed (${err.response.status})`;
      }
    }
    return err?.message || "Unknown error";
  };

  const handleDownloadPdf = async () => {
    if (!patientId) return toast.error("Patient id is required to download PDF.");

    setDownloadingPdf(true);
    try {
      const values = methods.getValues();
      const cmsData = applySkipMarks(schema, collectPayload(schema, values));
      const blob = await downloadOasisPdf({
        patient_id: patientId,
        patient_name: patientName,
        form_name: schema.formKey,
        mapped_data: hasAgency ? { ...cmsData, [AGENCY_KEY]: agencyWithTitles(values[AGENCY_KEY]) } : cmsData,
      });
      if (!blob?.type?.includes("pdf")) throw new Error("Server did not return a PDF.");
      const name = (patientName || patientId).trim().replace(/\s+/g, "_");
      downloadBlob(blob, `${schema.formKey}_${name}.pdf`);
      toast.success("PDF downloaded.");
    } catch (err) {
      toast.error(`PDF download failed: ${await pdfErrorText(err)}`);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleImportFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const parsed = normalizeLoadedValues(schema, JSON.parse(await file.text()));
      const imported = hasAgency ? { ...parsed, [AGENCY_KEY]: methods.getValues(AGENCY_KEY) } : parsed;
      methods.reset(imported);
      await saveToServer(imported);
      markSaved(imported);
      toast.success("Data imported successfully.");
    } catch (err) {
      toast.error(
        err instanceof SyntaxError
          ? "Error reading JSON file. Please check the file format."
          : err.message || "Import failed."
      );
    }
  };

  const dismissValidation = () => setValidation({ errors: [], headline: "", topLevel: null });

  const jumpToField = (fieldId, sectionId) => {
    if (sectionId) setActiveSectionId(sectionId);
    setTimeout(() => {
      const named = document.getElementsByName(fieldId)[0];
      const shell = document.querySelector(`[data-oasis-leaves~="${CSS.escape(fieldId)}"]`);
      const el = named ?? shell;
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      (named ?? shell.querySelector("input, button, select, textarea"))?.focus({ preventScroll: true });
    }, 150);
  };

  const handleClearAll = async () => {
    const message = hasAgency
      ? "Clear all CMS data for this form? Non-CMS data is not affected. This cannot be undone."
      : "Are you sure you want to clear all data? This cannot be undone.";
    if (!window.confirm(message)) return;
    const cleared = hasAgency
      ? { ...blankValues(schema), [AGENCY_KEY]: methods.getValues(AGENCY_KEY) }
      : blankValues(schema);
    methods.reset(cleared);
    dismissValidation();
    try {
      await clearOnServer(hasAgency ? cleared[AGENCY_KEY] : null);
      markSaved(cleared);
      toast.success(hasAgency ? "CMS data cleared." : "Cleared.");
    } catch (err) {
      toast.error(err.message || "Clear failed on the server.");
    }
  };

  if (!patientId) {
    return (
      <div className="p-6 text-sm text-red-600">
        Missing patient_id in the URL — open this form from the OASIS patient list, not directly.
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col rounded-lg border border-gray-200 bg-white">
      {showFillConfirm && (
        <ConfirmPopup
          icon={<FileInput size={16} className="text-emerald-600" />}
          title="Fill from chart"
          message="Fields found in the chart will replace the answers on screen. Other answers stay as they are."
          note={isDirty ? "You have unsaved changes. Any of them in those fields will be replaced too." : null}
          confirmLabel="Fill from chart"
          onCancel={() => setShowFillConfirm(false)}
          onConfirm={confirmFillFromChart}
        />
      )}
      {showLeaveConfirm && (
        <ConfirmPopup
          icon={<AlertTriangle size={16} className="text-amber-500" />}
          title="Unsaved changes"
          message="You have unsaved changes on this form. Leave without saving?"
          cancelLabel="Stay"
          confirmLabel="Leave without saving"
          danger
          onCancel={() => setShowLeaveConfirm(false)}
          onConfirm={() => navigate(-1)}
        />
      )}
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-gray-100 px-4 py-2">
        <button
          type="button"
          onClick={handleBack}
          className="flex shrink-0 items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
        >
          <ArrowLeft size={16} /> Back
        </button>
        <div className="min-w-[10rem] flex-1">
          <p className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-semibold text-gray-800">{schema.title ?? schema.formKey}</span>
            {isReview && (
              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                Review
              </span>
            )}
          </p>
          <p className="truncate text-[11px] text-gray-400">
            {patientName ? `${patientName} · ` : ""}
            {schema.formKey}
          </p>
          {status !== "idle" && (
            <p className="text-[11px] leading-tight">
              {status === "saving" && <span className="text-gray-400">Saving…</span>}
              {status === "saved" && <span className="text-emerald-600">Saved</span>}
              {status === "error" && <span className="text-red-600">Save failed</span>}
            </p>
          )}
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
          {isReview && (
            <button
              type="button"
              onClick={() => setShowFillConfirm(true)}
              disabled={busy}
              className="flex items-center gap-1.5 rounded-md border border-emerald-200 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"
            >
              <FileInput size={13} />
              {busy ? "Filling…" : "Fill from chart"}
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={busy || downloadingPdf}
            className="flex items-center gap-1.5 rounded-md border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
          >
            <Download size={13} />
            {downloadingPdf ? "Preparing…" : "Download PDF"}
          </button>
          <button
            type="button"
            onClick={handleExportXml}
            disabled={busy || exportingXml}
            className="flex items-center gap-1.5 rounded-md border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
          >
            <Download size={13} />
            {exportingXml ? "Exporting…" : "Export XML"}
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-md border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
          >
            <Download size={13} />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-md border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
          >
            <Upload size={13} />
            Import JSON
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
          >
            <Trash2 size={13} />
            {hasAgency ? "Clear CMS" : "Clear All"}
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={busy || status === "saving"}
            className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-40"
          >
            {hasAgency ? "Save All" : "Save"}
            {isDirty && <UnsavedDot />}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-6 text-sm text-gray-500">Loading…</div>
      ) : (
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto bg-gray-50">
          <div className="sticky top-0 z-10 border-b border-gray-100 bg-white px-4 py-2">
            <SectionNavigator
              sections={schema.sections}
              activeSectionId={activeSection.id}
              onSelect={setActiveSectionId}
              answers={answers}
              sectionsWithErrors={validationIndex.sectionIds}
            />
          </div>
          <div className="p-4">
          <ValidationErrorPanel
            schema={schema}
            errors={validation.errors}
            headline={validation.headline}
            topLevel={validation.topLevel}
            onDismiss={dismissValidation}
            onJump={jumpToField}
          />
          {busy && (
            <div role="status" className="mb-3 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
              <span className="min-w-0">
                Filling from chart… {prefill.percentage}%{prefill.message ? ` – ${prefill.message}` : ""}
              </span>
            </div>
          )}
          <FormProvider {...methods}>
            <ValidationProvider value={validationIndex}>
              <form onSubmit={(e) => e.preventDefault()}>
                <fieldset disabled={busy} className={"min-w-0 " + (busy ? "pointer-events-none opacity-60" : "")}>
                {schema.sections.map((section) => (
                  <div key={section.id} hidden={section.id !== activeSection.id} className="flex flex-col gap-3">
                    {section.agency ? (
                      <AgencyAssessment />
                    ) : (
                      filterVisibleFields(section.items, answers).map((field) => (
                        <OasisField
                          key={`${field.itemCode ?? ""}:${field.fieldId ?? field.label ?? ""}`}
                          field={field}
                          onSend={handleSendForReview}
                        />
                      ))
                    )}
                  </div>
                ))}
                </fieldset>
              </form>
            </ValidationProvider>
          </FormProvider>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OasisFormPage() {
  const { formType } = useParams();
  const resolvedType = (formType || "FU").toUpperCase();
  const schema = FORM_SCHEMAS[resolvedType];

  if (!schema) {
    return (
      <div className="p-6 text-sm text-red-600">
        Unknown or not-yet-built OASIS form type "{resolvedType}".
      </div>
    );
  }

  return (
    <OasisModeProvider>
      <OasisFormShell schema={schema} />
    </OasisModeProvider>
  );
}
