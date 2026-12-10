// <CarbonCopy number="0241" items={["1 × oak side table", "2 × linen cushion"]} onPeel={() => track("copy_viewed")} />
// Same markup + class names as demo.html so style.css works unchanged. The carbon transfer + page fold are the
// vanilla mount() from script.js (copy it next to this file as ./carbon-copy.js); it owns its loop and returns cleanup.
// The copy sheet repeats the form's markup so typed fields and the signature land in the same place on it.
import { useEffect, useRef } from "react";
import mountCarbonCopy from "./carbon-copy.js";

function Form({ number, items, date, original }) {
  const In = original ? (p) => <input className="cc-in" data-cc-in autoComplete="off" spellCheck={false} {...p} /> : () => <span className="cc-in" />;
  const Field = original ? "label" : "div";
  return (
    <div className="cc-form">
      <div className="cc-top-row"><span className="cc-no">No. {number}</span><span className={original ? "cc-tag" : "cc-tag cc-tag-copy"}>{original ? "Original" : "Customer copy"}</span></div>
      <Field className="cc-field cc-f-to"><span className="cc-lbl">Deliver to</span><In maxLength={26} defaultValue="" placeholder="your name" /></Field>
      <Field className="cc-field cc-f-date"><span className="cc-lbl">Date</span><In maxLength={10} defaultValue={date} /></Field>
      <div className="cc-field cc-f-items"><span className="cc-lbl">Items</span>{items.map((it, i) => <In key={i} maxLength={26} defaultValue={it} aria-label={`Item ${i + 1}`} />)}</div>
      <div className="cc-field cc-f-sign"><span className="cc-lbl">Received, signed</span>
        <span className="cc-sigbox"><span className="cc-sigx">×</span>{original && <canvas className="cc-sig" tabIndex={0} role="img" aria-label="Signature pad. Draw to sign, or press Enter to sign with the name above." data-cc-sig />}</span>
      </div>
    </div>
  );
}

export function CarbonCopy({ number = "0241", date = "10.12.26", items = ["1 × oak side table", "2 × linen cushion"], onPeel, onFlat }) {
  const ref = useRef(null);
  const cbs = useRef({});
  cbs.current = { onPeel, onFlat };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountCarbonCopy(el);
    const p = () => cbs.current.onPeel?.(), f = () => cbs.current.onFlat?.();
    el.addEventListener("cc:peel", p); el.addEventListener("cc:flat", f);
    return () => { el.removeEventListener("cc:peel", p); el.removeEventListener("cc:flat", f); cleanup(); };
  }, [number, items.length]);
  return (
    <div ref={ref}>
      <div className="ma-carbon-copy ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 241<span className="cc-long"> — Carbon copy</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-cc-readout>original · unsigned</span></div>
        <div className="cc-card">
          <div className="cc-head"><p className="cc-eyebrow">Delivery · note {number}</p><h3 className="cc-title">Sign once, <em>keep a copy.</em></h3></div>
          <div className="cc-stack" data-cc-stack>
            <div className="cc-sheet cc-copy" aria-hidden="true"><Form number={number} items={items} date={date} /><canvas className="cc-carbon" /><span className="cc-cast" /></div>
            <div className="cc-sheet cc-top" data-cc-top><Form number={number} items={items} date={date} original /></div>
            <div className="cc-flap" aria-hidden="true"><canvas className="cc-flapc" /><span className="cc-shade" /></div>
            <div className="cc-ear" role="slider" tabIndex={0} aria-label="Peel the original back to see your carbon copy" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-valuetext="Lying flat" />
          </div>
          <div className="cc-caption">
            <span className="cc-cap"><b>Carbon</b> · <i>pressing harder, finally useful</i></span>
            <span className="cc-actions">
              <span className="ma-label cc-keys">sign · drag the corner</span>
              <button type="button" className="cc-btn" data-cc-clear>Clear</button>
              <button type="button" className="cc-btn cc-btn-main" data-cc-peel>Peel copy</button>
            </span>
          </div>
          <p className="cc-sr" aria-live="polite" data-cc-live />
        </div>
      </div>
    </div>
  );
}
