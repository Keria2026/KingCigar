# Dinggao UI Reference Catalog & Verification Checklist

Source: [VaneAi888/dinggao-ui](https://github.com/VaneAi888/dinggao-ui) (MIT Open-Source Tier: 12 zero-dependency single-file HTML/WebGL2/Canvas2D components).

---

## 12 Open-Source MIT Components

| # | Component | Directory / Mechanism | Best Use Case |
|---|---|---|---|
| 01 | **Liquid Glass Floating Dock** | `01-liquid-dock` — WebGL2 convex SDF refraction | Floating dock navigation over visual stages |
| 02 | **Optical Specular-Beam Command Bar** | `02-specular-command` — Dark surface + specular edge beam | Command palette / dark search header |
| 03 | **Liquid Glass Segmented Capsule** | `03-segmented-capsule` — WebGL2 RGB chromatic dispersion (1.12 / 1.00 / 0.88) | Mode / currency / packing selectors |
| 04 | **Precision Damped Dial** | `04-damped-dial` — 270° radial dial, 60 ticks, rotational damping | Intensity, duration, or score meters |
| 05 | **Liquid Glass Orbital Magnifier** | `05-liquid-magnifier` — Draggable WebGL2 spherical lens | Detail inspection over high-craft typography/imagery |
| 06 | **Dynamic Island Liquid Morph** | `06-dynamic-island` — WebGL2 smooth-min metaball fusion | Live status pills & toast/notification morphs |
| 07 | **Dual-Droplet Optical SDF Lens** | `07-dual-droplet` — Two fusing optical droplets | Async button -> merged droplet feedback |
| 08 | **Magnetic Vernier Scrubber** | `08-vernier-scrubber` — Camera-dial ticks + magnetic damping + `tabular-nums` | Strength gauge, free-shipping threshold ruler, SKU health meter |
| 09 | **Liquid Glass Fluid Toggle** | `09-fluid-toggle` — Velocity-stretched glass switch | Binary settings & permission toggles |
| 10 | **3D Gyroscopic Optical Resonator** | `10-gyro-resonator` — Canvas 3D depth-sorted rings | Ambient 3D craft / verification focal art |
| 11 | **Liquid Glass Morphing Action Pill** | `11-liquid-pill` — Morphing action capsule + spring overshoot | Primary cart / submit async capsules |
| 12 | **3D Harmonic Micro-Dot Wave Field** | `12-harmonic-wave` — Perspective 3D dot matrix + pointer ripples | Full-bleed atmospheric backdrop |

---

## Code-Level Pre-Merge Checklist

1. **Zero AI Slop Audit**:
   - No `from-purple-*`, `to-indigo-*`, `shadow-[0_0_20px_...]` neon halos, or arbitrary rainbow pill clutter.
   - All custom surfaces trace back to project tokens (`#0a172d`, `#0f2140`, `#19263f`, `#222f4c`, `#ffffff`, `#f8f7f4`, `#dcba83`, `#7a9c59`).
2. **Numeral Stability**:
   - Apply `tabular-nums` on every price, discount amount, cart counter, ring gauge, KPI stat, and gauge readout.
3. **Vernier Tick Rhythm Math**:
   - Major ticks every 5th step (`index % 5 === 0`) taller and higher opacity.
   - Edge falloff fades gently near indices `0` and `totalTicks - 1`, peaking near active ratio (`clamp((value - min) / (max - min), 0, 1)`).
4. **Legibility Over Photography**:
   - Any text or badge resting on photography sits above a multi-stop `.dg-scrim-hero` gradient layer so contrast stays razor-sharp across crops and viewports.
5. **Architectural Restraint in Data Workspaces**:
   - Keep admin tables, filter bars, and centered modals high-contrast matte white/porcelain (`#ffffff` / `#f6f4ef`), reserving WebGL2 `Glass*` controls strictly for primary interactive controls (`GlassSearch`, `GlassTabs`, `GlassSlideToConfirm`, `GlassToaster`, `GlassActionButton`).
