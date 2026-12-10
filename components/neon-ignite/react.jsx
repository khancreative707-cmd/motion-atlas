// <NeonIgnite big={["open", "late"]} small={["KITCHEN", "TILL", "2"]} cta="Reserve a table" onLatch={({ on }) => …} />
// Each letter is one glass tube (.ni-l with lit core + halo copies). Same markup and class names as demo.html,
// so style.css works unchanged; the discharge model, hover/focus/latch, offscreen pause and cleanup live in this
// folder's script.js — copy it beside this file and point its "../../js/core.js" import at your copy.
import { useEffect, useRef } from "react";
import mount from "./script.js";

const Tube = ({ ch, tone }) => <span className={`ni-l ${tone}`}>{ch}<span className="c" aria-hidden="true">{ch}</span><span className="h" aria-hidden="true">{ch}</span></span>;
const Words = ({ words, tone, gap }) => words.map((w, i) => <span key={i} style={{ display: "contents" }}>{i > 0 && <span className={`ni-sp ${gap}`} />}{[...w].map((c, k) => <Tube key={k} ch={c} tone={tone} />)}</span>);

export default function NeonIgnite({ big = ["open", "late"], small = ["KITCHEN", "TILL", "2"], cta = "Reserve a table", tired = 6, onLatch }) {
  const ref = useRef(null);
  const cb = useRef(onLatch); cb.current = onLatch;
  useEffect(() => {
    const cleanup = mount(ref.current);
    const host = ref.current.querySelector(".ma-neon-ignite");
    const fn = (e) => cb.current && cb.current(e.detail);
    host.addEventListener("ni:latch", fn);
    return () => { host.removeEventListener("ni:latch", fn); cleanup(); };
  }, [big.join(), small.join(), tired]);
  return (
    <div ref={ref}>
      <div className="ma-neon-ignite ma-scene" data-latch="false" data-tired={tired}>
        <span data-ni-hint hidden />
        <div className="ni-wall">
          <div className="ni-wash" aria-hidden="true" />
          <div className="ni-sign" role="img" aria-label={`Neon sign: ${big.join(" ")}, ${small.join(" ").toLowerCase()}`}>
            <div className="ni-line ni-big"><Words words={big} tone="lime" gap="" /></div>
            <div className="ni-line ni-small"><Words words={small} tone="warm" gap="s" /></div>
          </div>
          <div className="ni-foot">
            <button type="button" className="ni-cta" aria-pressed="false" data-ni-cta><span className="ni-cta-t" data-ni-cta-t>{cta}</span></button>
            <dl className="ni-read"><div><dt>Transformer</dt><dd data-ni-kv>0.0 kV</dd></div><div><dt>Tubes lit</dt><dd data-ni-lit>0</dd></div></dl>
          </div>
        </div>
        <p className="ni-sr" aria-live="polite" data-ni-live />
      </div>
    </div>
  );
}
