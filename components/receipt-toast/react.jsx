// <ReceiptPrinter ref={api} />  then  api.current.print({ label, lines })
// Same class names as style.css (render inside <div className="ma-receipt-toast"> with the --rt-jag-* vars, set below).
// lines: [["h c", "Atlas Supply Co."], ["rule"], ["", "1x Linen tote", "38.00"], ["big", "Total", "90.50"], ["bar"]]
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { clamp, reduced } from "./core";

const STEP = 18, STEP_MS = 62, TEAR = 92, TEETH = 22;
const jag = (top) => {
  const p = [];
  if (top) { for (let i = 0; i <= TEETH; i++) p.push(`${(i / TEETH) * 100}% ${i % 2 ? "0px" : "5px"}`); p.push("100% 100%", "0% 100%"); }
  else { p.push("0% 0%", "100% 0%"); for (let i = TEETH; i >= 0; i--) p.push(`${(i / TEETH) * 100}% ${i % 2 ? "calc(100% - 5px)" : "100%"}`); }
  return `polygon(${p.join(",")})`;
};

function Receipt({ r, inkedFrom, onGrab, onKey }) {
  return (
    <div className="rt-receipt" role="listitem" tabIndex={0} aria-label={r.label + ". Press Delete to tear off."} onPointerDown={(e) => onGrab(e, r.id)} onKeyDown={(e) => onKey(e, r.id)}>
      <div className="rt-perf" aria-hidden="true" />
      {r.lines.map(([cls, a = "", b], i) => (
        <div key={i} aria-hidden="true" className={`rt-l ${cls} ${i >= inkedFrom ? "is-inked" : ""}`}>
          {cls.includes("rule") || cls.includes("bar") ? null : <><span>{a}</span>{b !== undefined && <span>{b}</span>}</>}
        </div>
      ))}
    </div>
  );
}

