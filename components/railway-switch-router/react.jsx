// <RailwaySwitchRouter platform={0} onArrive={({ index }) => setTab(index)} />
// Same markup + class names as demo.html so style.css works unchanged. The yard, points machines, train and
// coupler physics are the vanilla mount() from script.js (copy it next to this file as ./railway-switch-router.js).
// rr:route fires when a tab is chosen, rr:arrive when the train is in and the panel has swapped.
import { useEffect, useRef } from "react";
import mountRailwaySwitchRouter from "./railway-switch-router.js";

const TABS = [
  { name: "Route", kicker: "Route · 11 h 40", lede: "Leaves after the last rain, arrives before the first light.", img: "night", rows: [["Depart", "22:10"], ["Arrive", "09:50"], ["Changes", "none"]] },
  { name: "Stops", kicker: "Stops · 6", lede: "Six stations, two of them awake.", img: "forest", rows: [["Arsikere", "00:35"], ["Hubballi", "04:12"], ["Hospet", "06:58"]] },
  { name: "Fares", kicker: "Fares · from ₹1,140", lede: "The sleeper costs less than the hotel you'd skip.", img: "dunes", rows: [["Seat", "₹1,140"], ["Sleeper", "₹1,960"], ["Cabin", "₹4,380"]] },
  { name: "Luggage", kicker: "Luggage · 2 bags", lede: "Bring the big bag. Nobody weighs anything at night.", img: "ocean", rows: [["Cabin bag", "free"], ["Hold bag", "25 kg"], ["Bicycle", "₹180"]] },
];

export function RailwaySwitchRouter({ platform = 0, tabs = TABS, onRoute, onArrive }) {
  const ref = useRef(null);
  const cbs = useRef({ onRoute, onArrive });
  cbs.current = { onRoute, onArrive };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountRailwaySwitchRouter(el);
    const host = el.querySelector(".ma-railway-switch-router");
    const a = (e) => cbs.current.onRoute?.(e.detail), b = (e) => cbs.current.onArrive?.(e.detail);
    host.addEventListener("rr:route", a); host.addEventListener("rr:arrive", b);
    return () => { host.removeEventListener("rr:route", a); host.removeEventListener("rr:arrive", b); cleanup(); };
  }, [platform]);
  return (
    <div ref={ref}>
      <div className="ma-railway-switch-router ma-scene" data-rr data-platform={platform}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 520<span className="rr-long"> — Railway switch router</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-rr-readout>route set</span></div>
        <div className="rr-card">
          <div className="rr-head">
            <div>
              <p className="rr-eyebrow">Night train · tumkur → the dunes</p>
              <h3 className="rr-title">Platform <span data-rr-num>{platform + 1}</span>, <em data-rr-name>{tabs[platform].name.toLowerCase()}</em></h3>
            </div>
            <p className="rr-status"><span className="rr-dot" aria-hidden="true" /><span data-rr-status>parked</span></p>
          </div>
          <div className="rr-yardwrap">
            <svg className="rr-yard" viewBox="0 0 900 300" data-rr-yard aria-hidden="true">
              <g data-rr-geo className="rr-geo" /><g data-rr-track /><g data-rr-routes /><g data-rr-train /><g data-rr-points /><g data-rr-hits />
            </svg>
          </div>
          <div className="rr-tabs" role="tablist" aria-label="Trip details" data-rr-tabs>
            {tabs.map((t, i) => (
              <button key={t.name} type="button" role="tab" className="rr-tab" data-i={i}><span className="rr-p">P{i + 1}</span>{t.name}</button>
            ))}
          </div>
          <div className="rr-panel" role="tabpanel" tabIndex={0} data-rr-panel>
            {tabs.map((t, i) => (
              <div key={t.name} className="rr-pane" data-pane={i} hidden={i !== platform}>
                <i className="rr-photo" data-img={t.img} />
                <div className="rr-copy">
                  <p className="rr-kicker">{t.kicker}</p><p className="rr-lede">{t.lede}</p>
                  <ul className="rr-rows">{t.rows.map(([k, v]) => <li key={k}><span>{k}</span><b>{v}</b></li>)}</ul>
                </div>
              </div>
            ))}
          </div>
          <div className="rr-caption">
            <span className="rr-cap"><b>Router</b> · <i>the points move before the page does</i></span>
            <span className="ma-label" data-rr-meta>4 platforms · 3 points</span>
          </div>
          <p className="rr-sr" aria-live="polite" data-rr-live />
        </div>
      </div>
    </div>
  );
}
