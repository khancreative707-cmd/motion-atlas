import { loopWhileVisible, reduced, finePointer, relPointer, clamp } from "../../js/core.js";

// Drives the spotlight tile: follows the pointer on mouse, drifts on an orbit otherwise.
export default function mount(root) {
  const spot = root.querySelector(".ma-gradients .mgr-spot");
  if (!spot) return () => {};
  const readout = root.querySelector(".ma-gradients .mgr-readout");
  let lastTxt = "";
  const set = (x, y) => {
    spot.style.setProperty("--mx", `${(x * 100).toFixed(2)}%`);
    spot.style.setProperty("--my", `${(y * 100).toFixed(2)}%`);
    const txt = `${Math.round(clamp(x, 0, 1) * 100)} · ${Math.round(clamp(y, 0, 1) * 100)}`;
    if (readout && txt !== lastTxt) { readout.textContent = txt; lastTxt = txt; }
  };
  if (reduced()) { set(0.5, 0.42); return () => {}; }

  let x = 0.5, y = 0.45, tx = x, ty = y, over = false, lastMove = -1e9;
  const fine = finePointer();
  const onMove = (e) => {
    const p = relPointer(e, spot);
    tx = clamp(p.x, -0.1, 1.1); ty = clamp(p.y, -0.1, 1.1);
    over = true; lastMove = performance.now();
  };
  const onLeave = () => { over = false; };
  spot.addEventListener("pointermove", onMove, { passive: true });
  spot.addEventListener("pointerdown", onMove, { passive: true });
  spot.addEventListener("pointerleave", onLeave);

  const stop = loopWhileVisible(spot, (t, now) => {
    // touch: a tap moves the light briefly, then it returns to its orbit
    const following = fine ? over : now - lastMove < 1600;
    if (!following) {
      tx = 0.5 + Math.cos(t * 0.7) * 0.3;
      ty = 0.48 + Math.sin(t * 1.1) * 0.24;
    }
    const k = following ? 0.18 : 0.06;
    const nx = x + (tx - x) * k, ny = y + (ty - y) * k;
    if (Math.abs(nx - x) + Math.abs(ny - y) < 0.0004) return;
    x = nx; y = ny; set(x, y);
  });

  return () => {
    stop();
    spot.removeEventListener("pointermove", onMove);
    spot.removeEventListener("pointerdown", onMove);
    spot.removeEventListener("pointerleave", onLeave);
  };
}
