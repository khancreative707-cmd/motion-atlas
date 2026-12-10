// <DiceRollPicker onResult={({ index, label }) => setPresenter(label)} ref={die} />   then  die.current.roll()
// Same markup + class names as demo.html so style.css works unchanged. The rigid-body solver and the CSS 3D cube are the
// vanilla mount() from script.js (copy it next to this file as ./dice-roll-picker.js and edit FACES there).
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import mountDice from "./dice-roll-picker.js";

export const DiceRollPicker = forwardRef(function DiceRollPicker({ onResult }, apiRef) {
  const ref = useRef(null);
  const cb = useRef(onResult);
  cb.current = onResult;
  useImperativeHandle(apiRef, () => ({ roll: () => ref.current?.querySelector(".ma-dice-roll-picker")?.__dr?.roll() }), []);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountDice(el);
    const host = el.querySelector(".ma-dice-roll-picker");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("dr:result", h);
    return () => { host.removeEventListener("dr:result", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-dice-roll-picker ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 644<span className="dr-long"> — Dice roll picker</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-dr-meta>at rest</span></div>
        <div className="dr-card">
          <div className="dr-side">
            <p className="dr-eyebrow">Stand-up · Thursday</p>
            <h3 className="dr-title">Who presents? <em>Let it tumble.</em></h3>
            <div className="dr-result" data-dr-result>
              <p className="dr-kicker ma-label" data-dr-kicker>throw the die</p>
              <p className="dr-pick" data-dr-pick>—</p>
            </div>
            <ol className="dr-history" data-dr-history aria-label="Recent picks" />
            <div className="dr-actions">
              <button type="button" className="dr-roll" data-dr-roll>Roll</button>
              <span className="ma-label dr-keys">or flick the die · R</span>
            </div>
            <div className="dr-caption">
              <span className="dr-cap"><b>Dice picker</b> · <i>fair, because physics</i></span>
              <span className="ma-label" data-dr-count>0 rolls</span>
            </div>
          </div>
          <div className="dr-tray" data-dr-tray role="button" tabIndex={0} aria-label="Dice tray. Press to roll, or flick the die.">
            <div className="dr-scene" data-dr-scene>
              <div className="dr-floor" aria-hidden="true" />
              <div className="dr-shadow" data-dr-shadow aria-hidden="true" />
              <div className="dr-die" data-dr-die aria-hidden="true" />
            </div>
          </div>
          <p className="dr-sr" aria-live="polite" data-dr-live />
        </div>
      </div>
    </div>
  );
});
