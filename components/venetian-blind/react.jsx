// <VenetianBlind onChange={({ index, title }) => setPic(index)} />
// Same markup + class names as demo.html so style.css works unchanged. The spring chain is the vanilla mount() from
// script.js (copy it next to this file as ./venetian-blind.js); it builds the slats and buttons and fires `vb:change`.
import { useEffect, useRef } from "react";
import mountBlind from "./venetian-blind.js";

export function VenetianBlind({ onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountBlind(el);
    const host = el.querySelector(".ma-venetian-blind");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("vb:change", fn);
    return () => { host.removeEventListener("vb:change", fn); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-venetian-blind ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 36<span className="vb-long"> — Venetian blind gallery</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-vb-index>01 / 04</span></div>
        <div className="vb-wrap">
          <div className="vb-window" data-vb-window role="group" aria-roledescription="gallery" aria-label="Pictures on a blind" tabIndex={0}>
            <div className="vb-slats" data-vb-slats />
          </div>
          <button type="button" className="vb-cord" data-vb-cord aria-label="Pull the cord for the next picture"><i /><b /></button>
        </div>
        <div className="vb-row">
          <div className="vb-dots" data-vb-dots role="group" aria-label="Pictures" />
          <p className="vb-cap" data-vb-cap aria-live="polite" />
        </div>
      </div>
    </div>
  );
}
