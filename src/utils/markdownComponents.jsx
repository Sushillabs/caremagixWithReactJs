// Shared react-markdown table renderer — pulled out of ConversationCard.jsx
// so any chat surface (AgentChatThread included) renders markdown tables
// the same way instead of redefining this per feature.
export const markdownTableComponents = {
  table: ({ children }) => (
    <div className="max-w-full overflow-x-auto">
      <table className="min-w-full border-collapse text-xs">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-emerald-50 text-left text-gray-700">{children}</thead>,
  th: ({ children }) => <th className="border border-gray-200 px-3 py-2 font-semibold">{children}</th>,
  td: ({ children }) => <td className="whitespace-pre-line border border-gray-200 px-3 py-2 align-top text-gray-600">{children}</td>,
};

const statusChipClass = (text) => {
  const t = text.trim().toLowerCase();
  if (t.startsWith("yes")) return "bg-red-50 text-red-700";
  if (t.startsWith("no.") || t === "no") return "bg-emerald-50 text-emerald-700";
  if (t.startsWith("not documented")) return "bg-gray-100 text-gray-500";
  return "";
};

export const riskSummaryComponents = {
  h2: ({ children }) => <h2 className="text-sm font-semibold text-gray-800">{children}</h2>,
  h3: ({ children }) => (
    <h3 className="mt-3 border-t border-gray-100 pt-3 text-xs font-semibold leading-snug text-gray-800">{children}</h3>
  ),
  p: ({ children }) => <p className="mt-1 text-xs leading-relaxed text-gray-600">{children}</p>,
  strong: ({ children }) => {
    const chip = statusChipClass(String(children));
    return chip ? (
      <span className={`mr-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${chip}`}>{children}</span>
    ) : (
      <strong className="font-semibold text-gray-800">{children}</strong>
    );
  },
};
