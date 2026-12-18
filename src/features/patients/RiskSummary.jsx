import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { markdownTableComponents, riskSummaryComponents } from "../../utils/markdownComponents";

const components = { ...riskSummaryComponents, ...markdownTableComponents };

const isRiskHeading = (line) => /^#{0,6}\s*\**\s*hospitalization risk\s*\**\s*:?\s*\**$/i.test(line.trim());
const isHeading = (line) => /^#{1,6}\s/.test(line.trim());

// BE writes this section as plain "Label. Value" lines; it is replaced by factors[] (status as sent), or drawn from the lines if factors[] is empty.
function splitRiskSection(markdown) {
  const lines = markdown.split("\n");
  const start = lines.findIndex(isRiskHeading);
  if (start === -1) return null;

  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (isHeading(lines[i])) {
      end = i;
      break;
    }
  }

  const items = [];
  for (const raw of lines.slice(start + 1, end)) {
    const line = raw
      .trim()
      .replace(/^[-*]\s+/, "")
      .replace(/\*\*/g, "");
    if (!line) continue;
    const match = /^([^.:]{1,80})[.:]\s+(.+)$/.exec(line);
    items.push(match ? { label: match[1].trim(), value: match[2].trim() } : { label: "", value: line });
  }
  if (!items.length) return null;

  const title = lines[start].replace(/[#*:]/g, "").trim();
  return { before: lines.slice(0, start).join("\n"), title, items, after: lines.slice(end).join("\n") };
}

function Markdown({ text }) {
  if (!text.trim()) return null;
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {text}
    </ReactMarkdown>
  );
}

const STATUS_CLASS = {
  yes: "bg-red-50 text-red-700",
  no: "bg-emerald-50 text-emerald-700",
};

function FactorRows({ factors }) {
  return factors.map((factor, i) => (
    <div key={factor.key || i} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:gap-3">
      <dt className="shrink-0 text-xs font-bold leading-snug text-gray-800 sm:w-64">{factor.label}</dt>
      <dd className="flex min-w-0 flex-1 items-start gap-2 text-xs leading-relaxed text-gray-600">
        <span className="w-16 shrink-0">
          {factor.status && (
            <span
              className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium leading-tight ${
                STATUS_CLASS[factor.status.toLowerCase()] || "bg-gray-100 text-gray-600"
              }`}
            >
              {factor.status}
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1 break-words">{factor.evidence}</span>
      </dd>
    </div>
  ));
}

function LineRows({ items }) {
  return items.map((item, i) => (
    <div key={i} className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:gap-3">
      {item.label && <dt className="shrink-0 text-xs font-bold text-gray-800 sm:w-64">{item.label}</dt>}
      <dd className="min-w-0 break-words text-xs leading-relaxed text-gray-600">{item.value}</dd>
    </div>
  ));
}

export default function RiskSummary({ summary, factors = [] }) {
  const section = splitRiskSection(summary);
  if (!section && !factors.length) return <Markdown text={summary} />;

  return (
    <>
      <Markdown text={section ? section.before : summary} />
      <div className="mt-3 border-t border-gray-100 pt-3 first:mt-0 first:border-t-0 first:pt-0">
        <h3 className="text-xs font-bold leading-snug text-gray-800">{"Hospitalization Risk (OASIS M1033)"}</h3>
        <dl className="mt-2 divide-y divide-gray-100 rounded-md border border-gray-100">
          {factors.length ? <FactorRows factors={factors} /> : <LineRows items={section.items} />}
        </dl>
      </div>
      {section && <Markdown text={section.after} />}
    </>
  );
}
