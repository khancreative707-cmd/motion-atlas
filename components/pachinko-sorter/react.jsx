// <PachinkoSorter onSorted={({ title, tag }) => setTag(title, tag)} onRetag={(d) => fixTag(d)} ref={board} />
//   then  board.current.drop([{ title: "Login loops", tag: "bug" }])
// Same markup + class names as demo.html so style.css works unchanged. Pins, magnets and ball physics are the vanilla mount()
// from script.js (copy it next to this file as ./pachinko-sorter.js and edit BINS there).
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import mountPachinko from "./pachinko-sorter.js";

export const PachinkoSorter = forwardRef(function PachinkoSorter({ onSorted, onRetag }, apiRef) {
  const ref = useRef(null);
  const cbs = useRef({ onSorted, onRetag });
  cbs.current = { onSorted, onRetag };
  const api = () => ref.current?.querySelector(".ma-pachinko-sorter")?.__ps;
  useImperativeHandle(apiRef, () => ({ drop: (items) => api()?.drop(items), empty: () => api()?.empty() }), []);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountPachinko(el);
    const host = el.querySelector(".ma-pachinko-sorter");
    const s = (e) => cbs.current.onSorted?.(e.detail), r = (e) => cbs.current.onRetag?.(e.detail);
    host.addEventListener("ps:sorted", s); host.addEventListener("ps:retag", r);
    return () => { host.removeEventListener("ps:sorted", s); host.removeEventListener("ps:retag", r); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-pachinko-sorter ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 646<span className="ps-long"> — Pachinko sorter</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ps-meta>0 sorted</span></div>
        <div className="ps-card">
          <div className="ps-side">
            <p className="ps-eyebrow">Support · triage</p>
            <h3 className="ps-title">Twelve new tickets. <em>Let them fall where they belong.</em></h3>
            <ul className="ps-bins" data-ps-bins aria-label="Bins" />
            <p className="ps-sub ma-label">recent · press to move bins</p>
            <ol className="ps-recent" data-ps-recent aria-label="Recent tickets" />
            <div className="ps-actions">
              <button type="button" className="ps-btn ps-btn-main" data-ps-drop>Drop inbox</button>
              <button type="button" className="ps-btn" data-ps-empty>Empty bins</button>
            </div>
            <div className="ps-caption">
              <span className="ps-cap"><b>Pachinko sorter</b> · <i>chaos, with opinions</i></span>
              <span className="ma-label">drag a ball to retag</span>
            </div>
          </div>
          <div className="ps-board"><canvas className="ps-canvas" data-ps-canvas aria-hidden="true" /></div>
          <p className="ps-sr" aria-live="polite" data-ps-live />
        </div>
      </div>
    </div>
  );
});
