const NDC_URL = "https://api.fda.gov/drug/ndc.json";
const MAX_RESULTS = 10;

const titleCase = (text) => text.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

const strengthNumber = (dosage) => parseFloat(dosage) || 0;

function toMedication(record) {
  const name = titleCase(`${record.brand_name || record.generic_name || ""} ${record.dosage_form || ""}`.trim());
  const strengths = (record.active_ingredients ?? [])
    .map((ingredient) => (ingredient.strength ?? "").replace(/\/1$/, ""))
    .filter(Boolean);
  const dosage = strengths.join(" + ");
  const matchText = `${record.brand_name ?? ""} ${record.generic_name ?? ""} ${name} ${dosage}`.toLowerCase();
  return { name, dosage, matchText, ingredients: strengths.length, homeopathic: dosage.includes("[hp_") };
}

export async function searchMedications(text, signal) {
  const words = text.toLowerCase().replace(/[^a-z0-9 .]/g, " ").split(/\s+/).filter(Boolean);
  const first = words
    .filter((word) => /^[a-z]+$/.test(word))
    .sort((a, b) => b.length - a.length)[0];
  if (!first || first.length < 3) return [];

  const search = `(brand_name:${first}*+generic_name:${first}*)`;
  const res = await fetch(`${NDC_URL}?search=${search}&limit=100`, { signal });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`openFDA ${res.status}`);
  const data = await res.json();

  const seen = new Set();
  const medications = [];
  for (const record of data.results ?? []) {
    if (record.finished === false || /bulk/i.test(record.product_type ?? "")) continue;
    const { name, dosage, matchText, ingredients, homeopathic } = toMedication(record);
    const key = `${name}|${dosage}`.toLowerCase();
    if (!name || homeopathic || seen.has(key) || !words.every((word) => matchText.includes(word))) continue;
    seen.add(key);
    const lower = name.toLowerCase();
    const rank = lower.startsWith(first) ? 0 : lower.split(/\s+/).some((word) => word.startsWith(first)) ? 1 : 2;
    medications.push({ name, dosage, rank, ingredients });
  }

  medications.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.ingredients - b.ingredients ||
      a.name.localeCompare(b.name) ||
      strengthNumber(a.dosage) - strengthNumber(b.dosage)
  );
  return medications.slice(0, MAX_RESULTS).map(({ name, dosage }) => ({ name, dosage }));
}
