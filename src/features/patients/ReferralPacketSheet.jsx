import { useEffect } from "react";

export default function ReferralPacketSheet({ title, page, onClose, children }) {
  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end font-rv text-rv-ink lg:hidden">
      <button type="button" aria-label="Close packet" onClick={onClose} className="absolute inset-0 bg-[#16201f]/40" />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`Intake packet, page ${page}`}
        className="relative flex h-[85dvh] flex-col rounded-t-[22px] bg-rv-paper px-3.5 pb-3 pt-2 shadow-[0_-16px_40px_-20px_rgba(20,20,20,0.35)] motion-safe:animate-slide-up sm:px-5"
      >
        <span aria-hidden="true" className="mx-auto mb-2 h-1 w-10 shrink-0 rounded-full bg-rv-line" />
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-rv-hair pb-2">
          <div className="min-w-0">
            <p className="font-rv-mono text-[10px] uppercase tracking-[0.14em] text-rv-muted">Intake packet · p. {page}</p>
            {title && <p className="mt-0.5 break-words text-[13.5px] font-semibold leading-snug">{title}</p>}
          </div>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="shrink-0 rounded-full border border-rv-line bg-white px-3 py-1.5 font-rv-mono text-[10.5px] uppercase tracking-wider"
          >
            ✕ Close
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
