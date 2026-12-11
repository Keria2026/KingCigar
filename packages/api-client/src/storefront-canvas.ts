// Structural edits carry IDs instead of a stale revision snapshot. Localized
// content and media stay in the current revision, including in-flight uploads.
export interface CanvasChange {
  previous: string[];
  order: string[];
  duplicateOf?: string;
}

export function isCanvasChange(value: unknown): value is CanvasChange {
  if (!value || typeof value !== "object") return false;
  const ids = (list: unknown) =>
    Array.isArray(list) &&
    list.length > 0 &&
    list.length <= 30 &&
    list.every((id) => typeof id === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) &&
    new Set(list).size === list.length;
  return (
    "previous" in value &&
    ids(value.previous) &&
    "order" in value &&
    ids(value.order) &&
    (!("duplicateOf" in value) || typeof value.duplicateOf === "string")
  );
}
