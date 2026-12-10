// const ref = useRef(); <SeismographActivity ref={ref} service="api-eu-1" uptime="99.98" traffic={false} onEvent={(e) => log(e)} />
// then ref.current.push(0.6) for each burst of load / error / deploy (0–1).
// Same markup + class names as demo.html so style.css works unchanged. The drum, pen physics and drawing are the vanilla
// mount() from script.js (copy it next to this file as ./seismograph-activity.js).
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import mountSeismograph from "./seismograph-activity.js";

export const SeismographActivity = forwardRef(function SeismographActivity({ service = "api-eu-1", uptime = "99.98", traffic = true, onEvent }, ref) {
  const el = useRef(null);
  const cb = useRef(onEvent);
  cb.current = onEvent;
  useImperativeHandle(ref, () => ({ push: (v) => el.current?.querySelector(".ma-seismograph-activity")?.seismograph?.push(v) }), []);
  useEffect(() => {
    const cleanup = mountSeismograph(el.current);
    const host = el.current.querySelector(".ma-seismograph-activity");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("sg:event", h);
    return () => { host.removeEventListener("sg:event", h); cleanup(); };
  }, [traffic, uptime]);
  return (
    <div ref={el}>
      <div className="ma-seismograph-activity ma-scene" data-traffic={traffic ? "on" : "off"} data-uptime={uptime}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 27<span className="sg-long"> — Seismograph activity</span></span></div>
        <div className="ma-scene-meta tr"><span className="sg-dot" aria-hidden="true" /><span className="ma-index" data-sg-clock>live</span></div>
        <div className="sg-card" data-sg-card>
          <div className="sg-head">
            <div>
              <p className="sg-eyebrow">Status · {service}</p>
              <p className="sg-big" data-sg-big>All <em>quiet.</em></p>
            </div>
            <dl className="sg-stats">
              <div><dt>Uptime</dt><dd data-sg-uptime>{uptime}%</dd></div>
              <div><dt>Events · 60s</dt><dd data-sg-events>00</dd></div>
              <div><dt>Peak</dt><dd data-sg-peak>—</dd></div>
            </dl>
          </div>
          <div className="sg-drum" data-sg-drum tabIndex={0} role="slider" aria-label="Activity history. Arrow keys read back through time." aria-valuemin={0} aria-valuemax={20} aria-valuenow={0} aria-valuetext="now">
            <canvas className="sg-canvas" aria-hidden="true" />
            <div className="sg-tip" data-sg-tip hidden><b data-sg-tip-time>00:00:00.0</b><span data-sg-tip-amp>amp 0.00</span></div>
          </div>
          <button type="button" className="sg-table" data-sg-table>
            <span className="sg-grain" aria-hidden="true" />
            <span className="sg-table-label"><i>Knock on the table</i><span className="ma-label">tap · or press space</span></span>
          </button>
          <div className="sg-caption">
            <span className="sg-cap"><b>Heartbeat</b> · <i>it only panics when you do</i></span>
            <span className="ma-label sg-keys">hover to read · ← →</span>
          </div>
          <p className="sg-sr" aria-live="polite" data-sg-live />
        </div>
      </div>
    </div>
  );
});
