---
name: dinggao-ui-motion
description: Designer-grade UI motion, optical restraint, physical caliper rhythm, and anti-AI-slop design standards distilled from Dinggao (dinggao.design / VaneAi888/dinggao-ui). Use alongside liquid-glass or any React/Tailwind/CSS interface work to enforce monochrome/heritage restraint, 60fps physical damping, tabular numerals, graduated vernier tick rhythms, and legibility scrims.
---

# Dinggao UI Motion & Designer Restraint（定稿设计判断准则）

Distilled from **Dinggao (定稿)** by `@VaneAILab` (`github.com/VaneAi888/dinggao-ui`, `dinggao.design`): *"AI only drafts. Designers finalize."*

Modern frontier models can write shader and animation code effortlessly, yet default AI outputs consistently fail senior design review for five predictable reasons. Apply these **5 Designer Judgment Principles** before writing or approving any UI surface.

---

## 1. Anchor Motion in a Real Physical Referent (Flat Vector Precision)

- Ground interactive instruments and micro-controls in tactile Swiss horology, Leica rangefinder/vernier calipers, optical lenses, or physical fluid viscosity—rendered in crisp **flat vector precision** (`1px` hairlines, sharp baseline ticks, clean optical bevels), never heavy 1990s leather/beveled skeuomorphism.
- Every continuous scale or progress meter should read like a calibrated instrument, not an anonymous flat pill bar.

## 2. Restrained Color Stage — Zero AI Slop

- **Hard bans**:
  - Zero purple-blue SaaS gradients (`linear-gradient(indigo, purple)`).
  - Zero rainbow/dopamine multi-accent badges on the same surface.
  - Zero glowing neon outer halos or muddy frosted CSS `backdrop-filter: blur()` slaps when a crisp panel or real WebGL2 glass control belongs there.
- **Palette discipline**:
  - Anchor surfaces on crisp monochrome/porcelain or obsidian/navy stages (`#FFFFFF` / `#F8F7F4` / `#0A172D` / `#050608`) paired with **at most 1–2 calibrated chromatic accents** (such as KingCigar Geneva Gold `#DCBA83` / Heritage Olive `#7A9C59`, or Dinggao Studio Ice-Blue `#38BDF8 → #2563EB`).
  - Let luminance contrast, crisp `1px` architectural borders, and subtle two-layer shadows establish hierarchy.

## 3. Hierarchy Through Rhythm, Not Extra Boxes

- Avoid wrapping every stat, tag, and subtitle inside nested rounded boxes.
- Use **scale cadence** (`5`th-tick major/minor graduation fading softly toward both edges) and **`font-variant-numeric: tabular-nums`** so live prices, counters, and KPI metrics stay locked horizontally with zero layout jitter.
- Group related figures on clean architectural dividers rather than card-inside-card clutter.

## 4. Physics-Weighted Motion (Spring & Damping)

- Never settle for uniform linear CSS transitions on tactile interactions.
- Use compositor-safe GPU properties (`transform`, `opacity`) or WebGL2 / Canvas2D spring-damper physics with exponential pointer damping (`1 - exp(-k * dt)`) and natural settle.
- Bind irreversible or network actions directly to real async `Promise` states (loading -> settled/rejected spring-back), rather than fake timeout spinners.
- Always honor `prefers-reduced-motion` (built automatically into `@repo/liquid-glass` and `motion.css`).

## 5. Legibility Scrims Over Dynamic or Photographic Surfaces

- Never place body text, hero headlines, or hairline ticks directly atop complex cigar photography or live refraction shaders without contrast protection.
- Place a **calibrated dark multi-stop linear/radial scrim** behind text over photography or liquid glass stages so foreground typography clears WCAG AA (>= 4.5:1 body, >= 3:1 large display) effortlessly.

---

## Pairing Dinggao with `liquid-glass`

- Use **`@repo/liquid-glass`** (real WebGL2 SDF refraction) ONLY on **high-signal interactive controls** (`GlassSearch`, `GlassTabs`, `GlassButton`, `GlassActionButton`, `GlassSlideToConfirm`, `GlassButtonGroup`, `GlassAccordion`, `GlassToaster`, `GlassBadge`).
- Keep sidebars, product grids, specification tables, filter bars, and admin operational tables as **Dinggao crisp plain architectural surfaces** (`#FFFFFF`, `#F6F4EF`, `#0F2140`) with `tabular-nums`, dual-layer subtle shadows, and **`VernierGauge`** graduated instruments (`@repo/ui`).
- Read [references/principles.md](references/principles.md) for the complete 12-component Dinggao MIT catalog and code-level review checklist.
