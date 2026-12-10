// <EnvelopeOpen onOpen={() => track("invite_read")} onRsvp={({ going }) => api.rsvp(going)} />
// Same markup + class names as demo.html so style.css works unchanged. The flap, seal, pocket friction and landing
// are the vanilla mount() from script.js (copy it next to this file as ./envelope-open.js). It returns its cleanup.
import { useEffect, useRef } from "react";
import mountEnvelope from "./envelope-open.js";

export function EnvelopeOpen({ onOpen, onRsvp }) {
  const ref = useRef(null);
  const cbs = useRef({});
  cbs.current = { onOpen, onRsvp };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountEnvelope(el);
    const o = () => cbs.current.onOpen?.(), r = (e) => cbs.current.onRsvp?.(e.detail);
    el.addEventListener("eo:open", o); el.addEventListener("eo:rsvp", r);
    return () => { el.removeEventListener("eo:open", o); el.removeEventListener("eo:rsvp", r); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-envelope-open ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 246<span className="eo-long"> — Envelope open</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-eo-readout>sealed</span></div>
      
        <div className="eo-card">
          <div className="eo-head">
            <div>
              <p className="eo-eyebrow">Post · 1 new · from Khan</p>
              <h3 className="eo-title">Something came <em>in the post.</em></h3>
            </div>
            <button type="button" className="eo-btn" data-eo-next>Open it</button>
          </div>
      
          <div className="eo-table" data-eo-table>
            <div className="eo-env" role="slider" tabIndex={0} aria-label="Envelope. Lift the flap, then pull the letter out." aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-valuetext="Sealed" data-eo-env>
              <div className="eo-shadow" aria-hidden="true" />
              <div className="eo-back" aria-hidden="true" />
              <div className="eo-letter" data-eo-letter>
                <div className="eo-letter-in">
                  <span className="eo-l-eyebrow">You&apos;re invited</span>
                  <p className="eo-l-title">Dinner <em>at ours.</em></p>
                  <p className="eo-l-body">Saturday 19.12 · 20:00<br />flat 4b, the one with the plants</p>
                  <div className="eo-l-foot"><span className="eo-l-sig">— Khan</span><button type="button" className="eo-rsvp" tabIndex={-1} data-eo-rsvp>RSVP</button></div>
                </div>
              </div>
              <div className="eo-pocket" aria-hidden="true"><span className="eo-addr"><b>Mohamed F.</b><br />2nd Cross · Tumkur</span><span className="eo-post">Atlas<br />post</span><span className="eo-residue" /></div>
              <div className="eo-flap" aria-hidden="true" data-eo-flap>
                <span className="eo-flap-out"><span className="eo-seal"><i>K</i></span></span>
                <span className="eo-flap-in" />
                <span className="eo-flap-sh" />
              </div>
              <span className="eo-strain" aria-hidden="true" />
            </div>
          </div>
      
          <div className="eo-caption">
            <span className="eo-cap"><b>Envelope</b> · <i>the slowest notification, on purpose</i></span>
            <span className="ma-label eo-keys">lift the flap · pull the letter · enter</span>
          </div>
          <p className="eo-sr" aria-live="polite" data-eo-live />
        </div>
      </div>
    </div>
  );
}
