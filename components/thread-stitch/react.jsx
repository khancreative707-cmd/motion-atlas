// React: <ThreadStitch steps={[...]} /> — wraps the vanilla module (copy script.js as thread-stitch.js and js/core.js as core.js,
// then change its import to "./core.js"). Same class names, so style.css works unchanged.
import { useEffect, useRef } from "react";
import mountThreadStitch from "./thread-stitch.js";

const DEFAULT_STEPS = [
  ["Create account", "done before coffee"],
  ["Shape your profile", "a face, a name"],
  ["Invite the team", "two's company"],
  ["Ship something", "the whole point"],
];

export function ThreadStitch({ steps = DEFAULT_STEPS, title = <>Setup, <em>sewn</em> in.</> }) {
  const ref = useRef(null);
  useEffect(() => mountThreadStitch(ref.current), [steps.length]);
  return (
    <div ref={ref}>
      <div className="ma-thread-stitch ma-scene">
        <div className="ma-scene-meta tl" aria-hidden="true"><span className="ma-index">002 / 018</span><span className="ma-label">Atlas original · sewn reveal</span></div>
        <div className="ma-scene-meta tr" aria-hidden="true"><span className="ts-live" /><span className="ma-label" data-ts-read>00 / 04 sewn</span></div>
        <div className="ts-wrap">
          <div className="ts-intro">
            <p className="ts-eyebrow">Onboarding — Fig. 02</p>
            <h3 className="ts-title">{title}</h3>
            <p className="ts-lede">Each finished step gets stitched to the last. Changed your mind? Pull the loose thread and it unpicks, one stitch at a time.</p>
            <div className="ts-actions">
              <button type="button" className="ts-next" data-ts-next><span data-ts-next-label>Stitch next step</span>
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>
              </button>
              <span className="ts-hint ma-label"><span className="ts-hint-fine">or drag the thread end</span><span className="ts-hint-touch">or pull the thread end</span></span>
            </div>
          </div>
          <div className="ts-patch">
            <svg className="ts-svg" aria-hidden="true">
              <path className="ts-chalk" /><path className="ts-holes" />
              <g className="ts-sewn"><path className="ts-st-shadow" /><path className="ts-st" /><path className="ts-st-hi" /></g>
              <path className="ts-loose" />
              <circle className="ts-knot" r="4.2" cx="-20" cy="-20" />
              <g className="ts-rope"><path className="ts-rope-shadow" /><path className="ts-rope-main" /></g>
              <g className="ts-needle" transform="translate(-100 -100)">
                <path className="ts-needle-shadow" d="M0 0 L-64 -2.6 Q-69 0 -64 2.6 Z" transform="translate(2.5 3.5)" />
                <path className="ts-needle-body" d="M0 0 L-64 -2.6 Q-69 0 -64 2.6 Z" />
                <path className="ts-needle-eye" d="M-63 0 L-54 0" />
                <path className="ts-needle-glint" d="M-46 -1.1 L-8 -0.3" />
              </g>
            </svg>
            <ol className="ts-steps">
              {steps.map(([title, aside], i) => (
                <li key={i} data-ts-step><span className="ts-num">{String(i + 1).padStart(2, "0")}</span><span className="ts-txt"><b>{title}</b><i>{aside}</i></span></li>
              ))}
            </ol>
            <button type="button" className="ts-tail" aria-label="Pull the thread: unpick the last step" />
            <p className="ts-big" aria-hidden="true"><span data-ts-big>00</span><small>/04</small></p>
      <p className="ts-tag" aria-hidden="true"><span>Linen · 12 oz</span><span data-ts-tension>slack</span></p>
          </div>
        </div>
      </div>
    </div>
  );
}
