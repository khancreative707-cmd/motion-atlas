// <SpecLoupe><YourCard /></SpecLoupe>   — mark the parts inside YourCard with data-spec="name".
// Same class names as style.css (render inside <div className="ma-blueprint-loupe">).
// The blueprint is a wireframe clone + SVG redlines measured from the live DOM and matched to the --ma-* tokens.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { clamp, reduced } from "./core";

const ZOOM = 1.45;
const NS = "http://www.w3.org/2000/svg";
const SPACE = ["1", "2", "3", "4", "5", "6", "8", "10", "12"];
const fmt = (n) => (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1));

function spaceToken(host, px) {
  const probe = document.createElement("div"); host.append(probe);
  let hit = null;
  for (const k of SPACE) { probe.style.paddingLeft = `var(--ma-space-${k})`; if (Math.abs(parseFloat(getComputedStyle(probe).paddingLeft) - px) < 0.6) hit = `space-${k}`; }
  probe.remove(); return hit;
}
function svgLabel(svg, x, y, text) {
  const g = document.createElementNS(NS, "g"); g.setAttribute("class", "bl-rl-lbl");
  const w = text.length * 4.75 + 8, r = document.createElementNS(NS, "rect");
  Object.entries({ x: x - w / 2, y: y - 5.5, width: w, height: 11, rx: 2.5 }).forEach(([k, v]) => r.setAttribute(k, v));
  const t = document.createElementNS(NS, "text"); t.setAttribute("x", x); t.setAttribute("y", y + 2.6); t.setAttribute("text-anchor", "middle"); t.textContent = text;
  g.append(r, t); svg.append(g);
}

export function SpecLoupe({ children, radius = 116 }) {
  const hostRef = useRef(null), fieldRef = useRef(null), worldRef = useRef(null), viewRef = useRef(null), lensRef = useRef(null);
  const st = useRef({ lx: 160, ly: 200, vx: 0, vy: 0, tx: 160, ty: 200, specs: [], drag: null });
  const [spec, setSpec] = useState(null);

  // measure + draw
  useLayoutEffect(() => {
    const field = fieldRef.current, world = worldRef.current;
    const measure = () => {
      const fr = field.getBoundingClientRect(), card = field.querySelector("[data-spec]");
      if (!card) return;
      const rel = (r) => ({ x: r.left - fr.left, y: r.top - fr.top, w: r.width, h: r.height });
      world.textContent = "";
      const ghost = card.cloneNode(true); ghost.classList.add("bl-ghost"); ghost.inert = true;
      ghost.querySelectorAll("img").forEach((i) => i.removeAttribute("src"));
      const c = rel(card.getBoundingClientRect());
      Object.assign(ghost.style, { left: c.x + "px", top: c.y + "px", width: c.w + "px" });
      world.append(ghost);
      const svg = document.createElementNS(NS, "svg"); svg.setAttribute("width", fr.width); svg.setAttribute("height", fr.height); world.append(svg);
      const specs = [card, ...card.querySelectorAll("[data-spec]")].map((n) => ({ n, name: n.dataset.spec, r: rel(n.getBoundingClientRect()), cs: getComputedStyle(n) }));
      // gap redlines between siblings that share a parent
      specs.forEach((s) => {
        const next = s.n.nextElementSibling && specs.find((x) => x.n === s.n.nextElementSibling);
        if (!next) return;
        const gap = next.r.y - (s.r.y + s.r.h);
        if (gap < 1.5) return;
        const x = c.x + c.w - 22, p = document.createElementNS(NS, "path");
        p.setAttribute("class", "bl-rl-dim"); p.setAttribute("d", `M${x - 3} ${s.r.y + s.r.h}H${x + 3}M${x} ${s.r.y + s.r.h}V${next.r.y}M${x - 3} ${next.r.y}H${x + 3}`);
        svg.append(p); svgLabel(svg, x - 40, s.r.y + s.r.h + gap / 2, `${fmt(gap)} · ${spaceToken(hostRef.current, gap) || "—"}`);
      });
      st.current.specs = specs;
    };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(field);
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [children]);

  // spring loop
  useEffect(() => {
    let raf = 0, current = null;
    const s = st.current, calm = reduced();
    const tick = () => {
      if (calm) { s.lx = s.tx; s.ly = s.ty; }
      else { const dt = 1 / 60; s.vx += (-160 * (s.lx - s.tx) - 19 * s.vx) * dt; s.vy += (-160 * (s.ly - s.ty) - 19 * s.vy) * dt; s.lx += s.vx * dt; s.ly += s.vy * dt; }
      lensRef.current.style.transform = `translate(${s.lx - radius}px,${s.ly - radius}px)`;
      viewRef.current.style.clipPath = `circle(${radius - 1}px at ${s.lx}px ${s.ly}px)`;
      worldRef.current.style.transform = `translate(${s.lx * (1 - ZOOM)}px,${s.ly * (1 - ZOOM)}px) scale(${ZOOM})`;
      let hit = null; for (const sp of s.specs) { const r = sp.r; if (s.lx >= r.x && s.lx <= r.x + r.w && s.ly >= r.y && s.ly <= r.y + r.h) hit = sp; }
      if (hit && hit !== current) {
        current = hit; const cs = hit.cs;
        setSpec({ el: `${hit.n.tagName.toLowerCase()}.${hit.n.classList[0]}`, font: `${cs.fontFamily.split(",")[0].replace(/"/g, "")} · ${cs.fontWeight}`, size: `${fmt(parseFloat(cs.fontSize))} / ${cs.lineHeight}`, box: `${fmt(hit.r.w)} × ${fmt(hit.r.h)}`, radius: cs.borderTopLeftRadius });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [radius]);

  const local = (e) => { const r = fieldRef.current.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; };
  const onDown = (e) => { const p = local(e); st.current.drag = e.pointerId; st.current.tx = p.x; st.current.ty = p.y; e.currentTarget.setPointerCapture(e.pointerId); };
  const onMove = (e) => {
    const p = local(e), s = st.current;
    if (s.drag === e.pointerId || e.pointerType === "mouse") { s.tx = clamp(p.x, 0, p.w); s.ty = clamp(p.y, 0, p.h); }
  };
  const onKey = (e) => {
    const k = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key];
    if (k) { e.preventDefault(); st.current.tx += k[0]; st.current.ty += k[1]; }
  };

  return (
    <div className="ma-blueprint-loupe" ref={hostRef} style={{ "--bl-r": radius + "px", display: "block" }}>
      <div className="bl-field" ref={fieldRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (st.current.drag = null)}>
        {children}
        <div className="bl-lensview" ref={viewRef} aria-hidden="true"><div className="bl-film" /><div className="bl-world" ref={worldRef} /></div>
        <div className="bl-lens" ref={lensRef} role="slider" tabIndex={0} aria-label="Spec loupe" aria-valuetext={spec?.el} onKeyDown={onKey}><span className="bl-ticks" aria-hidden="true" /></div>
      </div>
      {spec && (
        <dl className="bl-sheet" aria-live="polite">
          {Object.entries(spec).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      )}
    </div>
  );
}
