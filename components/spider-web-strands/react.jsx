// <SpiderWebStrands /> — notification tray as a tensioned orb web with a spider that fetches arrivals.
// Same markup + class names as demo.html so style.css works. The verlet web + spider is the vanilla mount() from script.js
// (copy it next to this file as ./spider-web-strands.js). Wire your socket to the Ping button or export ping() from that file.
import { useEffect, useRef } from "react";
import mountWeb from "./spider-web-strands.js";

export function SpiderWebStrands() {
  const ref = useRef(null);
  useEffect(() => mountWeb(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-spider-web-strands ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 402<span className="sw-long"> — Spider-web notifications</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sw-readout>spider · at the hub</span></div>
        <div className="sw-card">
          <div className="sw-web" data-sw-web>
            <canvas className="sw-canvas" data-sw-canvas aria-hidden="true" />
            <span className="ma-label sw-hint" aria-hidden="true">pluck a strand</span>
          </div>
          <div className="sw-side">
            <div className="sw-head">
              <p className="sw-eyebrow">Activity · <span data-sw-unread>0</span> caught</p>
              <h3 className="sw-title">Things that <em>landed.</em></h3>
            </div>
            <ul className="sw-list" role="list" aria-label="Notifications" data-sw-list />
            <p className="sw-empty" data-sw-empty>Nothing in the web. The spider is patient.</p>
            <div className="sw-foot">
              <button type="button" className="sw-ping" data-sw-ping><span className="sw-dot" aria-hidden="true" />Ping</button>
              <span className="ma-label sw-keys">↑ ↓ · Enter = read</span>
            </div>
          </div>
          <div className="sw-caption">
            <span className="sw-cap"><b>Orb web</b> · <i>every message arrives as a small tremor</i></span>
            <span className="ma-label sw-meta" data-sw-meta>13 spokes · 7 rings</span>
          </div>
          <p className="sw-live" aria-live="polite" data-sw-live />
        </div>
      </div>
    </div>
  );
}
