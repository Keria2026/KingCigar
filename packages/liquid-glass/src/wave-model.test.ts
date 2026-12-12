import { expect, test } from "bun:test";
import {
  defaultStyle,
  hexToRgb,
  makeParticles,
  newFront,
  oklab,
  particleAt,
  rgbToHex,
  singlePalette,
  waveFront,
} from "./components/liquid-glass/glass-wave-model";

test("wave directions produce finite geometry on narrow and wide layouts", () => {
  for (const type of ["horizontal", "vertical", "center"] as const) {
    const style = defaultStyle(type);
    const particles = makeParticles(style);
    expect(particles.length).toBeGreaterThan(0);
    const front = newFront();
    for (const [width, height] of [
      [375, 800],
      [1280, 720],
    ] as const) {
      const rect = { x: width / 2 - 52, y: height - 100, w: 104, h: 42 };
      for (const time of [0, 0.15, 0.5, 0.91, 1]) {
        expect(waveFront(time, rect, width, height, style, null, front)).toBe(front);
        for (const val of Object.values(front))
          if (typeof val === "number") expect(Number.isFinite(val)).toBe(true);
        for (const particle of particles.slice(0, 3)) {
          const point = particleAt(particle, front, rect, style);
          expect([point.x, point.y, point.a].every(Number.isFinite)).toBe(true);
        }
      }
    }
  }
});
test("glass palette roundtrips brand colors without shifting the source", () => {
  for (const hex of ["#0F2140", "#DCBA83", "#FFFFFF", "#000000"]) {
    const color = hexToRgb(hex);
    expect(rgbToHex(color)).toBe(hex);
    expect(singlePalette(color).colors[0]).toEqual(color);
    expect(oklab(color).every(Number.isFinite)).toBe(true);
  }
});
