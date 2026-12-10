// <PulleyElevator sections={SECTIONS} onFloor={({ floor, name }) => router.push("#" + name)} />
// Same markup + class names as demo.html so style.css works unchanged. The cage, counterweight, verlet hand rope,
// brake and gate are the vanilla mount() from script.js (copy it next to this file as ./pulley-elevator.js); it owns
// the loop, shows the room of the floor the cage stands on, fires `pe:floor` on every arrival and returns its cleanup.
// The shaft is drawn for five floors, so pass five sections, ground floor first.
import { useEffect, useRef } from "react";
import mountPulleyElevator from "./pulley-elevator.js";

const SECTIONS = [
  { name: "lobby", title: "Start at the", em: "bottom.", body: "A long page, delivered by freight. Pull the rope to haul the cage up a floor, or press a button and let the winch do it.", img: "/assets/img/concrete-sm.webp", alt: "Brutalist concrete building at blue hour", caption: "lobby · concrete, blue hour" },
  { name: "process", title: "How it's made,", em: "slowly.", body: "Sketch, prototype, ship, regret, ship again. Five rooms of process, one rope to move between them.", img: "/assets/img/hall-sm.webp", alt: "Figure in a vast concrete hall under a shaft of light", caption: "process · the long hall" },
  { name: "work", title: "Selected work,", em: "crated.", body: "Twelve builds, each shipped in a wooden box with too much straw. Open the gate, mind the splinters.", img: "/assets/img/glass-sm.webp", alt: "Frosted glass panels with warm light behind", caption: "work · frosted glass" },
  { name: "pricing", title: "Prices,", em: "by weight.", body: "Three plans and a counterweight that keeps them honest. Heavier projects ride slower, never cheaper.", img: "/assets/img/chrome-sm.webp", alt: "Liquid chrome swirl on black", caption: "pricing · polished" },
  { name: "roof", title: "Contact,", em: "with a view.", body: "You made it to the roof. Say hello; the cage will wait, it has nowhere else to be.", img: "/assets/img/stars-sm.webp", alt: "Milky way over a dark ridge", caption: "roof · the milky way" },
];
const pad = (n) => String(n).padStart(2, "0");

