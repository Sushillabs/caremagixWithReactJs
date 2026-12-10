import { useState } from "react";
import { X, Download, Plus, Trash2, Loader2, Save, RefreshCw, ExternalLink } from "lucide-react";
import useCms485Form from "./useCms485Form";
import Cms485SignaturePad from "./Cms485SignaturePad";

const TABS = [
  { key: "patient", label: "Patient", sections: ["header"] },
  { key: "diagnosis", label: "Diagnosis", sections: ["diagnoses", "allergies"] },
  { key: "clinical", label: "Clinical", sections: ["clinical"] },
  { key: "medications", label: "Medications", sections: ["medications"] },
  {
    key: "orders",
    label: "Orders & Goals",
    sections: ["orders_treatments", "outcomes", "goals_outcomes_comments", "rehab", "discharge", "face_to_face_attestation"],
  },
  { key: "certification", label: "Certification", sections: ["certification"] },
];

const META_KEYS = ["form_id", "title", "agency", "pages"];
const TAB_SECTIONS = TABS.flatMap((t) => t.sections);

const inputClass =
  "w-full min-w-0 rounded-md border border-gray-200 px-2 py-1 text-sm text-gray-800 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600";

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isLeaf = (f) => ["string", "date", "text", "boolean", "signature"].includes(f?.type);
const isWide = (f) => f?.type === "text" || f?.type === "signature";
const fieldsOf = (item) => Object.entries(isObj(item?.fields) ? item.fields : {}).filter(([, f]) => isObj(f));

function setIn(obj, path, value) {
  if (path.length === 0) return value;
  const [head, ...rest] = path;
  const copy = Array.isArray(obj) ? [...obj] : { ...obj };
  copy[head] = setIn(obj?.[head], rest, value);
  return copy;
}

const MDY_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;
const pad2 = (n) => String(n).padStart(2, "0");
const validDay = (m, d) => m >= 1 && m <= 12 && d >= 1 && d <= 31;

function toPickerDate(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const mdy = MDY_DATE.exec(raw);
  if (mdy && validDay(+mdy[1], +mdy[2])) return `${mdy[3]}-${pad2(mdy[1])}-${pad2(mdy[2])}`;
  const iso = ISO_DATE.exec(raw);
  if (iso && validDay(+iso[2], +iso[3])) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return null;
}

// Saves back in the format BE sent; empty dates default to MM/DD/YYYY.
function fromPickerDate(picked, original) {
  if (!picked) return "";
  if (ISO_DATE.test(String(original ?? "").trim())) return picked;
  const [y, m, d] = picked.split("-");
  return `${m}/${d}/${y}`;
}

const getIn = (obj, path) => path.reduce((acc, key) => acc?.[key], obj);

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function fillSignedDate(prev, next, path, value) {
  if (!value || path[path.length - 1] !== "value") return next;
  const itemPath = path.slice(0, -1);
  const item = getIn(prev, itemPath);
  if (item?.type !== "signature" || !item.date_key) return next;
  const datePath = [...itemPath.slice(0, -1), item.date_key];
  const dateItem = getIn(next, datePath);
  if (!isObj(dateItem) || String(dateItem.value ?? "").trim()) return next;
  return setIn(next, [...datePath, "value"], fromPickerDate(todayIso(), dateItem.value));
}

function TextInput({ type, label, value, onChange }) {
  if (type === "text") {
    return <textarea rows={2} aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={inputClass} />;
  }
  const pickerDate = type === "date" ? toPickerDate(value) : null;
  if (pickerDate !== null) {
    return (
      <input
        type="date"
        aria-label={label}
        value={pickerDate}
        onChange={(e) => onChange(fromPickerDate(e.target.value, value))}
        className={inputClass}
      />
    );
  }
  return (
    <input
      type="text"
      aria-label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      className={inputClass}
    />
  );
}

function LeafField({ field, value, onChange }) {
  if (field.type === "signature") {
    return (
      <div className="min-w-0">
        <p className="mb-0.5 text-xs text-gray-500">{field.header}</p>
        <Cms485SignaturePad label={field.header} value={value} onChange={onChange} />
      </div>
    );
  }
  if (field.type === "boolean") {
    return (
      <label className="flex items-start gap-2 pt-1 text-sm text-gray-700">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-emerald-700"
        />
        <span className="min-w-0 break-words">{field.header}</span>
      </label>
    );
  }
  return (
    <div className="min-w-0">
      <p className="mb-0.5 text-xs text-gray-500">{field.header}</p>
      <TextInput type={field.type} label={field.header} value={value} onChange={onChange} />
    </div>
  );
}

