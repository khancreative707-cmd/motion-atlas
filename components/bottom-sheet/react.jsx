// <BottomSheet open={open} onClose={() => setOpen(false)} title="Nearby places">…</BottomSheet>
// Render inside a positioned .ma-bottom-sheet container so style.css applies. Copy js/core.js as ./core.js
import { useEffect, useId, useRef } from "react";
import { spring, clamp } from "./core";

const SNAPS = [0.3, 0.56, 1];

export function BottomSheet({ open, onClose, title, children }) {
  const sheet = useRef(null), scrim = useRef(null), sp = useRef(null), snap = useRef(1), closing = useRef(false);
  const titleId = useId();
  const yFor = (i) => { const H = sheet.current.offsetHeight; return H - Math.min(H, SNAPS[i] * (sheet.current.parentElement.clientHeight - 20)); };

  useEffect(() => {
    if (!open) return;
    const el = sheet.current;
    sp.current = spring(el.offsetHeight, {
      stiffness: 300, damping: 32, precision: 0.3,
      onUpdate: (y) => { el.style.transform = `translateY(${y}px)`; scrim.current.style.opacity = clamp((el.offsetHeight - y) / (0.56 * el.parentElement.clientHeight), 0, 1); },
      onRest: () => { if (closing.current) { closing.current = false; onClose(); } },
    });
    sp.current.set(yFor(1));
    el.querySelector(".bs-handle").focus();
    return () => sp.current.stop();
  }, [open]);

  const close = (v) => { closing.current = true; sp.current.set(sheet.current.offsetHeight + 10, v ? { velocity: v } : undefined); };
  const setSnap = (i, v) => { snap.current = clamp(i, 0, 2); sp.current.set(yFor(snap.current), v ? { velocity: v } : undefined); };

  const drag = useRef(null);
  const onPointerDown = (e) => { sp.current.stop(); drag.current = { y0: e.clientY, s0: sp.current.value, last: e.clientY, t: performance.now(), v: 0 }; e.currentTarget.setPointerCapture(e.pointerId); };
  const onPointerMove = (e) => {
    const d = drag.current; if (!d) return;
    const now = performance.now(); d.v = (e.clientY - d.last) / Math.max(1, now - d.t) * 1000; d.last = e.clientY; d.t = now;
    sp.current.jump(Math.max(yFor(2) - 30, d.s0 + e.clientY - d.y0));
  };
  const onPointerUp = () => {
    const d = drag.current; drag.current = null; if (!d) return;
    const projected = sp.current.value + d.v * 0.16, H = sheet.current.offsetHeight;
    if (d.v > 1100 || H - projected < SNAPS[0] * H * 0.55) return close(d.v);
    let best = 0; SNAPS.forEach((_, i) => { if (Math.abs(yFor(i) - projected) < Math.abs(yFor(best) - projected)) best = i; });
    setSnap(best, d.v);
  };

  if (!open) return null;
  return (
    <div className="bs-layer" onKeyDown={(e) => e.key === "Escape" && close()}>
      <div className="bs-scrim" ref={scrim} onClick={() => close()} />
      <div className="bs-sheet" ref={sheet} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="bs-drag" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <button className="bs-handle" aria-label="Resize sheet"
            onKeyDown={(e) => { if (e.key === "ArrowUp") setSnap(snap.current + 1); if (e.key === "ArrowDown") snap.current === 0 ? close() : setSnap(snap.current - 1); }}><span /></button>
          <div className="bs-sheet-head"><h2 className="bs-title" id={titleId}>{title}</h2></div>
        </div>
        <div className="bs-list">{children}</div>
      </div>
    </div>
  );
}
