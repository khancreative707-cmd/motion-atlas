// <LibraryCard onStamp={({ due }) => api.renew(due)} />
// Same markup + class names as demo.html so style.css works unchanged. The pocket friction, stamper and ink
// impressions are the vanilla mount() from script.js (copy it next to this file as ./library-card.js; edit its
// HISTORY array for earlier loans). It owns its loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountLibraryCard from "./library-card.js";

export function LibraryCard({ callNo = "791.43 LON", title = "The Long Take", sub = "a history of slow cinema · c.2", onStamp }) {
  const ref = useRef(null);
  const cb = useRef(onStamp);
  cb.current = onStamp;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountLibraryCard(el);
    const h = (e) => cb.current?.(e.detail);
    el.addEventListener("lc:stamp", h);
    return () => { el.removeEventListener("lc:stamp", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-library-card ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 245<span className="lc-long"> — Library card</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-lc-readout>in pocket</span></div>
        <div className="lc-card">
          <div className="lc-side">
            <p className="lc-eyebrow">Loans · {callNo}</p>
            <h3 className="lc-title">Every borrow <em>leaves a mark.</em></h3>
            <p className="lc-lede">Slide the card out of its pocket and stamp a due date. The history is the receipt: six people had this before you.</p>
            <dl className="lc-due"><dt className="ma-label">Due back</dt><dd data-lc-due>not borrowed</dd></dl>
            <div className="lc-actions">
              <button type="button" className="lc-btn lc-btn-main" data-lc-stamp>Stamp due date</button>
              <button type="button" className="lc-btn" data-lc-tuck>Tuck back</button>
            </div>
          </div>
          <div className="lc-desk" data-lc-desk>
            <div className="lc-cover" aria-hidden="true"><span className="lc-cover-label">Property of the Atlas library</span></div>
            <div className="lc-libcard" role="slider" tabIndex={0} aria-label="Book card. Pull it out of the pocket." aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-valuetext="In the pocket" data-lc-libcard>
              <div className="lc-lc-head"><span className="lc-lc-no">{callNo}</span><p className="lc-lc-title">{title}</p><span className="lc-lc-sub">{sub}</span></div>
              <div className="lc-grid" aria-hidden="true"><span className="lc-gh">Date due</span><span className="lc-gh">Borrower</span></div>
              <canvas className="lc-ink" aria-hidden="true" />
            </div>
            <div className="lc-pocket" aria-hidden="true">
              <span className="lc-pocket-t">Date due</span>
              <span className="lc-pocket-r">Please return on or before the last date stamped. A fine of 0.10 per day.</span>
            </div>
            <div className="lc-stamper" aria-hidden="true"><span className="lc-st-shadow" /><span className="lc-st-body"><span className="lc-st-knob" /></span></div>
          </div>
          <div className="lc-caption">
            <span className="lc-cap"><b>Book card</b> · <i>the original audit log</i></span>
            <span className="ma-label lc-keys">pull the card · enter</span>
          </div>
          <p className="lc-sr" aria-live="polite" data-lc-live />
        </div>
      </div>
    </div>
  );
}