export const ReceiptPrinter = forwardRef(function ReceiptPrinter({ onTear }, ref) {
  const [receipts, setReceipts] = useState([]); // newest first
  const [inked, setInked] = useState({});        // id -> first inked line index (bottom-first printing)
  const feedRef = useRef(null), stripRef = useRef(null), flyRef = useRef(null), st = useRef({ offset: 0, target: 0, v: 0, phi: 0, phiV: 0, raf: 0, pieces: [] });

  useImperativeHandle(ref, () => ({
    print({ label, lines }) {
      const id = Math.random().toString(36).slice(2);
      setReceipts((rs) => [{ id, label, lines }, ...rs].slice(0, 4));
      if (reduced()) { setInked((m) => ({ ...m, [id]: 0 })); return; }
      setInked((m) => ({ ...m, [id]: lines.length }));
      // after layout: hide the new receipt inside the printer, then feed it out one line per motor step
      requestAnimationFrame(() => {
        const el = feedRef.current?.firstElementChild; if (!el) return;
        const h = el.offsetHeight, s = st.current; s.offset -= h; s.target = s.offset;
        let left = h, line = lines.length;
        const step = () => {
          const d = Math.min(STEP, left); left -= d; s.target += d; s.phiV += (Math.random() - 0.5) * 0.05;
          line = Math.max(0, line - 1); setInked((m) => ({ ...m, [id]: line }));
          if (left > 0) setTimeout(step, STEP_MS + Math.random() * 18); else setInked((m) => ({ ...m, [id]: 0 }));
        };
        setTimeout(step, 120);
      });
    },
  }), []);

  // feed spring + pendulum + flying pieces, one loop
  useEffect(() => {
    const s = st.current; let last = performance.now();
    const tick = (t) => {
      const dt = Math.min(0.033, (t - last) / 1000); last = t;
      s.v += (-900 * (s.offset - s.target) - 34 * s.v) * dt; s.offset += s.v * dt;
      s.phiV += (-25 * s.phi - 1.6 * s.phiV) * dt; s.phi += s.phiV * dt;
      if (stripRef.current) stripRef.current.style.transform = `rotate(${s.phi}rad)`;
      if (feedRef.current) feedRef.current.style.transform = `translateY(${s.offset}px) rotateX(5deg)`;
      s.pieces = s.pieces.filter((b) => {
        b.t += dt; const flip = Math.sin(b.t * b.fq * 0.55 + b.ph);
        b.vy += 1500 * dt; b.vy -= b.vy * Math.abs(b.vy) * 0.0045 * dt;
        b.vx += (Math.sin(b.t * b.fq + b.ph) * 760 - Math.sin(2 * b.a) * Math.abs(b.vy) * 1.1) * dt; b.vx -= b.vx * 1.3 * dt;
        b.va += (Math.cos(b.t * b.fq + b.ph) * 5 - b.a * 2.2) * dt; b.va -= b.va * 1.4 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
        b.el.style.transform = `translate(${b.x}px,${b.y}px) rotate(${b.a}rad) rotateY(${flip * 0.95}rad)`;
        if (b.y > 900) { b.el.remove(); return false; }
        return true;
      });
      s.raf = requestAnimationFrame(tick);
    };
    s.raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(s.raf);
  }, []);

  const tear = (id, vx, vy) => {
    const idx = receipts.findIndex((r) => r.id === id); if (idx < 0) return;
    const nodes = [...feedRef.current.children].slice(idx);
    const fr = flyRef.current.getBoundingClientRect(), r0 = nodes[0].getBoundingClientRect();
    const piece = document.createElement("div"); piece.className = "rt-piece";
    const paper = document.createElement("div"); paper.className = "rt-piece-paper";
    nodes.forEach((n) => paper.append(n.cloneNode(true))); piece.append(paper); flyRef.current.append(piece);
    st.current.pieces.push({ el: piece, x: r0.left - fr.left, y: r0.top - fr.top, vx, vy, a: 0, va: vx / 400, t: 0, fq: 3.5 + Math.random(), ph: Math.random() * 6 });
    st.current.phiV -= Math.sign(vx || 1) * 0.9;
    setReceipts((rs) => rs.slice(0, idx));
    onTear?.(receipts.slice(idx));
  };

  const onGrab = (e, id) => {
    const x0 = e.clientX, y0 = e.clientY, el = e.currentTarget; let lx = x0, lt = performance.now(), v = 0;
    const move = (ev) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0, t = clamp(Math.max(Math.abs(dx), dy * 0.9) / TEAR, 0, 1);
      v = (ev.clientX - lx) / Math.max(0.008, (performance.now() - lt) / 1000); lx = ev.clientX; lt = performance.now();
      el.style.transformOrigin = dx > 0 ? "0 0" : "100% 0"; el.style.transform = `translate(${dx * 0.08}px,${t * t * 7}px) rotate(${Math.sign(dx) * t * t * 3.2}deg)`;
      if (t >= 1 || (Math.abs(v) > 850 && t > 0.3)) { end(); el.style.transform = ""; tear(id, clamp(v, -1600, 1600), -80); }
    };
    const end = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    const up = () => { end(); el.style.transition = "transform .45s cubic-bezier(.34,1.56,.64,1)"; el.style.transform = ""; setTimeout(() => (el.style.transition = ""), 460); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const onKey = (e, id) => { if (["Delete", "Backspace", "Enter"].includes(e.key)) { e.preventDefault(); tear(id, 520, -60); } };

  return (
    <div className="rt-bay" style={{ "--rt-jag-bottom": jag(false), "--rt-jag-top": jag(true) }}>
      <div className="rt-window"><div className="rt-strip" ref={stripRef}>
        <div className="rt-feed" ref={feedRef} role="list" aria-label="Notifications">
          {receipts.map((r) => <Receipt key={r.id} r={r} inkedFrom={inked[r.id] ?? 0} onGrab={onGrab} onKey={onKey} />)}
        </div>
      </div></div>
      <div className="rt-fly" ref={flyRef} aria-hidden="true" />
      <div className="rt-printer" aria-hidden="true"><div className="rt-printer-top"><span className="rt-led" /><span className="rt-model">TM-ATLAS · 58</span></div><div className="rt-slot"><i /></div></div>
      <p className="rt-live" aria-live="polite">{receipts[0]?.label}</p>
    </div>
  );
});
