import { spring, springs, reduced, loopWhileVisible, finePointer, clamp } from "../../js/core.js";

export default function mount(root) {
  const host = root.querySelector(".ma-css-3d");
  if (!host) return () => {};
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const still = reduced();

  // ---------- cube: drag to rotate, inertia on release, slow idle spin
  const cstage = host.querySelector(".mc3-cube-stage"), cube = host.querySelector(".mc3-cube");
  let rx = -24, ry = 36, vx = 0, vy = 0, drag = null, lastInput = 0;
  const paintCube = () => { cube.style.setProperty("--rx", `${rx.toFixed(2)}deg`); cube.style.setProperty("--ry", `${ry.toFixed(2)}deg`); };
  on(cstage, "pointerdown", (e) => { cstage.setPointerCapture(e.pointerId); cstage.classList.add("is-drag"); drag = { x: e.clientX, y: e.clientY, t: performance.now() }; vx = vy = 0; });
  on(cstage, "pointermove", (e) => {
    if (!drag) return;
    const now = performance.now(), dt = Math.max(1, now - drag.t);
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    ry += dx * 0.5; rx = clamp(rx - dy * 0.5, -88, 88);
    vy = (dx * 0.5) / dt * 16; vx = (-dy * 0.5) / dt * 16;
    drag = { x: e.clientX, y: e.clientY, t: now }; lastInput = now; paintCube();
  });
  const endDrag = () => { drag = null; cstage.classList.remove("is-drag"); lastInput = performance.now(); if (still) { vx = vy = 0; } };
  on(cstage, "pointerup", endDrag); on(cstage, "pointercancel", endDrag);
  on(cstage, "keydown", (e) => {
    const d = { ArrowLeft: [0, -15], ArrowRight: [0, 15], ArrowUp: [15, 0], ArrowDown: [-15, 0] }[e.key];
    if (!d) return; e.preventDefault(); rx = clamp(rx + d[0], -88, 88); ry += d[1]; lastInput = performance.now(); paintCube();
  });
  if (!still) offs.push(loopWhileVisible(cstage, () => {
    if (drag) return;
    if (Math.abs(vx) + Math.abs(vy) > 0.02) { ry += vy; rx = clamp(rx + vx, -88, 88); vx *= 0.94; vy *= 0.94; paintCube(); }
    else if (performance.now() - lastInput > 1800) { ry += 0.25; rx += (-24 - rx) * 0.02; paintCube(); }
  }));
  paintCube();

  // ---------- ring carousel
  const ring = host.querySelector(".mc3-ring"), items = [...host.querySelectorAll(".mc3-item")], now = host.querySelector(".mc3-now");
  const rstage = host.querySelector(".mc3-ring-stage");
  let idx = 0;
  const go = (d) => {
    idx += d; // keep counting so the ring takes the short way round
    ring.style.setProperty("--idx", String(idx));
    const k = ((idx % items.length) + items.length) % items.length;
    items.forEach((it, i) => it.setAttribute("aria-hidden", String(i !== k)));
    now.textContent = items[k].querySelector("strong").textContent;
  };
  on(host.querySelector(".mc3-prev"), "click", () => go(-1));
  on(host.querySelector(".mc3-next"), "click", () => go(1));
  on(rstage, "keydown", (e) => { if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); } if (e.key === "ArrowRight") { e.preventDefault(); go(1); } });
  // swipe on touch
  let sx = null;
  on(rstage, "pointerdown", (e) => { sx = e.clientX; });
  on(rstage, "pointerup", (e) => { if (sx !== null && Math.abs(e.clientX - sx) > 30) go(e.clientX < sx ? 1 : -1); sx = null; });

  // ---------- depth card: spring tilt toward pointer; gentle sway on touch
  const dstage = host.querySelector(".mc3-depth-stage"), depth = host.querySelector(".mc3-depth");
  const st = { x: 0, y: 0 };
  const paintD = () => { depth.style.setProperty("--ry", `${(st.x * 22).toFixed(2)}deg`); depth.style.setProperty("--rx", `${(-st.y * 22).toFixed(2)}deg`); };
  const sX = spring(0, { ...springs.gentle, onUpdate: (v) => { st.x = v; paintD(); } });
  const sY = spring(0, { ...springs.gentle, onUpdate: (v) => { st.y = v; paintD(); } });
  let hovering = false;
  if (finePointer()) {
    on(dstage, "pointermove", (e) => { hovering = true; const r = dstage.getBoundingClientRect(); sX.set(clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5) * 2); sY.set(clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5) * 2); });
    on(dstage, "pointerleave", () => { hovering = false; sX.set(0); sY.set(0); });
  }
  if (!still) offs.push(loopWhileVisible(dstage, (t) => {
    if (hovering || Math.abs(sX.velocity) > 0.01) return;
    st.x = Math.sin(t * 0.8) * 0.45; st.y = Math.sin(t * 0.6 + 1) * 0.25; paintD();
  }));
  else { st.x = 0.4; st.y = -0.2; paintD(); }

  return () => { offs.forEach((f) => f()); sX.stop(); sY.stop(); };
}
