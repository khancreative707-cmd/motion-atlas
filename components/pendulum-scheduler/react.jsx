// <PendulumScheduler value="10:30" booked={["12:00", "12:15", "14:00"]} onChange={({ time }) => setTime(time)} onHold={({ held, minutes }) => held && reserve(minutes)} />
// Same markup + class names as demo.html so style.css works unchanged. The pendulum, escapement and hand springs are
// the vanilla mount() from script.js (copy it next to this file as ./pendulum-scheduler.js); it owns the loop, fires
// `ps:change` when the clock comes to rest on a new quarter and `ps:hold` from the hold button, and returns its cleanup.
import { useEffect, useRef } from "react";
import mountPendulumScheduler from "./pendulum-scheduler.js";

const fmt = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return { hm: `${String(h % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ap: h < 12 ? "am" : "pm" }; };

export function PendulumScheduler({ value = "10:30", start = "08:00", slots = 48, booked = [], day = "tomorrow · ist", eyebrow = "Book · a 30-min call", onChange, onHold }) {
  const ref = useRef(null);
  const cbs = useRef({ onChange, onHold });
  cbs.current = { onChange, onHold };
  const bookedKey = booked.join(" ");
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountPendulumScheduler(el);
    const host = el.querySelector(".ma-pendulum-scheduler");
    const c = (e) => cbs.current.onChange?.(e.detail), h = (e) => cbs.current.onHold?.(e.detail);
    host.addEventListener("ps:change", c); host.addEventListener("ps:hold", h);
    return () => { host.removeEventListener("ps:change", c); host.removeEventListener("ps:hold", h); cleanup(); };
  }, [value, start, slots, bookedKey]);
  const t = fmt(value);
  return (
    <div ref={ref}>
      <div className="ma-pendulum-scheduler ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 28<span className="ps-long"> — Pendulum scheduler</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ps-readout>30 min</span></div>
        <div className="ps-card">
          <div className="ps-head">
            <p className="ps-eyebrow">{eyebrow}</p>
            <h3 className="ps-title">Swing it to <em>the quarter you want.</em></h3>
          </div>
          <div className="ps-readout">
            <p className="ps-day ma-label">{day}</p>
            <p className="ps-time"><span data-ps-time>{t.hm}</span><small data-ps-ampm>{t.ap}</small></p>
          </div>
          <div className="ps-day-strip">
            <div className="ps-strip" data-ps-strip aria-hidden="true" />
            <div className="ps-scale ma-index" aria-hidden="true"><span>08</span><span>11</span><span>14</span><span>17</span><span>20</span></div>
            <p className="ps-legend ma-label" aria-hidden="true"><i className="ps-key ps-key-free" />open <i className="ps-key ps-key-busy" />taken <i className="ps-key ps-key-pick" />yours</p>
          </div>
          <div className="ps-actions">
            <button type="button" className="ps-step" data-ps-back aria-label="Fifteen minutes earlier">‹ 15</button>
            <button type="button" className="ps-step" data-ps-fwd aria-label="Fifteen minutes later">15 ›</button>
            <button type="button" className="ps-hold" data-ps-hold>Hold {t.hm}</button>
          </div>
          <div className="ps-clock" role="slider" tabIndex={0} aria-label="Meeting time, set by the pendulum" aria-valuemin={0} aria-valuemax={slots - 1}
               data-start={start} data-slots={slots} data-value={value} data-booked={bookedKey}>
            <svg className="ps-svg" viewBox="0 0 260 452" aria-hidden="true">
              <rect className="ps-case" x="14" y="6" width="232" height="440" rx="24" />
              <circle className="ps-bezel" cx="130" cy="112" r="96" />
              <circle className="ps-face" cx="130" cy="112" r="88" />
              <g className="ps-ticks" data-ps-ticks />
              <g className="ps-nums">
                <text x="130" y="50">12</text><text x="192" y="112">3</text><text x="130" y="174">6</text><text x="68" y="112">9</text>
              </g>
              <path className="ps-slot" d="M130 16 A96 96 0 0 1 130 208" />
              <g className="ps-hand-h"><line x1="130" y1="122" x2="130" y2="66" /></g>
              <g className="ps-hand-m"><line x1="130" y1="128" x2="130" y2="36" /></g>
              <circle className="ps-cap" cx="130" cy="112" r="5" />
              <rect className="ps-window" x="34" y="216" width="192" height="220" rx="16" />
              <g className="ps-beat" data-ps-beat />
              <g className="ps-wheel" data-ps-wheel />
              <g className="ps-pend">
                <path className="ps-anchor" d="M113 262 L110 254 Q114 240 130 236 Q146 240 150 254 L147 262" />
                <line className="ps-rod" x1="130" y1="232" x2="130" y2="402" />
                <rect className="ps-nut" x="126" y="420" width="8" height="7" rx="1.5" />
                <circle className="ps-halo" cx="130" cy="402" r="19" />
                <circle className="ps-bob" cx="130" cy="402" r="19" />
                <circle className="ps-bob-ring" cx="130" cy="402" r="11" />
              </g>
              <circle className="ps-pivot" cx="130" cy="232" r="3.5" />
            </svg>
            <span className="ps-grab" data-ps-grab aria-hidden="true" />
          </div>
          <div className="ps-caption">
            <span className="ps-cap"><b>Escapement</b> · <i>time, one quarter per tock</i></span>
            <span className="ma-label ps-keys">swing the bob · ← →</span>
          </div>
          <p className="ps-sr" aria-live="polite" data-ps-live />
        </div>
      </div>
    </div>
  );
}
