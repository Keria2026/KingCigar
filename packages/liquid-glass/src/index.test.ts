import { describe, expect, it } from "bun:test";
import {
  GlassAccordion,
  GlassActionButton,
  GlassBadge,
  GlassButton,
  GlassButtonGroup,
  GlassSearch,
  GlassSlideToConfirm,
  GlassTabs,
  GlassToaster,
  Switch,
} from "./index";

describe("@repo/liquid-glass exports", () => {
  it("exports core liquid glass controls and surfaces", () => {
    expect(typeof GlassButton).toBe("function");
    expect(typeof GlassActionButton).toBe("function");
    expect(typeof GlassTabs).toBe("function");
    expect(typeof GlassBadge).toBe("function");
    expect(typeof GlassSlideToConfirm).toBe("function");
    expect(typeof GlassButtonGroup).toBe("function");
    expect(typeof GlassSearch).toBe("function");
    expect(typeof GlassToaster).toBe("function");
    expect(typeof GlassAccordion).toBe("function");
    expect(typeof Switch).toBe("function");
  });
});
