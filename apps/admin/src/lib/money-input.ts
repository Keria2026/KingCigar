/**
 * Parses a decimal string CHF amount (e.g. "814.00") strictly into integer cents (81400)
 * using string splitting to avoid IEEE-754 floating-point precision drift.
 */
export function parseMajorToMinor(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const parts = trimmed.split(".");
  const majorStr = parts[0] ?? "0";
  const fracStr = (parts[1] ?? "").padEnd(2, "0");
  const major = Number.parseInt(majorStr, 10);
  const frac = Number.parseInt(fracStr, 10);
  const total = major * 100 + frac;
  if (!Number.isSafeInteger(total)) {
    return null;
  }
  return total;
}

/** Converts integer CHF cents into a normalized major-unit decimal string without floats. */
export function formatMinorToMajorInput(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    return "0.00";
  }
  const major = Math.trunc(cents / 100);
  const frac = String(cents % 100).padStart(2, "0");
  return `${major}.${frac}`;
}
