import { describe, expect, test } from "bun:test";
import { formatTenths, resolveAbsoluteMediaUrl, resolveMediaUrl } from "./media";

describe("media helpers", () => {
  test("resolves local product SVG keys and uploaded MinIO paths", () => {
    expect(resolveMediaUrl("products/cohiba-siglo-vi.svg")).toBe(
      "/media/products/cohiba-siglo-vi.svg",
    );
    expect(resolveMediaUrl("/products/partagas-d4.svg")).toBe("/media/products/partagas-d4.svg");
    expect(resolveMediaUrl("uploads/skus/2026/custom.webp")).toBe(
      "http://localhost:19000/king-cigar-media/uploads/skus/2026/custom.webp",
    );
    expect(resolveMediaUrl("")).toBe("/media/brand/king-cigar-emblem.svg");
  });

  test("resolves absolute URLs for SEO and formats tenths", () => {
    expect(
      resolveAbsoluteMediaUrl("products/cohiba-siglo-vi.svg", "https://cigarharbor.example/"),
    ).toBe("https://cigarharbor.example/media/products/cohiba-siglo-vi.svg");
    expect(formatTenths(198)).toBe("19.8");
    expect(formatTenths(49)).toBe("4.9");
  });
});
