const VERDICT_ORDER = { risk: 0, review: 1, clear: 2 };
const STATUS_TO_VERDICT = { yes: "risk", unknown: "review", no: "clear" };

export function verdictOf(factor) {
  if (factor.verdict in VERDICT_ORDER) return factor.verdict;
  return STATUS_TO_VERDICT[String(factor.status || "").toLowerCase()] || "review";
}

export function sortFindings(factors = []) {
  return [...factors].sort((a, b) => VERDICT_ORDER[verdictOf(a)] - VERDICT_ORDER[verdictOf(b)]);
}

export function countVerdicts(factors = []) {
  const counts = { risk: 0, review: 0, clear: 0 };
  factors.forEach((factor) => {
    counts[verdictOf(factor)] += 1;
  });
  return { ...counts, toResolve: counts.risk + counts.review };
}

function normalizeChar(ch) {
  if (ch === "\u2018" || ch === "\u2019") return "'";
  if (ch === "\u201C" || ch === "\u201D") return '"';
  const lower = ch.toLowerCase();
  return lower.length === 1 ? lower : ch;
}

// map[i] = index in the original text of the i-th normalized char, so a match can be cut from the original.
function normalize(text) {
  const brokenWord = /-[ \t]*\r?\n\s*/y;
  let out = "";
  const map = [];
  let lastWasSpace = true;

  for (let i = 0; i < text.length; i++) {
    brokenWord.lastIndex = i;
    if (text[i] === "-" && brokenWord.test(text)) {
      i = brokenWord.lastIndex - 1;
      continue;
    }
    if (/\s/.test(text[i])) {
      if (lastWasSpace) continue;
      out += " ";
      map.push(i);
      lastWasSpace = true;
      continue;
    }
    out += normalizeChar(text[i]);
    map.push(i);
    lastWasSpace = false;
  }

  if (out.endsWith(" ")) {
    out = out.slice(0, -1);
    map.pop();
  }
  return { out, map };
}

export function splitByQuotes(text = "", quotes = []) {
  if (!text) return [];
  const page = normalize(text);

  const ranges = [];
  quotes.forEach((quote, index) => {
    const wanted = normalize(quote || "").out;
    if (!wanted) return;
    const at = page.out.indexOf(wanted);
    if (at === -1) return;
    ranges.push({ start: page.map[at], end: page.map[at + wanted.length - 1] + 1, quote: index });
  });
  ranges.sort((a, b) => a.start - b.start);

  const pieces = [];
  let cursor = 0;
  ranges.forEach((range) => {
    if (range.start < cursor) return;
    if (range.start > cursor) pieces.push({ text: text.slice(cursor, range.start), quote: null });
    pieces.push({ text: text.slice(range.start, range.end), quote: range.quote });
    cursor = range.end;
  });
  if (cursor < text.length) pieces.push({ text: text.slice(cursor), quote: null });
  return pieces;
}
