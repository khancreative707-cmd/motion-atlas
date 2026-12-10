// <TuningFork items={[{ who: "Priya", what: "reviewed your pull request", when: "2m" }]} />
// Same markup + class names as demo.html so style.css works unchanged. The tine physics are the vanilla mount()
// from script.js (copy it next to this file as ./tuning-fork.js); it counts heard rows itself and sets .is-heard.
import { useEffect, useRef } from "react";
import mountTuningFork from "./tuning-fork.js";

const DEFAULT = [
  { who: "Priya", what: "reviewed your pull request", when: "2m" },
  { who: "Deploy", what: "production went green", when: "14m" },
  { who: "Billing", what: "invoice 1042 is ready", when: "1h" },
];

export function TuningFork({ items = DEFAULT }) {
  const ref = useRef(null);
  useEffect(() => mountTuningFork(ref.current), [items]);
  return (
    <div ref={ref}>
      <div className="ma-tuning-fork ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 37<span className="tf-long"> — Tuning-fork notification</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-tf-readout>A 440 Hz · at rest</span></div>
        <div className="tf-card">
          <div className="tf-head">
            <div>
              <p className="tf-eyebrow">Inbox · unheard</p>
              <p className="tf-big"><span data-tf-count>{items.length}</span> <em data-tf-state>waiting</em></p>
            </div>
            <button type="button" className="tf-btn" data-tf-reset>Replay</button>
          </div>
          <div className="tf-body">
            <div className="tf-stage" data-tf-stage>
              <svg className="tf-svg" viewBox="0 0 220 300" aria-hidden="true" focusable="false">
                <defs><linearGradient id="tf-steel" x1="0" x2="1"><stop offset="0" stopColor="#8f9490" /><stop offset=".45" stopColor="#e8ebe6" /><stop offset="1" stopColor="#7c817d" /></linearGradient></defs>
                <g data-tf-rings /><g className="tf-ghosts" data-tf-ghosts />
                <path className="tf-fork" data-tf-fork fill="url(#tf-steel)" />
                <rect className="tf-stem" x="103" y="196" width="14" height="86" rx="7" fill="url(#tf-steel)" />
                <circle className="tf-knob" cx="110" cy="286" r="9" fill="url(#tf-steel)" />
              </svg>
              <button type="button" className="tf-hit" data-tf-hit aria-label="Strike the tuning fork to hear the next notification" />
            </div>
            <ul className="tf-list" data-tf-list>
              {items.map((it) => (
                <li className="tf-item" data-tf-item key={it.who + it.when}>
                  <i className="tf-dot" /><span><b>{it.who}</b> · <em>{it.what}</em></span><time>{it.when}</time>
                </li>
              ))}
            </ul>
          </div>
          <div className="tf-caption">
            <span className="tf-cap"><b>Strike</b> · <i>it rings until it's heard</i></span>
            <span className="ma-label tf-keys">tap · pluck a tine · Space</span>
          </div>
          <p className="tf-sr" aria-live="polite" data-tf-live />
        </div>
      </div>
    </div>
  );
}
