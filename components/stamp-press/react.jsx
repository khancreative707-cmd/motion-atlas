// React: <StampPress rows={[...]} /> — wraps the vanilla module (copy script.js as stamp-press.js and js/core.js as core.js,
// then change its import to "./core.js"). Same class names, so style.css works unchanged.
import { useEffect, useRef } from "react";
import mountStampPress from "./stamp-press.js";

const DEFAULT_ROWS = ["Invoice #2231 · Northwind", "Homepage copy, v7", "Leave · Priya, 3 days", "Deploy 4.2 to prod"];

export function StampPress({ rows = DEFAULT_ROWS, die = "approved" }) {
  const ref = useRef(null);
  useEffect(() => mountStampPress(ref.current), [rows.length, die]);
  return (
    <div ref={ref}>
      <div className="ma-stamp-press ma-scene" data-die={die}>
        <div className="ma-scene-meta tl" aria-hidden="true"><span className="ma-index">003 / 018</span><span className="ma-label">Atlas original · rubber stamp</span></div>
        <div className="ma-scene-meta tr" aria-hidden="true"><span className="sp-live" /><span className="ma-label" data-sp-read>pad 100% · 0 stamped</span></div>
        <div className="sp-wrap">
          <div className="sp-desk">
            <article className="sp-receipt" aria-label="Approvals receipt">
              <header className="sp-rhead"><span>Atlas &amp; Co. — sign-offs</span><button type="button" className="sp-tear" data-sp-tear>Tear off ↺</button></header>
              <h4 className="sp-rtitle">Things waiting on <em>you</em></h4>
              <ol className="sp-rows" aria-live="polite">
                {rows.map((r, i) => (
                  <li key={i} data-sp-row><span className="sp-idx">{String(i + 1).padStart(3, "0")}</span><span className="sp-what">{r}</span><span className="sp-lead" /><span className="sp-state">pending</span></li>
                ))}
              </ol>
              <footer className="sp-rfoot"><span>Signed</span><span className="sp-lead" /><span data-sp-total>0 / {rows.length}</span></footer>
              <canvas className="sp-ink" aria-hidden="true" />
            </article>
          </div>
          <div className="sp-console">
            <p className="sp-eyebrow">Confirm — Fig. 03</p>
            <h3 className="sp-title">Approve with <em>conviction</em>.</h3>
            <p className="sp-lede">Hold to load the rubber: longer means darker. Press off-centre and the impression leans that way.</p>
            <div className="sp-seg" role="group" aria-label="Stamp die">
              {["approved", "paid", "done"].map((d) => <button key={d} type="button" data-die={d} aria-pressed={d === die}>{d}</button>)}
            </div>
            <div className="sp-press">
              <button type="button" className="sp-stamp" data-sp-stamp aria-label="Stamp: approve the next item. Hold longer for a darker impression.">
                <svg className="sp-meter" viewBox="0 0 100 100" aria-hidden="true"><circle className="sp-meter-track" cx="50" cy="50" r="47" /><circle className="sp-meter-fill" cx="50" cy="50" r="47" pathLength="100" /></svg>
                <span className="sp-shadow" aria-hidden="true" />
                <span className="sp-body" aria-hidden="true">
                  <span className="sp-knob" />
                  <span className="sp-cap"><span className="sp-cap-word" data-sp-word>Approve</span><span className="sp-cap-sub">hold · release</span></span>
                </span>
              </button>
              <div className="sp-gauge" aria-hidden="true">
                <span className="ma-label">Density</span><span className="sp-dens" data-sp-dens>—</span><span className="ma-label sp-gauge-sub" data-sp-lean>lean 0°</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
