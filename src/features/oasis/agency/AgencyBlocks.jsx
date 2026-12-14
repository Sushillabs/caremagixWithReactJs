import { useEffect, useState } from "react";
import { Controller, useFieldArray, useFormContext } from "react-hook-form";
import { Plus, X } from "lucide-react";
import { searchMedications } from "../api/medicationSearch";

const inputCls =
  "w-full min-w-0 rounded-md border border-gray-300 px-2 py-1.5 text-xs text-gray-700 focus:border-emerald-500 focus:outline-none";

export function BlockTitle({ children }) {
  return <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">{children}</p>;
}

export function ChecksBlock({ base, items, wide = false }) {
  const { register } = useFormContext();
  return (
    <div className={"grid grid-cols-1 gap-x-4 gap-y-2 " + (wide ? "" : "sm:grid-cols-2 lg:grid-cols-3")}>
      {items.map((item) => (
        <div key={item.key} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <label className="flex min-h-8 items-center gap-2 text-[13px] text-gray-700">
            <input type="checkbox" {...register(`${base}.${item.key}`)} className="h-4 w-4 shrink-0 accent-emerald-600" />
            {item.label}
          </label>
          {item.details?.map((detail) =>
            detail.options ? (
              <select
                key={detail.key}
                {...register(`${base}.${detail.key}`)}
                aria-label={`${item.label} — ${detail.placeholder}`}
                className={`${inputCls} w-20 flex-none`}
              >
                <option value="">{detail.placeholder}</option>
                {detail.options.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ) : (
              <input
                key={detail.key}
                {...register(`${base}.${detail.key}`)}
                placeholder={detail.placeholder}
                aria-label={`${item.label} — ${detail.placeholder}`}
                inputMode={detail.numeric ? "decimal" : undefined}
                maxLength={60}
                className={`${inputCls} flex-1 basis-24`}
              />
            )
          )}
        </div>
      ))}
    </div>
  );
}

export function InputsBlock({ base, block }) {
  const { register } = useFormContext();
  return (
    <div
      className={
        "grid gap-x-3 gap-y-2 " +
        (block.wide ? "grid-cols-1" : block.pairs ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3")
      }
    >
      {block.items.map((item) => (
        <label key={item.key} className="flex min-w-0 flex-col gap-1">
          <span className="text-[11px] font-medium text-gray-600">{item.label}</span>
          <input
            {...register(`${base}.${item.key}`)}
            type={item.date ? "date" : "text"}
            placeholder={item.placeholder}
            inputMode={item.numeric ? "decimal" : undefined}
            maxLength={60}
            className={inputCls}
          />
        </label>
      ))}
    </div>
  );
}

function MedNameField({ base, index }) {
  const { register, setValue } = useFormContext();
  const nameField = register(`${base}.name`);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState("idle");
  const [active, setActive] = useState(-1);

  useEffect(() => {
    if (query.trim().length < 3) {
      setResults([]);
      setStatus("idle");
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setStatus("loading");
      try {
        const found = await searchMedications(query, controller.signal);
        setResults(found);
        setActive(-1);
        setStatus("done");
      } catch (err) {
        if (err.name !== "AbortError") setStatus("error");
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const pick = (medication) => {
    setValue(`${base}.name`, medication.name, { shouldDirty: true });
    setValue(`${base}.dosage`, medication.dosage, { shouldDirty: true });
    setQuery("");
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!open || !results.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      pick(results[active]);
    }
  };

  const showList = open && query.trim().length >= 3 && status !== "idle";

  return (
    <div className="relative col-start-1 row-start-1 min-w-0">
      <input
        {...nameField}
        onChange={(e) => {
          nameField.onChange(e);
          setQuery(e.target.value);
          setOpen(true);
        }}
        onBlur={(e) => {
          nameField.onBlur(e);
          setOpen(false);
        }}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-expanded={showList}
        aria-autocomplete="list"
        aria-label={`Medication ${index + 1} name and strength`}
        placeholder="Type to search medication"
        autoComplete="off"
        maxLength={100}
        className={inputCls}
      />
      {showList && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-md border border-gray-200 bg-white py-1 text-xs shadow-lg"
        >
          {status === "loading" && <li className="px-3 py-2 text-gray-500">Searching…</li>}
          {status === "error" && <li className="px-3 py-2 text-red-600">Could not search. Type the name yourself.</li>}
          {status === "done" && !results.length && (
            <li className="px-3 py-2 text-gray-500">No match. Keep typing your own.</li>
          )}
          {status === "done" &&
            results.map((medication, i) => (
              <li
                key={`${medication.name}|${medication.dosage}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(medication);
                }}
                className={
                  "flex cursor-pointer items-baseline justify-between gap-3 px-3 py-2 " +
                  (i === active ? "bg-emerald-50" : "hover:bg-gray-50")
                }
              >
                <span className="min-w-0 text-gray-800">{medication.name}</span>
                <span className="shrink-0 text-gray-500">{medication.dosage}</span>
              </li>
            ))}
          {status === "done" && results.length > 0 && (
            <li className="border-t border-gray-100 px-3 pt-1.5 pb-1 text-[10px] text-gray-400">Source: openFDA</li>
          )}
        </ul>
      )}
    </div>
  );
}

export function MedTableBlock({ base }) {
  const { control, register, setValue } = useFormContext();
  const { fields, append, remove } = useFieldArray({ control, name: `${base}.rows` });

  const removeRow = (index) => {
    if (fields.length > 1) remove(index);
    else setValue(`${base}.rows.0`, { name: "", dosage: "" }, { shouldDirty: true });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="hidden grid-cols-[3fr_2fr_2rem] gap-2 text-[11px] font-medium text-gray-600 sm:grid">
        <span>Medication name &amp; strength</span>
        <span>Dosage</span>
      </div>
      {fields.map((field, index) => (
        <div
          key={field.id}
          className="grid grid-cols-[1fr_2rem] gap-x-2 gap-y-1.5 border-b border-gray-100 pb-2 sm:grid-cols-[3fr_2fr_2rem] sm:border-0 sm:pb-0"
        >
          <MedNameField base={`${base}.rows.${index}`} index={index} />
          <input
            {...register(`${base}.rows.${index}.dosage`)}
            aria-label={`Medication ${index + 1} dosage`}
            placeholder="Dosage"
            maxLength={60}
            className={inputCls + " col-start-1 row-start-2 sm:col-start-2 sm:row-start-1"}
          />
          <button
            type="button"
            onClick={() => removeRow(index)}
            aria-label={`Remove medication ${index + 1}`}
            className="col-start-2 row-start-1 flex h-8 w-8 items-center justify-center rounded-md text-gray-400 hover:bg-red-50 hover:text-red-600 sm:col-start-3"
          >
            <X size={14} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => append({ name: "", dosage: "" })}
        className="flex w-fit items-center gap-1 rounded-md border border-emerald-200 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
      >
        <Plus size={13} />
        Add medication
      </button>
    </div>
  );
}

export function ChoiceBlock({ base, block }) {
  const { control } = useFormContext();
  return (
    <Controller
      name={`${base}.${block.key}`}
      control={control}
      defaultValue=""
      render={({ field: { value, onChange } }) => (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-[13px] font-medium text-gray-700">{block.label}</span>
          <div className="flex gap-1.5">
            {block.options.map(([option, text]) => {
              const selected = value === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${block.label} — ${text}`}
                  onClick={() => onChange(selected ? "" : option)}
                  className={
                    "h-8 min-w-14 rounded-md border px-3 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500/40 " +
                    (selected
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-gray-300 bg-white text-gray-600 hover:bg-gray-50")
                  }
                >
                  {text}
                </button>
              );
            })}
          </div>
        </div>
      )}
    />
  );
}

export function ChoicesBlock({ base, rows }) {
  const { register } = useFormContext();
  return (
    <div className="divide-y divide-gray-100">
      {rows.map((choice) => (
        <div key={choice.key} className="flex flex-col gap-1.5 py-2">
          <ChoiceBlock base={base} block={choice} />
          {choice.detail && (
            <input
              {...register(`${base}.${choice.detail.key}`)}
              type={choice.detail.date ? "date" : "text"}
              placeholder={choice.detail.placeholder}
              aria-label={`${choice.label} — ${choice.detail.placeholder}`}
              maxLength={60}
              className={`${inputCls} sm:max-w-xs`}
            />
          )}
        </div>
      ))}
    </div>
  );
}

export function ImageBlock({ block }) {
  return (
    <figure className="m-0">
      <img
        src={block.src}
        alt={block.alt}
        loading="lazy"
        className="mx-auto block h-auto max-h-80 w-full max-w-3xl rounded-md border border-gray-200 bg-white object-contain p-2"
      />
      {block.caption && <figcaption className="mt-1.5 text-[11px] italic text-gray-500">{block.caption}</figcaption>}
    </figure>
  );
}

export function NotesBlock({ base, block }) {
  const { register } = useFormContext();
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-gray-600">{block.label}</span>
      <textarea {...register(`${base}.${block.key}`)} rows={block.lines ?? 3} maxLength={2000} className={`${inputCls} resize-y`} />
    </label>
  );
}
