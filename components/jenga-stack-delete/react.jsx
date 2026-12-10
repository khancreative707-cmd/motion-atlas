// <JengaStackDelete onCommit={(items) => api.delete(items)} onCollapse={() => track("toppled")} ref={tower} />  then  tower.current.pull(4)
// Same markup + class names as demo.html so style.css works unchanged. Blocks, sway solver, tipping and the collapse are the
// vanilla mount() from script.js (copy it next to this file as ./jenga-stack-delete.js and edit FILES there).
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import mountJenga from "./jenga-stack-delete.js";

export const JengaStackDelete = forwardRef(function JengaStackDelete({ onCommit, onCollapse }, apiRef) {
  const ref = useRef(null);
  const cbs = useRef({ onCommit, onCollapse });
  cbs.current = { onCommit, onCollapse };
  const api = () => ref.current?.querySelector(".ma-jenga-stack-delete")?.__js;
  useImperativeHandle(apiRef, () => ({ pull: (i, fast) => api()?.pull(i, fast), commit: () => api()?.commit(), undo: () => api()?.undo() }), []);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountJenga(el);
    const host = el.querySelector(".ma-jenga-stack-delete");
    const c = (e) => cbs.current.onCommit?.(e.detail.items), f = (e) => cbs.current.onCollapse?.(e.detail);
    host.addEventListener("js:commit", c); host.addEventListener("js:collapse", f);
    return () => { host.removeEventListener("js:commit", c); host.removeEventListener("js:collapse", f); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-jenga-stack-delete ma-scene" data-js>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 643<span className="js-long"> — Jenga stack delete</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-js-meta>tower holding</span></div>
        <div className="js-card">
          <div className="js-side">
            <p className="js-eyebrow">Storage · camera roll</p>
            <h3 className="js-title">Clear some space. <em>Carefully.</em></h3>
            <p className="js-lede">Pull a block to mark it for deletion. The ones near the bottom carry everything above them.</p>
            <dl className="js-stats">
              <div><dt>marked</dt><dd data-js-count>0 files</dd></div>
              <div><dt>frees</dt><dd data-js-size>0 MB</dd></div>
              <div><dt>stability</dt><dd data-js-stab>solid</dd></div>
            </dl>
            <div className="js-actions">
              <button type="button" className="js-btn js-btn-main" data-js-commit disabled>Delete</button>
              <button type="button" className="js-btn" data-js-undo disabled>Put back</button>
            </div>
            <div className="js-caption">
              <span className="js-cap"><b>Stack delete</b> · <i>every file holds something up</i></span>
              <span className="ma-label">drag a block toward you</span>
            </div>
          </div>
          <div className="js-stage" data-js-stage>
            <div className="js-tower" data-js-tower role="group" aria-label="File tower. Arrow keys move between blocks, Enter pulls one out, Shift+Enter yanks it." />
            <span className="js-floor" aria-hidden="true" />
          </div>
          <p className="js-sr" aria-live="polite" data-js-live />
        </div>
      </div>
    </div>
  );
});
