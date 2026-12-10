// <PinballFlipperCTA auto={false} onPick={({ id, label }) => track(id)} ref={api} />   then  api.current.launch(0.9)
// Same markup + class names as demo.html so style.css works unchanged. Table physics, flippers, plunger and the CTA list
// come from the vanilla mount() in script.js (copy it next to this file as ./pinball-flipper-cta.js and edit TARGETS there).
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import mountPinball from "./pinball-flipper-cta.js";

export const PinballFlipperCTA = forwardRef(function PinballFlipperCTA({ auto = false, onPick }, apiRef) {
  const ref = useRef(null);
  const cb = useRef(onPick);
  cb.current = onPick;
  const api = () => ref.current?.querySelector(".ma-pinball-flipper-cta")?.__pb;
  useImperativeHandle(apiRef, () => ({ launch: (p) => api()?.launch(p), pick: (i) => api()?.pick(i) }), []);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountPinball(el);
    const host = el.querySelector(".ma-pinball-flipper-cta");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("pb:pick", h);
    return () => { host.removeEventListener("pb:pick", h); cleanup(); };
  }, [auto]);
  return (
    <div ref={ref}>
      <div className="ma-pinball-flipper-cta ma-scene" data-pb data-auto={String(auto)}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 640<span className="pb-long"> — Pinball flipper CTA</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-pb-meta>ball 1 · in the lane</span></div>
        <div className="pb-card">
          <div className="pb-side">
            <p className="pb-eyebrow">Onboarding · pick a door</p>
            <h3 className="pb-title">Three ways in. <em>Let the ball choose.</em></h3>
            <ul className="pb-list" data-pb-list aria-label="Ways to start" />
            <div className="pb-actions">
              <a className="pb-cta" data-pb-cta href="#start">Start free <span aria-hidden="true">→</span></a>
              <button type="button" className="pb-launch" data-pb-launch>Launch ball</button>
              <button type="button" className="pb-sound" data-pb-sound aria-pressed="false"><span className="pb-sound-dot" aria-hidden="true" /><span data-pb-sound-label>Sound off</span></button>
            </div>
            <div className="pb-caption">
              <span className="pb-cap"><b>Flipper CTA</b> · <i>tilt is not a strategy</i></span>
              <span className="ma-label pb-score" data-pb-score>score 000 000</span>
            </div>
          </div>
          <div className="pb-table">
            <canvas className="pb-canvas" data-pb-canvas tabIndex={0} role="group" aria-roledescription="pinball table"
              aria-label="Pinball table. Left arrow and right arrow hold the flippers, Space pulls and releases the plunger." />
            <p className="pb-hint ma-label" data-pb-hint>tap left · tap right · pull the lane</p>
          </div>
          <p className="pb-sr" aria-live="polite" data-pb-live />
        </div>
      </div>
    </div>
  );
});
