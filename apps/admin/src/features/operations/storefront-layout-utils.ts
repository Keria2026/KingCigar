import type { CanvasChange } from "@repo/api-client/storefront-canvas";
import {
  createCustomSection,
  type HomeSection,
  type PreviewLocale,
} from "./storefront-editor-types";

export function moveById<T extends { id: string }>(
  items: readonly T[],
  activeId: string,
  overId: string,
): T[] {
  const fromIndex = items.findIndex((item) => item.id === activeId);
  const overIndex = items.findIndex((item) => item.id === overId);
  if (fromIndex < 0 || overIndex < 0) {
    return [...items];
  }

  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) {
    return [...items];
  }
  next.splice(overIndex, 0, moved);
  return next;
}

export function moveByOffset<T>(items: readonly T[], index: number, offset: -1 | 1): T[] {
  const targetIndex = index + offset;
  if (index < 0 || index >= items.length || targetIndex < 0 || targetIndex >= items.length) {
    return [...items];
  }

  const next = [...items];
  const [moved] = next.splice(index, 1);
  if (!moved) {
    return [...items];
  }
  next.splice(targetIndex, 0, moved);
  return next;
}

/** Apply a Puck operation to the current draft, preserving any newer inspector or upload edits. */
export function applyCanvasChange(
  current: HomeSection[],
  change: CanvasChange,
  locale: PreviewLocale,
): HomeSection[] {
  const { previous, order, duplicateOf } = change;
  if (previous.length !== current.length || previous.some((id, index) => current[index]?.id !== id))
    return current;
  const byId = new Map(current.map((section) => [section.id, section]));
  if (current.some((section) => section.kind !== "custom" && !order.includes(section.id)))
    return current;
  const added = order.filter((id) => !byId.has(id));
  if (added.length > 1 || added.some((id) => !id.startsWith("custom-"))) return current;
  const source = duplicateOf ? byId.get(duplicateOf) : undefined;
  if (duplicateOf && source?.kind !== "custom") return current;
  return order.map(
    (id) =>
      byId.get(id) ?? { ...(source ? structuredClone(source) : createCustomSection(locale)), id },
  );
}
