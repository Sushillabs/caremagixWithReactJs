import { useState } from "react";
import ReferralFindings from "./ReferralFindings";
import ReferralPacketViewer from "./ReferralPacketViewer";
import ReferralPacketSheet from "./ReferralPacketSheet";
import { countVerdicts, sortFindings } from "./referralUtils";

function toDate(value) {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  // A plain "YYYY-MM-DD" is read as UTC by Date and shows the day before in US time zones.
  if (day) return new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]));
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDay(value) {
  const date = toDate(value);
  return date ? date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
}

function formatDayTime(value) {
  const date = toDate(value);
  return date ? date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
}

const STRIP_TEXT = "font-rv-mono text-[10px] uppercase tracking-[0.14em] text-rv-muted";

function MonoLabel({ children, className = "" }) {
  return <p className={`font-rv-mono text-[10.5px] uppercase tracking-[0.14em] text-rv-muted ${className}`}>{children}</p>;
}

function Panel({ title, right, children, className = "" }) {
  return (
    <section className={`rounded-[22px] bg-white/75 p-4 shadow-[0_16px_40px_-30px_rgba(20,20,20,0.35)] ring-1 ring-[#edf1ea] ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <MonoLabel>{title}</MonoLabel>
        {right}
      </div>
      {children}
    </section>
  );
}

function firstFinding(factors) {
  const sorted = sortFindings(factors);
  return sorted.find((factor) => factor.source) || sorted[0];
}

export default function ReferralReview({ referral, request }) {
  const { packet, overview, generatedOn, factors, recommendation } = referral;
  const patientName = request.patient_name;
  const counts = countVerdicts(factors);
  const [selectedKey, setSelectedKey] = useState(() => firstFinding(factors)?.key || "");
  const [page, setPage] = useState(() => firstFinding(factors)?.source?.page || 1);
  const [sheetOpen, setSheetOpen] = useState(false);
  const hasPacket = !!packet?.totalPages || factors.some((factor) => factor.source);
  const selected = factors.find((factor) => factor.key === selectedKey);

  const handleSelect = (key) => {
    setSelectedKey(key);
    const factor = factors.find((item) => item.key === key);
    if (!factor?.source) return;
    setPage(factor.source.page);
    if (!window.matchMedia("(min-width: 1024px)").matches) setSheetOpen(true);
  };

  const viewerProps = {
    request,
    page,
    totalPagesHint: packet?.totalPages,
    sourceName: packet?.source,
    findings: factors,
    selectedKey,
    onPageChange: setPage,
  };

  const stripParts = [
    packet?.source,
    packet?.kind,
    packet?.totalPages ? `${packet.totalPages} pp.` : "",
    overview?.referralDate ? `received ${formatDay(overview.referralDate)}` : "",
  ].filter(Boolean);
  const generated = formatDayTime(generatedOn);

  const facts = [
    { label: "Patient", value: [patientName, overview?.ageSex].filter(Boolean).join(", ") },
    { label: "Primary Dx", value: overview?.primaryDx },
    { label: "Secondary Dx", value: overview?.secondaryDx?.join(" · ") },
    { label: "Payer", value: overview?.payer },
    { label: "Living situation", value: overview?.livingSituation },
    { label: "Code status", value: overview?.codeStatus },
  ].filter((fact) => fact.value);

  return (
    <div className="rv-grid min-h-full px-3 py-3 font-rv text-rv-ink md:px-4">
      {(stripParts.length > 0 || generated || facts.length > 0) && (
        <section className="rounded-[18px] bg-white/75 px-3.5 py-2.5 shadow-[0_16px_40px_-30px_rgba(20,20,20,0.35)] ring-1 ring-[#edf1ea] md:px-4">
          {(stripParts.length > 0 || generated) && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5">
              {stripParts.length > 0 && <p className={`${STRIP_TEXT} min-w-0 break-words`}>{stripParts.join(" · ")}</p>}
              {generated && <p className={`${STRIP_TEXT} whitespace-nowrap`}>Generated {generated}</p>}
            </div>
          )}
          {facts.length > 0 && (
            <dl
              className={`flex flex-col gap-y-1 sm:flex-row sm:flex-wrap sm:gap-x-7 sm:gap-y-2 ${
                stripParts.length > 0 || generated ? "mt-2 border-t border-rv-hair pt-2" : ""
              }`}
            >
              {facts.map((fact) => (
                <div key={fact.label} className="min-w-0 text-[12.5px] leading-snug sm:max-w-[20rem]">
                  <dt className="mr-1.5 inline font-rv-mono text-[9px] uppercase tracking-[0.12em] text-rv-muted sm:mr-0 sm:block">{fact.label}</dt>
                  <dd className="inline break-words text-[12.5px] font-medium leading-snug sm:block">{fact.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      )}

      <div className={`mt-3 grid gap-3 ${hasPacket ? "lg:grid-cols-2" : ""}`}>
        <Panel
          title="What we found"
          right={<span className="font-rv-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-rv-review-text">{counts.toResolve} to resolve</span>}
          className="lg:order-2"
        >
          <ReferralFindings factors={factors} recommendation={recommendation} selectedKey={selectedKey} onSelect={handleSelect} />
        </Panel>
        {hasPacket && (
          <Panel
            title="Intake packet"
            className="hidden lg:sticky lg:top-0 lg:order-1 lg:block lg:self-start"
          >
            <ReferralPacketViewer {...viewerProps} scrollClassName="max-h-[62vh] overflow-y-auto pr-1" />
          </Panel>
        )}
      </div>

      {sheetOpen && hasPacket && (
        <ReferralPacketSheet title={selected?.label} page={page} onClose={() => setSheetOpen(false)}>
          <ReferralPacketViewer
            {...viewerProps}
            className="flex min-h-0 flex-1 flex-col"
            scrollClassName="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1"
          />
        </ReferralPacketSheet>
      )}
    </div>
  );
}
