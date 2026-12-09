// <OrigamiMenu page={<YourPage/>} links={[{ label: "Work", href: "/work", tag: "new" }, …]} />
// Same class names as style.css — wrap usage in <div className="ma-origami-menu"> or reuse the device markup below.
// Each facet is a rigid plane hinged to the previous one: y += h·cosθ, z ±= h·sinθ (valley, ridge, valley…).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { spring, clamp, reduced } from "./core";

const N = 5;
const MAX = (84 * Math.PI) / 180;
const DEFAULT = [0.21, 0.45, 0.68, 0.86];

function creasesFor(g) {
  g = clamp(g, 0.16, 0.84);
  const rest = N - 2, above = clamp(Math.round(rest * g), 0, rest), below = rest - above, out = [];
  for (let k = 1; k <= above; k++) out.push((g * k) / (above + 1));
  out.push(g);
  for (let k = 1; k <= below; k++) out.push(g + ((1 - g) * k) / (below + 1));
  return out;
}

export function OrigamiMenu({ brand = "atlas", page, links = [] }) {
  const stageRef = useRef(null), panelRefs = useRef([]), castRef = useRef(null), itemRefs = useRef([]);
  const [open, setOpen] = useState(false);
  const st = useRef({ H: 400, creases: DEFAULT, sizes: [], p: 0, drag: null });

  const layout = useCallback(() => {
    const s = st.current;
    s.H = stageRef.current?.clientHeight || 400;
    const cuts = [0, ...s.creases, 1];
    s.sizes = panelRefs.current.map((el, i) => {
      const h = (cuts[i + 1] - cuts[i]) * s.H;
      if (el) { el.style.height = h + 0.6 + "px"; el.firstChild.style.height = s.H + "px"; el.firstChild.style.top = -cuts[i] * s.H + "px"; }
      return h;
    });
  }, []);

  const render = useCallback((v) => {
    const s = st.current; s.p = v;
    const a = v * MAX, c = Math.cos(a), sn = Math.sin(a);
    let y = 0, z = 0;
    panelRefs.current.forEach((el, i) => {
      if (!el) return;
      el.style.transform = `translate3d(0,${y}px,${z}px) rotateX(${i % 2 ? a : -a}rad)`;
      el.style.setProperty("--s", Math.min(1, Math.abs(sn) * 1.15));
      y += s.sizes[i] * c; z += i % 2 ? s.sizes[i] * sn : -s.sizes[i] * sn;
    });
    if (castRef.current) { castRef.current.style.transform = `translateY(${y}px)`; castRef.current.style.opacity = clamp(v * 1.6, 0, 1); }
    itemRefs.current.forEach((it, i) => {
      if (!it) return;
      const k = reduced() ? (v > 0.5 ? 1 : 0) : clamp((v - 0.22 - i * 0.07) / 0.32, 0, 1);
      it.style.opacity = k; it.style.transform = `translateY(${(1 - k) * 18}px)`;
    });
  }, []);

  const sp = useRef(null);
  useLayoutEffect(() => {
    sp.current = spring(0, { stiffness: 190, damping: 21, onUpdate: render });
    layout(); render(0);
    const ro = new ResizeObserver(() => { layout(); render(st.current.p); });
    ro.observe(stageRef.current);
    return () => { sp.current.stop(); ro.disconnect(); };
  }, [layout, render]);

  const go = (o, velocity) => { setOpen(o); sp.current.set(o ? 1 : 0, velocity !== undefined ? { velocity } : undefined); };

  useEffect(() => {
    const s = st.current;
    const move = (e) => {
      const d = s.drag; if (!d || e.pointerId !== d.id) return;
      const dy = d.y0 - e.clientY; if (!d.moved && Math.abs(dy) < 6) return; d.moved = true;
      let v = d.p0 + dy / (s.H * 0.78); if (v > 1) v = 1 + (v - 1) * 0.18; if (v < 0) v *= 0.18;
      const now = performance.now(); d.v = 0.7 * d.v + 0.3 * ((d.last - e.clientY) / (s.H * 0.78)) / (Math.max(1, now - d.t) / 1000);
      d.last = e.clientY; d.t = now; sp.current.jump(v);
    };
    const up = (e) => {
      const d = s.drag; if (!d || e.pointerId !== d.id) return; s.drag = null;
      if (!d.moved) { if (s.p > 0.5 && e.target.closest?.(".om-panel")) go(false); return; }
      go(d.v > 1.2 ? true : d.v < -1.2 ? false : s.p > 0.5, clamp(d.v, -6, 6));
    };
    const key = (e) => { if (e.key === "Escape") go(false); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up); window.addEventListener("keydown", key);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); window.removeEventListener("keydown", key); };
  }, []);

  const onDown = (e) => {
    const s = st.current;
    if (s.p < 0.02) { s.creases = creasesFor((e.clientY - stageRef.current.getBoundingClientRect().top) / s.H); layout(); render(s.p); }
    s.drag = { id: e.pointerId, y0: e.clientY, p0: s.p, last: e.clientY, t: performance.now(), v: 0, moved: false };
    sp.current.stop();
  };

  return (
    <div className="om-device">
      <header className="om-bar">
        <span className="om-brand">{brand}</span>
        <button type="button" className="om-toggle" aria-expanded={open} aria-controls="om-menu" onClick={() => { if (!open && st.current.p < 0.02) { st.current.creases = DEFAULT; layout(); } go(!open); }}>
          <span className="om-toggle-ico" aria-hidden="true"><i /><i /></span><span>{open ? "Close" : "Menu"}</span>
        </button>
      </header>
      <div className="om-stage" ref={stageRef} onPointerDown={onDown}>
        <nav className="om-menu" id="om-menu" inert={open ? undefined : ""}>
          <ul>{links.map((l, i) => (
            <li key={l.href} className="om-item" ref={(el) => (itemRefs.current[i] = el)}>
              <a href={l.href} onClick={() => go(false)}><span className="om-n">{String(i + 1).padStart(2, "0")}</span><span className="om-w">{l.label}</span><span className="om-lead" /><span className="om-tag">{l.tag ?? "—"}</span></a>
            </li>))}</ul>
        </nav>
        <div className="om-cast" ref={castRef} aria-hidden="true" />
        <div className="om-sheet">
          {Array.from({ length: N }, (_, i) => (
            <div key={i} ref={(el) => (panelRefs.current[i] = el)} className={"om-panel " + (i % 2 ? "is-odd" : "is-even")} aria-hidden={i > 0 || open}>
              <div className="om-face" inert={i > 0 ? "" : undefined}><article className="om-page">{page}</article></div>
              <div className="om-shade" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
