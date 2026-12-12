import {
  Checkbox,
  GlassAccordion,
  GlassAccordionClose,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionNext,
  GlassAccordionPrevious,
  GlassAccordionTrigger,
  GlassBadge,
  GlassInput,
  pullPage,
  RangeSlider,
  Switch,
  sweepFrom,
  sweepPage,
  warmSweep,
} from "@repo/liquid-glass";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

function Controls() {
  const [qty, setQty] = useState(3);
  const [checked, setChecked] = useState(false);
  const [show, setShow] = useState(false);
  const [tiles, setTiles] = useState(false);
  const [step, setStep] = useState(0);
  const [motion, setMotion] = useState("ready");
  const advance = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!advance.current) return;
    const release = pullPage(advance.current, "center");
    const cancel = warmSweep(advance.current, "center");
    return () => {
      cancel();
      release();
    };
  }, []);
  return (
    <main style={{ width: 340, margin: "auto" }}>
      <h2 data-sweep-above="">Delivery</h2>
      <GlassBadge>Express</GlassBadge>
      <form>
        <GlassInput
          required
          aria-label="Region"
          clearable
          clearLabel="Clear region"
          placeholder="Region"
        />
        <button type="submit">Check region</button>
        <Checkbox label="Gift" name="gift" checked={checked} onChange={setChecked} />
        <Switch label="Expedited" name="express" checked={show} onChange={setShow} />
        <RangeSlider
          name="quantity"
          label="Boxes"
          value={qty}
          min={1}
          max={5}
          step={1}
          onChange={setQty}
        />
        <output data-testid="summary">
          {[qty, checked ? "gift" : "plain", show ? "fast" : "normal"].join(" ")}
        </output>
      </form>
      <button type="button" onClick={() => setTiles(!tiles)}>
        Switch layout
      </button>
      <GlassAccordion key={String(tiles)} variant={tiles ? "tiles" : "pills"} tempo="quick">
        <GlassAccordionPrevious />
        <GlassAccordionNext />
        <GlassAccordionList>
          {["Shipping", "Refunds"].map((label) => (
            <GlassAccordionItem key={label} value={label}>
              <GlassAccordionTrigger>{label}</GlassAccordionTrigger>
              <GlassAccordionContent>{label} policy</GlassAccordionContent>
            </GlassAccordionItem>
          ))}
        </GlassAccordionList>
        <GlassAccordionClose />
      </GlassAccordion>
      <button
        ref={advance}
        type="button"
        onClick={(e) => {
          const change = () => setStep((current) => current + 1);
          const from = step === 0 ? "center" : step === 1 ? "left" : "bottom";
          const played = sweepPage({
            ...sweepFrom(e.currentTarget, from),
            colors: step > 0 ? ["#121935", "#dda145", "#e9b157", "#ffeecc"] : null,
            tune: { look: step === 1 ? "band" : "wave", gather: 80, run: 800, snap: 200 },
            work: Promise.resolve(),
            change,
          });
          setMotion(played ? "animated" : "instant");
          if (!played) change();
        }}
      >
        Continue
      </button>
      <div data-testid="step">
        {step} {motion}
      </div>
    </main>
  );
}

createRoot(document.body).render(<Controls />);
