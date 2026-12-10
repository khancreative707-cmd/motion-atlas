// <MorseLampCopy value="sk_live_…" msg="OK" unit={130} onCopied={…} onReceived={({ text }) => …} />
// Same markup and class names as demo.html (style.css works unchanged). Shutter springs, Morse schedule, the
// light-reading receiver, hand keying, offscreen pause and cleanup live in this folder's script.js — copy it
// beside this file and point its "../../js/core.js" import at your copy.
import { useEffect, useRef } from "react";
import mount from "./script.js";

export default function MorseLampCopy({ value, msg = "OK", unit = 130, label = "Secret key", onCopied, onReceived }) {
  const ref = useRef(null);
  const cbs = useRef({ onCopied, onReceived }); cbs.current = { onCopied, onReceived };
  useEffect(() => {
    const cleanup = mount(ref.current);
    const host = ref.current.querySelector(".ma-morse-lamp-copy");
    const c = (e) => cbs.current.onCopied && cbs.current.onCopied(e.detail), r = (e) => cbs.current.onReceived && cbs.current.onReceived(e.detail);
    host.addEventListener("mc:copied", c); host.addEventListener("mc:received", r);
    return () => { host.removeEventListener("mc:copied", c); host.removeEventListener("mc:received", r); cleanup(); };
  }, [value, msg, unit]);
  return (
    <div ref={ref}>
      <div className="ma-morse-lamp-copy ma-scene" data-msg={msg} data-unit={unit} data-value={value}>
        <span data-mc-hint hidden />
        <div className="mc-wrap">
          <div className="mc-copy">
            <p className="mc-eyebrow">{label}</p>
            <div className="mc-field">
              <code className="mc-val" data-mc-val>{value}</code>
              <button type="button" className="mc-btn" data-mc-copy><span data-mc-copy-t>Copy</span></button>
            </div>
            <div className="mc-rx">
              <div className="mc-rx-h"><span>Receiver</span><span data-mc-wpm>— wpm</span></div>
              <div className="mc-tape" aria-hidden="true" data-mc-tape />
              <p className="mc-text" data-mc-text><span className="mc-ph">waiting for light…</span></p>
            </div>
          </div>
          <div className="mc-stage">
            <div className="mc-beam" aria-hidden="true" />
            <button type="button" className="mc-lamp" data-mc-lamp aria-label="Signal lamp. Hold to key Morse.">
              <span className="mc-hood" aria-hidden="true" />
              <span className="mc-lens" aria-hidden="true">
                <span className="mc-glow" />
                <span className="mc-slats">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</span>
                <span className="mc-glass" />
              </span>
              <span className="mc-grip" aria-hidden="true" />
            </button>
          </div>
        </div>
        <p className="mc-sr" aria-live="polite" data-mc-live />
      </div>
    </div>
  );
}
