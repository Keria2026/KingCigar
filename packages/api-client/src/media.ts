/** Resolve only relative object keys stored by the catalog and layout APIs. */
export function mediaObjectUrl(key: string, cdn: string | undefined, storefront = ""): string {
  const clean = key.trim();
  if (
    !clean ||
    !/^[a-zA-Z0-9_/-][a-zA-Z0-9_./-]*$/.test(clean) ||
    clean.startsWith("/") ||
    clean.split("/").some((part) => part === "." || part === ".." || !part)
  )
    return "";
  const base = (cdn || "http://localhost:19000/king-cigar-media").replace(/\/+$/, "");
  return clean.startsWith("uploads/") ? `${base}/${clean}` : `${storefront}/media/${clean}`;
}
