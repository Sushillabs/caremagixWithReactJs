export function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const pdfFileName = (patientKey, label) =>
  `${patientKey
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("_")}_${label}.pdf`;