export function PulleyElevator({ sections = SECTIONS, onFloor }) {
  const ref = useRef(null);
  const cb = useRef(onFloor);
  cb.current = onFloor;
  const key = sections.map((s) => s.name).join("|");
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountPulleyElevator(el);
    const host = el.querySelector(".ma-pulley-elevator");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("pe:floor", h);
    return () => { host.removeEventListener("pe:floor", h); cleanup(); };
  }, [key]);
  return (
    <div ref={ref}>
      <div className="ma-pulley-elevator ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 29<span className="pe-long"> — Pulley elevator</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-pe-readout>floor 01 · {sections[0].name}</span></div>
        <div className="pe-card">
          <div className="pe-rooms">
            <div className="pe-top">
              <p className="pe-eyebrow"><span data-pe-eyebrow>Floor 01 / {pad(sections.length)}</span> <span className="pe-state" data-pe-state>gate open</span></p>
              <svg className="pe-dial" viewBox="0 0 96 54" aria-hidden="true">
                <path className="pe-dial-arc" d="M10 48 A38 38 0 0 1 86 48" />
                <g className="pe-dial-ticks" data-pe-dialticks />
                <line className="pe-needle" x1="48" y1="48" x2="48" y2="16" />
                <circle className="pe-dial-hub" cx="48" cy="48" r="3.5" />
              </svg>
            </div>
            {sections.map((s, i) => (
              <article key={s.name} className="pe-room" data-floor={i + 1} hidden={i !== 0}>
                <h3 className="pe-title">{s.title} <em>{s.em}</em></h3>
                <p className="pe-body">{s.body}</p>
                <figure className="pe-fig"><img src={s.img} alt={s.alt} width="480" height="300" loading="lazy" decoding="async" /><figcaption className="ma-label">{s.caption}</figcaption></figure>
              </article>
            ))}
            <div className="pe-controls">
              <button type="button" className="pe-call" data-pe-down aria-label="Down one floor">↓ down</button>
              <button type="button" className="pe-call is-up" data-pe-up aria-label="Up one floor">up ↑</button>
            </div>
          </div>
          <div className="pe-shaft">
            <svg className="pe-svg" viewBox="0 0 320 470" aria-hidden="true">
              <g className="pe-landings" data-pe-landings />
              <line className="pe-wall" x1="108" y1="8" x2="108" y2="460" />
              <line className="pe-wall" x1="224" y1="8" x2="224" y2="460" />
              <line className="pe-rail" x1="114" y1="8" x2="114" y2="460" />
              <line className="pe-rail" x1="219" y1="8" x2="219" y2="460" />
              <rect className="pe-pit" x="108" y="446" width="116" height="14" />
              <path className="pe-rope pe-rope-cage" d="M158 26 L158 376" />
              <path className="pe-rope pe-rope-cw" d="M210 26 L210 60" />
              <g className="pe-cw"><rect x="203" y="60" width="14" height="52" rx="2" /><line x1="203" y1="73" x2="217" y2="73" /><line x1="203" y1="86" x2="217" y2="86" /><line x1="203" y1="99" x2="217" y2="99" /></g>
              <g className="pe-cage">
                <rect className="pe-cage-back" x="116" y="376" width="84" height="70" rx="3" />
                <line className="pe-cage-beam" x1="114" y1="376" x2="202" y2="376" />
                <path className="pe-cage-hook" d="M158 376 L158 368" />
                <text className="pe-cage-no" x="158" y="417" data-pe-cageno>01</text>
                <circle className="pe-lamp" cx="190" cy="384" r="3" />
                <line className="pe-cage-sill" x1="114" y1="446" x2="202" y2="446" />
                <path className="pe-gate" d="M0 0" />
              </g>
              <path className="pe-belt" d="M184 0 L282 12 M184 52 L282 40" />
              <g className="pe-sheave"><circle cx="184" cy="26" r="26" /><circle className="pe-hub" cx="184" cy="26" r="4" /><path className="pe-spokes" d="M184 4 L184 48 M162 26 L206 26 M168.4 10.4 L199.6 41.6 M168.4 41.6 L199.6 10.4" /></g>
              <g className="pe-wheel"><circle cx="282" cy="26" r="14" /><path className="pe-spokes" d="M282 14 L282 38 M270 26 L294 26" /><circle className="pe-hub" cx="282" cy="26" r="2.5" /></g>
              <path className="pe-rope pe-rope-hand" d="M296 26 L296 92" />
              <g className="pe-grip"><line x1="296" y1="92" x2="296" y2="100" /><rect x="290" y="98" width="12" height="30" rx="6" /></g>
            </svg>
            <div className="pe-floors" data-pe-floors role="group" aria-label="Floors">
              {sections.map((s, i) => ({ s, n: i + 1 })).reverse().map(({ s, n }) => (
                <button key={s.name} type="button" data-go={n}><b>{pad(n)}</b> {s.name}</button>
              ))}
            </div>
            <span className="pe-haul" data-pe-haul role="slider" tabIndex={0} aria-label="Hand rope, pick a section" aria-valuemin={1} aria-valuemax={sections.length} aria-valuenow={1} aria-valuetext={`Floor 1, ${sections[0].name}`} />
          </div>
          <div className="pe-caption">
            <span className="pe-cap"><b>Freight</b> · <i>sections, delivered by hand</i></span>
            <span className="ma-label pe-keys">pull the rope · ↑ ↓</span>
          </div>
          <p className="pe-sr" aria-live="polite" data-pe-live />
        </div>
      </div>
    </div>
  );
}
