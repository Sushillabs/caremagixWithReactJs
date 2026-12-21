import { Fragment, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { getReferralPacketPage } from "../../api/hospitalApi";
import { splitByQuotes } from "./referralUtils";

const FIELD_LABEL = /^([A-Z][A-Za-z0-9 /&(),'-]{0,40}:)/;

function errorText(error) {
  const status = error?.response?.status;
  if (status === 404) return "Packet not available.";
  if (status === 400) return "This page is not in the packet.";
  return "Could not load page. Try again.";
}

function PlainText({ text, startsLine }) {
  return text.split("\n").map((line, i) => {
    const label = i > 0 || startsLine ? FIELD_LABEL.exec(line) : null;
    return (
      <Fragment key={i}>
        {i > 0 && "\n"}
        {label ? (
          <>
            <span className="font-semibold text-rv-muted">{label[1]}</span>
            {line.slice(label[1].length)}
          </>
        ) : (
          line
        )}
      </Fragment>
    );
  });
}

function PagerButton({ children, disabled, onClick }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="rounded-full border border-rv-line bg-white px-3 py-1.5 font-rv-mono text-[10.5px] uppercase tracking-wider text-rv-ink disabled:cursor-not-allowed disabled:opacity-40 md:py-1"
    >
      {children}
    </button>
  );
}

export default function ReferralPacketViewer({
  request,
  page,
  totalPagesHint,
  sourceName,
  findings,
  selectedKey,
  onPageChange,
  className = "",
  scrollClassName = "",
}) {
  const scrollRef = useRef(null);
  const selectedRef = useRef(null);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["referralPacketPage", request.patient_name, request.dates, page],
    queryFn: () => getReferralPacketPage({ ...request, page }),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

  const totalPages = data?.total_pages || error?.response?.data?.total_pages || totalPagesHint || 0;
  const onThisPage = findings.filter((factor) => factor.source?.page === page);
  const pieces = splitByQuotes(data?.text || "", onThisPage.map((factor) => factor.source.quote));
  const selectedIndex = onThisPage.findIndex((factor) => factor.key === selectedKey);
  const selectedNotFound = data && selectedIndex !== -1 && !pieces.some((piece) => piece.quote === selectedIndex);
  const heading = [sourceName, data?.title].filter(Boolean).join(" · ");

  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const mark = selectedRef.current;
    const top = mark ? Math.max(mark.offsetTop - box.clientHeight / 3, 0) : 0;
    box.scrollTo({ top, behavior: mark ? "smooth" : "auto" });
  }, [data, page, selectedIndex]);

  return (
    <div className={className}>
      <div ref={scrollRef} className={`relative mt-3 ${scrollClassName}`}>
        {isLoading ? (
          <p className="text-sm text-rv-muted">Loading page {page}…</p>
        ) : isError ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-rv-risk-text">{errorText(error)}</p>
            {![400, 404].includes(error?.response?.status) && <PagerButton onClick={() => refetch()}>Retry</PagerButton>}
          </div>
        ) : (
          <>
            {heading && (
              <p className="mb-3 border-b border-dashed border-rv-line pb-2.5 font-rv-mono text-[11px] uppercase tracking-wide text-rv-muted">{heading}</p>
            )}
            <div className="whitespace-pre-wrap break-words text-[13px] leading-relaxed md:text-[13.5px]">
              {pieces.map((piece, i) => {
                const startsLine = i === 0 || pieces[i - 1].text.endsWith("\n");
                if (piece.quote === null) return <PlainText key={i} text={piece.text} startsLine={startsLine} />;
                return (
                  <mark
                    key={i}
                    ref={piece.quote === selectedIndex ? selectedRef : null}
                    className={
                      piece.quote === selectedIndex
                        ? "rounded-[3px] bg-rv-signal px-px text-white ring-4 ring-rv-signal-soft"
                        : "rounded-[3px] border-b-[1.5px] border-[#cfdcf8] bg-transparent px-px text-inherit"
                    }
                  >
                    {piece.text}
                  </mark>
                );
              })}
            </div>
            {selectedNotFound && <p className="mt-3 font-rv-mono text-[10.5px] text-gray-400">exact line not found on this page</p>}
          </>
        )}
      </div>

      <div className="mt-3 flex shrink-0 items-center justify-between gap-2 border-t border-rv-hair pt-3">
        <PagerButton disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          ‹ Prev
        </PagerButton>
        <span className="font-rv-mono text-[10px] uppercase tracking-[0.14em] text-rv-muted">
          Page {page}
          {totalPages ? ` / ${totalPages}` : ""}
        </span>
        <PagerButton disabled={!!totalPages && page >= totalPages} onClick={() => onPageChange(page + 1)}>
          Next ›
        </PagerButton>
      </div>
    </div>
  );
}
