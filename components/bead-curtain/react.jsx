// <BeadCurtain rooms={[{ id: "work", label: "Work", title: <>Selected <i>work</i></>, sub: "…" }]} onSelect={({ room, index }) => navigate(room)} />
// Same markup + class names as demo.html so style.css works unchanged. The verlet curtain is the vanilla mount() from
// script.js (copy it next to this file as ./bead-curtain.js); it reads titles from data-title (HTML) and fires `bc:select`.
import { useEffect, useRef } from "react";
import mountBeadCurtain from "./bead-curtain.js";

const ROOMS = [
  { id: "front", label: "Front", title: "The <i>front</i> room", sub: "Walk through. Everything hangs by a thread." },
  { id: "work", label: "Work", title: "Selected <i>work</i>", sub: "Twelve projects, one of them finished." },
  { id: "notes", label: "Notes", title: "Field <i>notes</i>", sub: "Half-written, fully opinionated." },
  { id: "shop", label: "Shop", title: "The <i>shop</i>", sub: "Prints, posters, and one very good mug." },
  { id: "press", label: "Press", title: "In the <i>press</i>", sub: "Kind words, mostly from relatives." },
  { id: "hello", label: "Hello", title: "Say <i>hello</i>", sub: "The back door is always unlocked." },
];

export function BeadCurtain({ rooms = ROOMS, onSelect }) {
  const ref = useRef(null);
  const cb = useRef(onSelect);
  cb.current = onSelect;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountBeadCurtain(el);
    const host = el.querySelector(".ma-bead-curtain");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("bc:select", fn);
    return () => { host.removeEventListener("bc:select", fn); cleanup(); };
  }, [rooms.length]);
  return (
    <div ref={ref}>
      <div className="ma-bead-curtain ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 34<span className="bc-long"> — Bead curtain menu</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-bc-index>01 / {String(rooms.length).padStart(2, "0")}</span></div>
        <div className="bc-room" data-bc-room aria-live="polite">
          <span className="bc-kicker ma-label" data-bc-kicker>Room 01</span>
          <h3 className="bc-title" data-bc-title dangerouslySetInnerHTML={{ __html: rooms[0].title }} />
          <p className="bc-sub" data-bc-sub>{rooms[0].sub}</p>
        </div>
        <div className="bc-stage" data-bc-stage>
          <div className="bc-rail" aria-hidden="true" />
          <canvas className="bc-canvas" aria-hidden="true" />
          <nav className="bc-nav" aria-label="Rooms">
            {rooms.map((r, i) => (
              <button key={r.id} type="button" className="bc-item" data-bc-item data-room={r.id} data-title={r.title} data-sub={r.sub} aria-current={i === 0 ? "true" : undefined}>{r.label}</button>
            ))}
          </nav>
        </div>
        <div className="bc-caption"><span className="bc-cap"><b>Menu</b> · <i>push through to choose</i></span><span className="ma-label">drag across · arrows move</span></div>
      </div>
    </div>
  );
}
