// <KeyholePeek onPeek={({ peeking }) => peeking && track("peek")} />
// Same markup + class names as demo.html so style.css works unchanged. The cover pendulum and lean-in parallax are the
// vanilla mount() from script.js (copy it next to this file as ./keyhole-peek.js, with ../../js/core.js as ./core.js);
// it draws the door SVG and fires `kh:peek` on the host.
import { useEffect, useRef } from "react";
import mountKeyhole from "./keyhole-peek.js";

export function KeyholePeek({ onPeek }) {
  const ref = useRef(null);
  const cb = useRef(onPeek);
  cb.current = onPeek;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountKeyhole(el);
    const host = el.querySelector(".ma-keyhole-peek");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("kh:peek", fn);
    return () => { host.removeEventListener("kh:peek", fn); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-keyhole-peek ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 610<span className="kh-long"> — Keyhole peek</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-kh-meta>cover down · eye 0 cm</span></div>
        <div className="kh-card">
          <div className="kh-side">
            <p className="kh-eyebrow">Members’ room · no. 7</p>
            <h3 className="kh-title">Peek first. <em>Knock later.</em></h3>
            <p className="kh-lede">Behind this door: a quiet hall, long tables, the good light. Have a look before you ask for a key.</p>
            <ul className="kh-list">
              <li><span>Inside now</span><b>3 people</b></li>
              <li><span>Open</span><b>07:00 – 22:00</b></li>
              <li><span>Membership</span><b>€ 24 / month</b></li>
            </ul>
            <div className="kh-actions">
              <button type="button" className="kh-key">Get a key</button>
              <button type="button" className="kh-cover-btn" data-kh-coverbtn>Swing the cover</button>
            </div>
          </div>
          <div className="kh-door" data-kh-door>
            <svg viewBox="-300 -330 600 660" preserveAspectRatio="xMidYMid slice" data-kh-svg aria-hidden="true" />
            <button type="button" className="kh-hole" data-kh-hole aria-label="Hold to peek through the keyhole" />
            <span className="kh-hint ma-label" data-kh-hint>hold to lean in</span>
          </div>
          <div className="kh-caption">
            <span className="kh-cap"><b>Keyhole</b> · <i>curiosity, with manners</i></span>
            <span className="ma-label kh-keys">flick the cover · hold the hole</span>
          </div>
          <p className="kh-sr" aria-live="polite" data-kh-live />
        </div>
      </div>
    </div>
  );
}
