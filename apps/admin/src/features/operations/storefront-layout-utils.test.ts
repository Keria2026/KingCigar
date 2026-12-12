import { describe, expect, test } from "bun:test";
import type { HomeSection } from "./storefront-editor-types";
import { applyCanvasChange, moveById, moveByOffset } from "./storefront-layout-utils";

const sections = [{ id: "header" }, { id: "banner" }, { id: "products" }, { id: "footer" }];

describe("storefront layout ordering", () => {
  test("moves a dragged section before the drop target without mutating the source", () => {
    const result = moveById(sections, "products", "banner");

    expect(result.map((item) => item.id)).toEqual(["header", "products", "banner", "footer"]);
    expect(sections.map((item) => item.id)).toEqual(["header", "banner", "products", "footer"]);
  });

  test("supports moving an item towards the end of the outline", () => {
    expect(moveById(sections, "header", "products").map((item) => item.id)).toEqual([
      "banner",
      "products",
      "header",
      "footer",
    ]);
  });

  test("provides keyboard-safe up and down ordering", () => {
    expect(moveByOffset([1, 0, 2], 1, -1)).toEqual([0, 1, 2]);
    expect(moveByOffset(sections, 1, -1).map((item) => item.id)).toEqual([
      "banner",
      "header",
      "products",
      "footer",
    ]);
    expect(moveByOffset(sections, 1, 1).map((item) => item.id)).toEqual([
      "header",
      "products",
      "banner",
      "footer",
    ]);
  });

  test("keeps ordering stable for missing IDs and boundary moves", () => {
    expect(moveById(sections, "missing", "banner")).toEqual(sections);
    expect(moveByOffset(sections, 0, -1)).toEqual(sections);
    expect(moveByOffset(sections, 3, 1)).toEqual(sections);
  });
});

test("Puck edits preserve newer fields, reject stale order and duplicate localized content independently", () => {
  const current: [HomeSection, HomeSection] = [
    { id: "banner", kind: "hero", enabled: true },
    {
      id: "custom-a",
      kind: "custom",
      enabled: false,
      title: { zh: "新标题", en: "Title" },
      image_key: "media/changed.png",
    },
  ];
  const previous = current.map((section) => section.id);
  expect(
    applyCanvasChange(current, { previous: ["custom-a", "banner"], order: previous }, "zh"),
  ).toBe(current);
  expect(applyCanvasChange(current, { previous, order: ["custom-a"] }, "zh")).toBe(current);
  const result = applyCanvasChange(
    current,
    { previous, order: ["custom-a", "custom-b", "banner"], duplicateOf: "custom-a" },
    "zh",
  );
  expect(result[0]).toBe(current[1]);
  expect(result[1]).toEqual({ ...current[1], id: "custom-b" });
  expect(result[1]?.title).not.toBe(current[1]?.title);
});
