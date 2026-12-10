// <BalloonUpload progress={uploadFraction} onDone={() => {}} onCancel={() => abort()} />
// Same markup + class names as demo.html so style.css works unchanged. Burner pilot loop, buoyancy and basket swing
// are the vanilla mount() from script.js (copy it next to this file as ./hot-air-balloon-upload.js). Pass `progress`
// (0..1) from your real upload; leave it undefined to keep the built-in simulation.
import { useEffect, useRef } from "react";
import mountBalloon from "./hot-air-balloon-upload.js";

export function BalloonUpload({ progress, speed = 1.4, onDone, onCancel }) {
  const ref = useRef(null);
  const cbs = useRef({ onDone, onCancel });
  cbs.current = { onDone, onCancel };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountBalloon(el);
    const host = el.querySelector(".ma-hot-air-balloon-upload");
    const a = () => cbs.current.onDone?.(), b = () => cbs.current.onCancel?.();
    host.addEventListener("hb:done", a); host.addEventListener("hb:cancel", b);
    return () => { host.removeEventListener("hb:done", a); host.removeEventListener("hb:cancel", b); cleanup(); };
  }, [speed]);
  useEffect(() => { if (progress != null) ref.current?.querySelector(".ma-hot-air-balloon-upload")?.__hb?.progress(progress); }, [progress]);
  return (
    <div ref={ref}>
      <div className="ma-hot-air-balloon-upload ma-scene" data-hb data-speed={speed}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 529<span className="hb-long"> — Balloon upload</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-hb-readout>on the field · cold</span></div>
        <div className="hb-card">
          <div className="hb-sky" data-hb-sky>
            <span className="hb-cloud c1" data-hb-cloud /><span className="hb-cloud c2" data-hb-cloud /><span className="hb-cloud c3" data-hb-cloud />
            <i className="hb-ground" data-img="dunes" />
            <div className="hb-scale" aria-hidden="true">{[1, 0.75, 0.5, 0.25, 0].map((v) => <span key={v} style={{ "--p": v }}>{v * 100}</span>)}<i className="hb-scale-fill" data-hb-fill /></div>
            <span className="hb-deck" aria-hidden="true">cloud deck · done</span>
            <svg className="hb-svg" viewBox="0 0 200 300" data-hb-svg aria-hidden="true">
              <g data-hb-balloon>
                <g data-hb-envelope className="hb-envelope">
                  <path className="hb-env" d="M100 8 C142 8 164 40 164 76 C164 112 138 136 122 156 L78 156 C62 136 36 112 36 76 C36 40 58 8 100 8 Z" />
                  <path className="hb-gore" d="M100 8 C82 30 76 70 84 156 M100 8 C118 30 124 70 116 156 M100 8 C60 34 52 92 72 150 M100 8 C140 34 148 92 128 150" />
                  <path className="hb-band" d="M44 104 C70 116 130 116 156 104 L150 118 C126 128 74 128 50 118 Z" />
                  <path className="hb-glow" data-hb-glow d="M78 156 C70 140 74 120 100 112 C126 120 130 140 122 156 Z" />
                </g>
                <path className="hb-flame" data-hb-flame d="M100 168 C94 160 96 152 100 144 C104 152 106 160 100 168 Z" />
                <g data-hb-basket className="hb-basketg">
                  <path className="hb-rope" d="M80 156 L90 176 M120 156 L110 176 M92 156 L94 176 M108 156 L106 176" />
                  <rect className="hb-burner" x="94" y="168" width="12" height="6" rx="2" />
                  <rect className="hb-basket" x="86" y="176" width="28" height="20" rx="4" />
                  <path className="hb-weave" d="M86 182 H114 M86 188 H114" />
                </g>
              </g>
            </svg>
          </div>
          <div className="hb-side">
            <p className="hb-eyebrow">Portfolio · upload</p>
            <h3 className="hb-title">Up, up and <em>uploaded.</em></h3>
            <div className="hb-pick">
              <label className="hb-btn hb-primary"><input type="file" multiple data-hb-file className="hb-file" />Choose files</label>
              <button type="button" className="hb-btn" data-hb-sample>Try sample</button>
              <button type="button" className="hb-btn hb-cancel" data-hb-cancel disabled>Pull rip panel</button>
            </div>
            <div className="hb-prog"><progress max="100" value="0" data-hb-progress aria-label="Upload progress" /><b data-hb-pct>0%</b><span className="ma-label" data-hb-rate>idle</span></div>
            <ul className="hb-files" data-hb-files><li className="is-empty">nothing on board yet</li></ul>
            <div className="hb-caption"><span className="hb-cap"><b>Upload</b> · <i>it rises on heat, not on promises</i></span><span className="ma-label" data-hb-meta>burner · off</span></div>
          </div>
          <p className="hb-sr" aria-live="polite" data-hb-live />
        </div>
      </div>
    </div>
  );
}
