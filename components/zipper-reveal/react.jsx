// <ZipperReveal code="ATLAS-19-ZP" value={0.38} onOpen={() => track("invite_revealed")} />
// Same markup + class names as demo.html so style.css works unchanged. The cloth physics are the vanilla
// mount() from script.js (copy it next to this file as ./zipper-reveal.js); it owns the loop and returns its cleanup.
// Put any content in the lining via children; the default is an invite code with a copy button.
import { useEffect, useRef } from "react";
import mountZipperReveal from "./zipper-reveal.js";

export function ZipperReveal({ code = "ATLAS-19-ZP", value = 0.38, eyebrow = "Early access · invite 019", img = "silk", onOpen, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountZipperReveal(el);
    const pocket = el.querySelector("[data-zr-pocket]");
    const o = () => onOpen?.(), c = () => onClose?.();
    pocket.addEventListener("zr:open", o); pocket.addEventListener("zr:close", c);
    return () => { pocket.removeEventListener("zr:open", o); pocket.removeEventListener("zr:close", c); cleanup(); };
  }, [code, value]);
  const pct = Math.round(value * 100);
  return (
    <div ref={ref}>
      <div className="ma-zipper-reveal ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 19<span className="zr-long"> — Zipper reveal</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-zr-readout>{pct}% unzipped</span></div>
        <div className="zr-card">
          <div className="zr-head">
            <p className="zr-eyebrow">{eyebrow}</p>
            <h3 className="zr-title">Something's <em>tucked in here.</em></h3>
          </div>
          <div className="zr-pocket" data-zr-pocket data-value={value}>
            <div className="zr-fabric" aria-hidden="true"><span className="zr-stitch" /></div>
            <div className="zr-lining" aria-hidden="true">
              <img src={`/assets/img/${img}-sm.webp`} alt="" width="267" height="480" loading="lazy" decoding="async" />
              <div className="zr-inside">
                {children ?? (
                  <>
                    <span className="ma-label zr-in-label">Your invite code</span>
                    <span className="zr-code" data-zr-code>{code}</span>
                    <button type="button" className="zr-copy" tabIndex={-1} data-zr-copy>Copy code</button>
                  </>
                )}
              </div>
            </div>
            <svg className="zr-teeth" aria-hidden="true">
              <path className="zr-tape zr-tape-t" /><path className="zr-tape zr-tape-b" />
              <path className="zr-tooth zr-tooth-t" /><path className="zr-tooth zr-tooth-b" />
              <path className="zr-stop" />
            </svg>
            <div className="zr-slider" role="slider" tabIndex={0} aria-label="Unzip the pocket" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${pct}% unzipped`}>
              <span className="zr-body" aria-hidden="true" />
              <span className="zr-pull" aria-hidden="true"><span className="zr-pull-hole" /></span>
            </div>
          </div>
          <div className="zr-caption">
            <span className="zr-cap"><b>Invite</b> · <i>some things should take a pull</i></span>
            <span className="zr-actions">
              <span className="ma-label zr-keys">drag the tab · ← →</span>
              <button type="button" className="zr-zip" data-zr-zip>{value >= 0.5 ? "Zip it up" : "Unzip it"}</button>
            </span>
          </div>
          <p className="zr-sr" aria-live="polite" data-zr-live />
        </div>
      </div>
    </div>
  );
}
