// <TypewriterCarriage name="message" cols={42} onChange={(v) => setDraft(v)} onSubmit={(v) => send(v)} />
// Same markup + class names as demo.html so style.css works unchanged. The carriage, typebar, bell and feed physics are
// the vanilla mount() from script.js (copy it next to this file as ./typewriter-carriage.js). The inner <textarea> is
// the real, uncontrolled form control: it submits with any parent <form> logic you wire to onSubmit.
import { useEffect, useId, useRef } from "react";
import mountTypewriter from "./typewriter-carriage.js";

export function TypewriterCarriage({ name = "message", cols = 42, maxLength = 600, intro = "dear atlas,\n", label = "Message", title = "Write it", aside = "down.", onChange, onSubmit }) {
  const ref = useRef(null);
  const cbs = useRef({ onChange, onSubmit });
  cbs.current = { onChange, onSubmit };
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountTypewriter(el);
    const host = el.querySelector(".ma-typewriter-carriage");
    const onIn = (e) => cbs.current.onChange?.(e.detail.value);
    const onSub = (e) => cbs.current.onSubmit?.(e.detail.value);
    host.addEventListener("tc:input", onIn);
    host.addEventListener("tc:submit", onSub);
    return () => { host.removeEventListener("tc:input", onIn); host.removeEventListener("tc:submit", onSub); cleanup(); };
  }, [cols, intro]);
  return (
    <div ref={ref}>
      <div className="ma-typewriter-carriage ma-scene" data-cols={cols} data-intro={intro}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 26<span className="tc-long"> — Typewriter carriage</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-tc-meta>col 00 · line 01</span></div>
        <form className="tc-card" data-tc-form noValidate>
          <div className="tc-head">
            <div>
              <p className="tc-eyebrow">Contact · message</p>
              <h3 className="tc-big">{title} <em>{aside}</em></h3>
            </div>
            <button type="button" className="tc-sound" role="switch" aria-checked="false" data-tc-sound>
              <span className="tc-sound-dot" aria-hidden="true" /><span data-tc-sound-label>Sound off</span>
            </button>
          </div>
          <div className="tc-window" data-tc-window>
            <div className="tc-carriage" data-tc-carriage>
              <div className="tc-paper" data-tc-paper>
                <div className="tc-lines" data-tc-lines aria-hidden="true" />
                <div className="tc-ghosts" data-tc-ghosts aria-hidden="true" />
                <p className="tc-hint" aria-hidden="true">tap the paper, start typing</p>
              </div>
              <div className="tc-platen" aria-hidden="true"><span className="tc-knob tc-knob-l" /><span className="tc-knob tc-knob-r" /></div>
              <span className="tc-lever" data-tc-lever aria-hidden="true"><i /></span>
            </div>
            <div className="tc-deck" aria-hidden="true" />
            <svg className="tc-fan" viewBox="-100 -100 200 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false"><g data-tc-fan /></svg>
            <span className="tc-bar" aria-hidden="true"><b /></span>
            <div className="tc-guide" aria-hidden="true"><span className="tc-tab tc-tab-l" /><span className="tc-ribbon" /><span className="tc-tab tc-tab-r" /><span className="tc-point" /></div>
            <span className="tc-bell" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>
            </span>
            <label className="tc-sr" htmlFor={id}>{label}</label>
            <textarea className="tc-input" id={id} name={name} maxLength={maxLength} rows={4} spellCheck={false} autoComplete="off" aria-describedby={id + "-count"} />
          </div>
          <div className="tc-controls">
            <button type="button" className="tc-return" data-tc-return><span aria-hidden="true">⏎</span> Return</button>
            <span className="tc-count" id={id + "-count"} data-tc-count>000 / {maxLength} characters</span>
            <button type="submit" className="tc-send">Send letter</button>
          </div>
          <div className="tc-caption">
            <span className="tc-cap"><b>{label}</b> · <i>a carbon copy, minus the carbon</i></span>
            <span className="ma-label tc-keys">type · ⏎ · ⌫</span>
          </div>
          <p className="tc-sr" aria-live="polite" data-tc-live />
        </form>
      </div>
    </div>
  );
}
