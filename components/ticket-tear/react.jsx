// <TicketTear no={193} show="Night of the Long Takes" onCheckIn={({ no }) => api.checkIn(no)} />
// Same markup + class names as demo.html so style.css works unchanged. The tearing / flutter physics are the vanilla
// mount() from script.js (copy it next to this file as ./ticket-tear.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountTicketTear from "./ticket-tear.js";

export function TicketTear({ no = 193, venue = "Atlas Hall · Screen 2", date = "19.12.26", doors = "20:30", row = "F", seat = "12", onCheckIn }) {
  const ref = useRef(null);
  const cb = useRef(onCheckIn);
  cb.current = onCheckIn;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountTicketTear(el);
    const h = (e) => cb.current?.(e.detail);
    el.addEventListener("tt:checkin", h);
    return () => { el.removeEventListener("tt:checkin", h); cleanup(); };
  }, [no]);
  const n = String(no).padStart(4, "0");
  return (
    <div ref={ref}>
      <div className="ma-ticket-tear ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 240<span className="tt-long"> — Ticket tear</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-tt-readout>stub attached</span></div>
        <div className="tt-card">
          <div className="tt-head">
            <p className="tt-eyebrow">Checkout · order {n} · paid</p>
            <h3 className="tt-title">Tear here <em>to check in.</em></h3>
          </div>
          <div className="tt-bay">
            <div className="tt-ticket" data-tt-ticket data-no={no}>
              <div className="tt-mainwrap">
                <div className="tt-main">
                  <div className="tt-main-in">
                    <div className="tt-row1"><span className="tt-venue">{venue}</span><span className="tt-chip">1 × GA</span></div>
                    <p className="tt-show">Night of the <em>Long Takes</em></p>
                    <dl className="tt-facts">
                      <div><dt>Date</dt><dd>{date}</dd></div>
                      <div><dt>Doors</dt><dd>{doors}</dd></div>
                      <div><dt>Row</dt><dd>{row}</dd></div>
                      <div><dt>Seat</dt><dd>{seat}</dd></div>
                    </dl>
                  </div>
                  <span className="tt-perf-hint" aria-hidden="true">tear along the dots</span>
                  <div className="tt-stamp" aria-hidden="true"><span>Admitted</span><b data-tt-time>--:--</b></div>
                </div>
              </div>
              <canvas className="tt-stub" aria-hidden="true" />
              <div className="tt-hit" role="slider" tabIndex={0} aria-label="Tear off the ticket stub to check in" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-valuetext="Stub attached" />
            </div>
          </div>
          <div className="tt-caption">
            <span className="tt-cap"><b>Ticket</b> · <i>the one receipt you get to rip</i></span>
            <span className="tt-actions">
              <span className="ma-label tt-keys">pull the stub</span>
              <button type="button" className="tt-sound" role="switch" aria-checked="false" data-tt-sound><span className="tt-sound-dot" aria-hidden="true" /><span data-tt-sound-label>Sound off</span></button>
              <button type="button" className="tt-btn" data-tt-auto>Tear it for me</button>
            </span>
          </div>
          <p className="tt-sr" aria-live="polite" data-tt-live />
        </div>
      </div>
    </div>
  );
}
