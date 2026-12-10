// <DepartureBoard interval={6500} rows={[{ time: "14:05", dest: "Mysuru", gate: "1", status: "Boarding" }]} />
// Same markup + class names as demo.html so style.css works unchanged. The per-cell motors, falling flaps and the
// canvas renderer are the vanilla mount() from script.js (copy it next to this file as ./departure-board-flap.js).
// Passing `rows` pushes them onto the board with __df.setRows, which flips only the cells that change.
import { useEffect, useRef } from "react";
import mountDepartureBoard from "./departure-board-flap.js";

export function DepartureBoard({ interval = 6500, rows }) {
  const ref = useRef(null);
  useEffect(() => mountDepartureBoard(ref.current), [interval]);
  useEffect(() => { if (rows) ref.current?.querySelector(".ma-departure-board-flap")?.__df?.setRows(rows); }, [rows]);
  return (
    <div ref={ref}>
      <div className="ma-departure-board-flap ma-scene" data-df data-interval={interval}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 522<span className="df-long"> — Departure board</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-df-readout>board · idle</span></div>
        <div className="df-card">
          <div className="df-head">
            <div><p className="df-eyebrow">Tumkur junction · live</p><h3 className="df-title">Departures, <em>roughly.</em></h3></div>
            <p className="df-clock"><span className="df-dot" aria-hidden="true" /><span data-df-clock>14:02</span></p>
          </div>
          <div className="df-board" data-df-board><div className="df-cols" aria-hidden="true" data-df-cols /><canvas className="df-canvas" data-df-canvas aria-hidden="true" /></div>
          <table className="df-sr" data-df-table><caption>Departures</caption><thead><tr><th>Time</th><th>Destination</th><th>Gate</th><th>Status</th></tr></thead><tbody /></table>
          <form className="df-form" data-df-form>
            <label className="df-field"><span className="df-lbl">Add a departure</span><input data-df-input type="text" maxLength={11} placeholder="e.g. Mangaluru" autoComplete="off" spellCheck={false} /></label>
            <button type="submit" className="df-btn df-add">Post it</button>
            <button type="button" className="df-btn df-hold" data-df-hold aria-pressed="false">Hold board</button>
          </form>
          <div className="df-caption"><span className="df-cap"><b>Board</b> · <i>every letter walks the long way round</i></span><span className="ma-label" data-df-meta>6 rows · 0 flaps</span></div>
          <p className="df-sr" aria-live="polite" data-df-live />
        </div>
      </div>
    </div>
  );
}
