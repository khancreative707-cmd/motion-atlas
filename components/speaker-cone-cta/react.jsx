// <SpeakerConeCta note={63} onJoin={({ email }) => api.waitlist(email)} />
// Same markup + class names as demo.html so style.css works unchanged. Cone modes, ballistic dust and the tap/hold cap
// are the vanilla mount() from script.js: copy it next to this file as ./speaker-cone-cta.js.
import { useEffect, useRef } from "react";
import mountCone from "./speaker-cone-cta.js";

export function SpeakerConeCta({ note = 63, onJoin }) {
  const ref = useRef(null);
  const cb = useRef(onJoin);
  cb.current = onJoin;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountCone(el);
    const host = el.querySelector(".ma-speaker-cone-cta");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("cone:join", h);
    return () => { host.removeEventListener("cone:join", h); cleanup(); };
  }, [note]);
  const notes = [40, 63, 100];
  return (
    <div ref={ref}>
      <div className="ma-speaker-cone-cta ma-scene" data-cone data-note={note}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 447<span className="sc-long"> — speaker cone cta</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sc-meta>driver idle</span></div>
        <div className="sc-card">
          <div className="sc-side">
            <p className="sc-eyebrow">Waitlist · drop 02<span className="sc-ep"> · 312 already in</span></p>
            <h3 className="sc-title">Hold the <em>bass</em>,<br />watch the dust</h3>
            <p className="sc-lede">A 12-inch driver with a pinch of dust on it. Hold the button to play a note, let go to listen to it settle.</p>
            <form className="sc-form" data-sc-form noValidate>
              <label className="sc-field"><span className="ma-label">Email</span><input type="email" className="sc-input" data-sc-email placeholder="you@studio.fm" autoComplete="email" required /></label>
            </form>
            <div className="sc-row">
              <div className="sc-notes" role="radiogroup" aria-label="Bass note" data-sc-notes>
                {notes.map((n) => <button key={n} type="button" role="radio" aria-checked={n === note} data-n={n}>{n} hz</button>)}
              </div>
              <button type="button" className="sc-sound" data-sc-sound aria-pressed="false"><span className="sc-sound-dot" aria-hidden="true" /><span data-sc-sound-label>Sound off</span></button>
            </div>
            <div className="sc-caption"><span className="sc-capt"><b>Join</b> · <i>the dust knows where the quiet is</i></span></div>
          </div>
          <div className="sc-stage" data-sc-stage>
            <canvas className="sc-canvas" data-sc-canvas aria-hidden="true" />
            <button type="button" className="sc-cap" data-sc-cap><span className="sc-cap-t" data-sc-cap-t>Join</span><small data-sc-cap-s>hold to play</small></button>
          </div>
          <p className="sc-sr" aria-live="polite" data-sc-live />
        </div>
      </div>
    </div>
  );
}
export default SpeakerConeCta;
