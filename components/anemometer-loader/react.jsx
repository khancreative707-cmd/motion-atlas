// <AnemometerLoader total={148.6} mbps={liveThroughput} done={bytesDone / 1e6} onDone={() => toast("Uploaded")} />
// Same markup + class names as demo.html so style.css works unchanged. The cup aerodynamics and the rotor-derived
// reading are the vanilla mount() from script.js (copy it next to this file as ./anemometer-loader.js).
// Pass `mbps` (and `done`) to drive it from a real upload; leave them out for the simulated network.
import { useEffect, useRef } from "react";
import mountAnemometer from "./anemometer-loader.js";

export function AnemometerLoader({ total = 148.6, net = "wifi", mbps, done, onDone }) {
  const ref = useRef(null);
  const cb = useRef(onDone);
  cb.current = onDone;
  const api = () => ref.current?.querySelector(".ma-anemometer-loader")?.__an;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountAnemometer(el);
    const host = el.querySelector(".ma-anemometer-loader");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("an:done", h);
    return () => { host.removeEventListener("an:done", h); cleanup(); };
  }, [total, net]);
  useEffect(() => { if (mbps !== undefined) api()?.feed(mbps); }, [mbps]);
  useEffect(() => { if (done !== undefined) api()?.progress(done, total); }, [done, total]);
  const nets = [["3g", "3G"], ["4g", "4G"], ["wifi", "Wi-Fi"]];
  return (
    <div ref={ref}>
      <div className="ma-anemometer-loader ma-scene" data-an-loader data-total={total} data-net={net}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 208<span className="an-long"> — Anemometer loader</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-an-readout>0.0 MB/s · calm</span></div>
        <div className="an-card">
          <div className="an-rig">
            <svg className="an-svg" viewBox="0 0 360 300" role="button" tabIndex={0} aria-label="Anemometer. Press to blow a gust" data-an-svg>
              <defs data-an-defs />
              <g data-an-streaks className="an-streaks" />
              <rect className="an-mast" x="175" y="128" width="10" height="160" rx="3" />
              <rect className="an-mast-hl" x="177" y="128" width="2.4" height="160" rx="1.2" />
              <ellipse className="an-orbit" data-an-orbit cx="180" cy="120" rx="112" ry="34" />
              <g data-an-back />
              <ellipse className="an-hub" cx="180" cy="120" rx="15" ry="9" />
              <path className="an-hubcap" d="M166 118 Q180 96 194 118 Z" />
              <g data-an-front />
            </svg>
          </div>
          <div className="an-side">
            <p className="an-eyebrow">Uploading · 24 raw photos</p>
            <p className="an-big"><span data-an-speed>0.0</span><small>MB/s</small></p>
            <p className="an-beau"><em data-an-beau>calm</em><span data-an-force>force 0</span></p>
            <div className="an-prog" role="progressbar" aria-label="Upload" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} data-an-prog><i data-an-bar /></div>
            <p className="an-nums"><span data-an-done>0.0 of {total} MB</span><span data-an-eta>—</span></p>
            <div className="an-row">
              <div className="an-net" role="radiogroup" aria-label="Network">
                {nets.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={k === net} tabIndex={k === net ? 0 : -1} data-an-net={k}>{l}</button>)}
              </div>
              <button type="button" className="an-btn" data-an-toggle aria-pressed="false">Pause</button>
            </div>
            <div className="an-caption">
              <span className="an-cap"><b>Upload</b> · <i>it reads the wind, it doesn't make it</i></span>
              <span className="ma-label an-keys">swipe to gust</span>
            </div>
          </div>
          <p className="an-sr" aria-live="polite" data-an-live />
        </div>
      </div>
    </div>
  );
}