function ArrayRows({ item, onChange }) {
  const cols = fieldsOf(item);
  const rows = Array.isArray(item.value) ? item.value : [];
  const emptyRow = Object.fromEntries(cols.map(([key, col]) => [key, col.type === "boolean" ? false : ""]));

  return (
    <div className="space-y-2">
      {rows.map((row, i) => {
        const cells = isObj(row) ? row : {};
        return (
          <div key={i} className="flex items-start gap-1 rounded-md border border-gray-100 bg-gray-50 p-2">
            <div
              className={`grid min-w-0 flex-1 gap-x-2 gap-y-1.5 ${
                cols.length > 1 ? "grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4" : "grid-cols-1"
              }`}
            >
              {cols.map(([key, col]) => (
                <div key={key} className={`min-w-0 ${isWide(col) ? "col-span-full" : ""}`}>
                  <LeafField field={col} value={cells[key]} onChange={(v) => onChange(["value", i, key], v)} />
                </div>
              ))}
            </div>
            <button
              type="button"
              aria-label="Remove row"
              onClick={() => onChange(["value"], rows.filter((_, idx) => idx !== i))}
              className="mt-4 shrink-0 rounded p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 size={16} />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => onChange(["value"], [...rows, emptyRow])}
        className="flex items-center gap-1 rounded-md border border-dashed border-gray-300 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-50"
      >
        <Plus size={14} />
        Add row
      </button>
    </div>
  );
}

const isSmall = (item) => {
  if (["string", "date", "boolean"].includes(item.type)) return true;
  if (item.type !== "object") return false;
  const fields = fieldsOf(item);
  return fields.length <= 2 && fields.every(([, f]) => isLeaf(f) && !isWide(f));
};

function groupItems(entries) {
  const groups = [];
  entries.forEach((entry) => {
    const small = isSmall(entry.item);
    const last = groups[groups.length - 1];
    if (small && last?.small) last.entries.push(entry);
    else groups.push({ small, entries: [entry] });
  });
  return groups;
}

function FormItem({ item, onChange, nested = false }) {
  const box = nested ? "min-w-0" : "min-w-0 rounded-lg border border-gray-200 px-3 py-2";
  const title = nested ? "mb-1 text-xs font-semibold text-gray-700" : "mb-1.5 text-sm font-medium text-gray-800";

  if (item.type === "static") {
    return (
      <div className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-600">
        <p className="font-medium text-gray-700">{item.header}</p>
        {item.text && <p className="mt-0.5">{item.text}</p>}
      </div>
    );
  }

  if (item.type === "signature") {
    return (
      <div className={box}>
        <p className={title}>{item.header}</p>
        <Cms485SignaturePad label={item.header} value={item.value} onChange={(v) => onChange(["value"], v)} />
      </div>
    );
  }

  if (item.type === "boolean") {
    return (
      <div className={box}>
        <LeafField field={item} value={item.value} onChange={(v) => onChange(["value"], v)} />
      </div>
    );
  }

  if (["string", "date", "text"].includes(item.type)) {
    return (
      <div className={box}>
        <p className={title}>{item.header}</p>
        <TextInput type={item.type} label={item.header} value={item.value} onChange={(v) => onChange(["value"], v)} />
      </div>
    );
  }

  if (item.type === "array") {
    return (
      <div className={box}>
        <p className={title}>{item.header}</p>
        <ArrayRows item={item} onChange={onChange} />
      </div>
    );
  }

  if (item.type === "object") {
    const compact = isSmall(item);
    return (
      <div className={box}>
        <p className={title}>{item.header}</p>
        <div
          className={`grid gap-x-3 gap-y-2 ${
            compact ? "grid-cols-1 min-[360px]:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
          }`}
        >
          {fieldsOf(item).map(([key, f]) =>
            isLeaf(f) ? (
              <div key={key} className={`min-w-0 ${isWide(f) ? "col-span-full" : ""}`}>
                <LeafField field={f} value={f.value} onChange={(v) => onChange(["fields", key, "value"], v)} />
              </div>
            ) : (
              <div key={key} className="col-span-full rounded-md border border-gray-100 p-2">
                <FormItem nested item={f} onChange={(p, v) => onChange(["fields", key, ...p], v)} />
              </div>
            )
          )}
        </div>
      </div>
    );
  }

  return null;
}

function sectionEntries(form, sectionKeys) {
  const entries = [];
  sectionKeys.forEach((sectionKey) => {
    const node = form?.[sectionKey];
    if (!isObj(node)) return;
    if (node.type) {
      entries.push({ key: sectionKey, item: node, path: [sectionKey] });
      return;
    }
    Object.entries(node).forEach(([key, item]) => {
      if (isObj(item) && item.type) entries.push({ key: `${sectionKey}.${key}`, item, path: [sectionKey, key] });
    });
  });
  return entries;
}

export default function Cms485FormModal({ patient, onClose }) {
  const [tab, setTab] = useState(TABS[0].key);
  const {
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
  } = useCms485Form({
    patient_name: patient?.patient_name,
    patient_type: patient?.patient_type,
    dates: patient?.dates,
  });

  const ready = phase === "ready";
  const busy = saving || pdfLoading;

  const close = () => {
    if (dirty && !window.confirm("You have unsaved changes. Close anyway?")) return;
    onClose();
  };

  const confirmFillAgain = () => {
    if (!window.confirm("This replaces your reviewed values with a new fill from the chart. Continue?")) return;
    fillAgain();
  };

  const update = (path, value) => updateForm((prev) => fillSignedDate(prev, setIn(prev, path, value), path, value));

  const otherSections = Object.keys(form || {}).filter(
    (key) => !META_KEYS.includes(key) && !TAB_SECTIONS.includes(key) && isObj(form[key])
  );
  const tabs = otherSections.length ? [...TABS, { key: "other", label: "Other", sections: otherSections }] : TABS;
  const currentTab = tabs.find((t) => t.key === tab) || tabs[0];
  const entries = sectionEntries(form, currentTab.sections);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 sm:items-center sm:p-4">
      <div className="flex h-dvh w-full flex-col bg-white shadow-lg sm:h-[92dvh] sm:max-w-5xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-2 border-b border-gray-100 p-3 sm:p-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-emerald-700">{form?.title || "Plan of Care (CMS-485)"}</h2>
            <p className="truncate text-xs text-gray-500">
              {patient?.patient_name}
              {form?.agency ? ` · ${form.agency}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="-my-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-gray-100"
          >
            <X className="size-5 text-gray-500" />
          </button>
        </div>

        {ready && (
          <div className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-gray-100 px-3 sm:px-4">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm ${
                  currentTab.key === t.key ? "border-emerald-700 font-medium text-emerald-700" : "border-transparent text-gray-500 hover:text-gray-700"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        <div key={currentTab.key} className="flex-1 overflow-y-auto p-3 sm:p-4">
          {phase === "loading" && (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500">
              <Loader2 size={16} className="animate-spin" />
              Loading form...
            </div>
          )}

          {phase === "filling" && (
            <div className="mx-auto flex max-w-sm flex-col items-center gap-3 py-10 text-center">
              <Loader2 size={24} className="animate-spin text-emerald-700" />
              <p className="text-sm text-gray-700">{progressMessage}</p>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${progress}%` }} />
              </div>
              <p className="text-xs text-gray-500">{progress}%</p>
            </div>
          )}

          {phase === "error" && (
            <div className="mx-auto flex max-w-sm flex-col items-center gap-3 py-10 text-center">
              <p className="text-sm text-red-600">{error}</p>
              <button
                type="button"
                onClick={retry}
                className="rounded-md border border-gray-200 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                Try again
              </button>
            </div>
          )}

          {ready && (
            <fieldset disabled={saving} className="min-w-0 space-y-2">
              {groupItems(entries).map((group) => (
                <div key={group.entries[0].key} className={group.small ? "grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" : "space-y-2"}>
                  {group.entries.map((entry) => (
                    <FormItem key={entry.key} item={entry.item} onChange={(path, value) => update([...entry.path, ...path], value)} />
                  ))}
                </div>
              ))}
            </fieldset>
          )}
        </div>

        {ready && (
          <div className="border-t border-gray-100 p-3 pb-safe sm:p-4">
            {pdfLink && (
              <a
                href={pdfLink}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-2 flex items-center justify-end gap-1 text-xs font-medium text-emerald-700 hover:underline"
              >
                <ExternalLink size={12} />
                Open PDF
              </a>
            )}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={confirmFillAgain}
                disabled={busy}
                aria-label="Fill again from chart"
                className="flex items-center gap-1.5 rounded-md px-2 py-2 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50"
              >
                <RefreshCw size={14} />
                <span className="hidden sm:inline">Fill again from chart</span>
                <span className="sm:hidden">Refill</span>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={save}
                  disabled={busy}
                  className="flex items-center gap-1.5 rounded-md border border-emerald-700 px-3 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  {saving ? "Saving..." : "Save"}
                </button>
                <button
                  type="button"
                  onClick={downloadPdf}
                  disabled={busy}
                  className="flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {pdfLoading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                  {pdfLoading ? (
                    "Preparing..."
                  ) : (
                    <>
                      <span className="hidden sm:inline">Download PDF</span>
                      <span className="sm:hidden">PDF</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
