import { useState } from "react";
import { countVerdicts, sortFindings, verdictOf } from "./referralUtils";

const VERDICTS = {
  risk: { label: "Risk", icon: "✕", iconClass: "bg-rv-risk text-white", softBg: "bg-rv-risk-soft", text: "text-rv-risk-text" },
  review: { label: "Review", icon: "?", iconClass: "bg-rv-review text-[#5c3d00]", softBg: "bg-rv-review-soft", text: "text-rv-review-text" },
  clear: { label: "Clear", icon: "✓", iconClass: "bg-rv-clear text-white", softBg: "bg-rv-clear-soft", text: "text-rv-clear-text" },
};

const FILTERS = ["all", "risk", "review", "clear"];

function VerdictChip({ verdict, onSoftBox = false, className = "" }) {
  const meta = VERDICTS[verdict];
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 font-rv-mono text-[10.5px] font-semibold ${onSoftBox ? "bg-white" : meta.softBg} ${meta.text} ${className}`}>
      {meta.label}
    </span>
  );
}

function FindingRow({ factor, selected, onSelect }) {
  const verdict = verdictOf(factor);
  const meta = VERDICTS[verdict];

  return (
    <button
      type="button"
      onClick={() => onSelect(factor.key)}
      aria-pressed={selected}
      className={`flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-rv-signal ${
        selected ? "bg-rv-signal-soft" : "hover:bg-white/80"
      }`}
    >
      <span
        aria-hidden="true"
        className={`mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] text-xs font-bold ${meta.iconClass}`}
      >
        {meta.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[13.5px] font-semibold leading-snug text-rv-ink">{factor.label}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {factor.reason && <span className="min-w-0 break-words text-xs leading-snug text-rv-muted">{factor.reason}</span>}
          {factor.source ? (
            <span className="whitespace-nowrap border-b border-dotted border-rv-signal-text font-rv-mono text-[10.5px] text-rv-signal-text">
              source · p. {factor.source.page} ↗
            </span>
          ) : (
            <span className="whitespace-nowrap font-rv-mono text-[10.5px] text-gray-400">no source in packet</span>
          )}
          <VerdictChip verdict={verdict} className="sm:hidden" />
        </span>
      </span>
      <VerdictChip verdict={verdict} className="hidden sm:inline-block" />
    </button>
  );
}

export default function ReferralFindings({ factors, recommendation, selectedKey, onSelect }) {
  const [filter, setFilter] = useState("all");
  const counts = countVerdicts(factors);
  const sorted = sortFindings(factors);
  const visible = filter === "all" ? sorted : sorted.filter((factor) => verdictOf(factor) === filter);
  const recVerdict = recommendation && VERDICTS[recommendation.verdict] ? recommendation.verdict : "";

  return (
    <>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {FILTERS.map((key) => {
          const count = key === "all" ? factors.length : counts[key];
          if (key !== "all" && !count) return null;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              aria-pressed={filter === key}
              className={`rounded-full px-2.5 py-0.5 font-rv-mono text-[10.5px] ${
                filter === key ? "bg-rv-ink text-white" : "bg-[#f3f5f2] text-rv-muted hover:text-rv-ink"
              }`}
            >
              {key === "all" ? "All" : VERDICTS[key].label} {count}
            </button>
          );
        })}
      </div>

      <div className="mt-1.5 divide-y divide-rv-hair">
        {visible.map((factor) => (
          <FindingRow key={factor.key || factor.label} factor={factor} selected={!!selectedKey && factor.key === selectedKey} onSelect={onSelect} />
        ))}
      </div>

      {recommendation && (
        <div className={`mt-2.5 flex flex-col items-start gap-2 rounded-xl px-3 py-2.5 sm:flex-row sm:gap-3 ${recVerdict ? VERDICTS[recVerdict].softBg : "bg-gray-50"}`}>
          {recVerdict && <VerdictChip verdict={recVerdict} onSoftBox />}
          <p className="min-w-0 break-words text-[13px] leading-normal text-rv-ink">
            <span className="font-semibold">Recommendation.</span> {recommendation.text}
          </p>
        </div>
      )}

      <p className="mt-2.5 border-t border-rv-hair pt-2.5 text-[11px] text-rv-muted">
        AI shows the proof from the referral packet. The nurse makes the final decision.
      </p>
    </>
  );
}
