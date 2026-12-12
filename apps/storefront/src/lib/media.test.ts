import { describe, expect, test } from "bun:test";
import { formatTenths, resolveAbsoluteMediaUrl, resolveMediaUrl } from "./media";

describe("media helpers", () => {
  test("resolves local product SVG keys", () => {
    expect(resolveMediaUrl("products/cohiba-siglo-vi.svg")).toBe(
      "/media/products/cohiba-siglo-vi.svg",
    );
    for (const invalid of [
      "/products/partagas-d4.svg",
      "https://example.test/pic.jpg",
      "uploads/../test.png",
      "//other.example/a",
      "uploads/%2E%2E/x",
    ]) {
      expect(resolveMediaUrl(invalid)).toBe("/media/brand/cigar-wharf-logo.png");
    }
    expect(resolveMediaUrl("")).toBe("/media/brand/cigar-wharf-logo.png");
  });

  test("resolves uploads against the default or configured media origin", () => {
    const original = process.env.NEXT_PUBLIC_MEDIA_CDN_BASE_URL;
    const key = "uploads/skus/2026/custom.webp";
    try {
      delete process.env.NEXT_PUBLIC_MEDIA_CDN_BASE_URL;
      expect(resolveMediaUrl(key)).toBe(`http://localhost:19000/king-cigar-media/${key}`);
      process.env.NEXT_PUBLIC_MEDIA_CDN_BASE_URL = "https://cdn.example.test/media/";
      expect(resolveMediaUrl(key)).toBe(`https://cdn.example.test/media/${key}`);
    } finally {
      if (original === undefined) delete process.env.NEXT_PUBLIC_MEDIA_CDN_BASE_URL;
      else process.env.NEXT_PUBLIC_MEDIA_CDN_BASE_URL = original;
    }
  });

  test("resolves absolute URLs for SEO and formats tenths", () => {
    expect(
      resolveAbsoluteMediaUrl("products/cohiba-siglo-vi.svg", "https://cigarwharf.example/"),
    ).toBe("https://cigarwharf.example/media/products/cohiba-siglo-vi.svg");
    expect(formatTenths(198)).toBe("19.8");
    expect(formatTenths(49)).toBe("4.9");
  });
});
