import { loopWhileVisible, reduced, finePointer } from "../../js/core.js";

export default function mount(root) {
  const host = root.querySelector(".ma-elastic-cursor");
  if (!host) return () => {};
  const ring = host.querySelector(".ec-ring"), shape = host.querySelector(".ec-ring-shape"), dot = host.querySelector(".ec-dot");
  const maxStretch = parseFloat(host.dataset.stretch) || 0.55, lag = parseFloat(host.dataset.lag) || 10;
  const calm = reduced(), fine = finePointer();
  const snaps = [...host.querySelectorAll("[data-snap]")].map((el) => ({ el, ox: 0, oy: 0 }));
  let px = -200, py = -200;          // true pointer (or ghost)
  let rx = -200, ry = -200;          // ring
  let sx = 1, sy = 1, ang = 0;       // smoothed stretch + heading
  let snapped = null, last = 0, inside = false;
  const offs = [];
  const on = (el, ev, fn) => { el.addEventListener(ev, fn); offs.push(() => el.removeEventListener(ev, fn)); };
  const rel = (el) => { const r = el.getBoundingClientRect(), h = host.getBoundingClientRect(); return { x: r.left - h.left, y: r.top - h.top, w: r.width, h: r.height }; };

  const setSnap = (s) => {
    if (s === snapped) return;
    snapped = s;
    ring.classList.toggle("is-snapped", !!s);
    dot.classList.toggle("is-hidden", !!s);
    if (s) {
      const b = rel(s.el), br = parseFloat(getComputedStyle(s.el).borderTopLeftRadius) || 12;
      shape.style.width = `${b.w + 14}px`; shape.style.height = `${b.h + 14}px`;
      shape.style.borderRadius = `${Math.min(br + 7, (b.h + 14) / 2)}px`;
    } else { shape.style.width = shape.style.height = shape.style.borderRadius = ""; }
  };

  const frame = (dt) => {
    let tx = px, ty = py;
    // magnetic pull on every snap target (only the hovered one moves)
    for (const s of snaps) {
      let gx = 0, gy = 0;
      if (s === snapped && !calm) { const b = rel(s.el); gx = (px - (b.x - s.ox + b.w / 2)) * 0.22; gy = (py - (b.y - s.oy + b.h / 2)) * 0.22; }
      const k = 1 - Math.exp(-dt * 12);
      s.ox += (gx - s.ox) * k; s.oy += (gy - s.oy) * k;
      s.el.style.transform = Math.abs(s.ox) + Math.abs(s.oy) > 0.05 ? `translate3d(${s.ox.toFixed(2)}px, ${s.oy.toFixed(2)}px, 0)` : "";
    }
    if (snapped) { const b = rel(snapped.el); tx = b.x + b.w / 2; ty = b.y + b.h / 2; }
    const k = calm ? 1 : 1 - Math.exp(-dt * (snapped ? 16 : lag));
    const nx = rx + (tx - rx) * k, ny = ry + (ty - ry) * k;
    const vx = (nx - rx) / Math.max(dt, 1e-3), vy = (ny - ry) / Math.max(dt, 1e-3);
    rx = nx; ry = ny;
    const speed = Math.hypot(vx, vy);
    const st = calm || snapped ? 0 : Math.min(speed / 2200, maxStretch);
    const ks = 1 - Math.exp(-dt * 18);
    sx += (1 + st - sx) * ks; sy += (1 - st * 0.55 - sy) * ks;
    if (speed > 40 && !snapped) {
      let target = Math.atan2(vy, vx), d = target - ang;
      d = Math.atan2(Math.sin(d), Math.cos(d)); // shortest turn
      ang += d * Math.min(1, dt * 20);
    }
    ring.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0) rotate(${ang.toFixed(3)}rad) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
    dot.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
  };

  if (fine) {
    on(host, "pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const h = host.getBoundingClientRect(); px = e.clientX - h.left; py = e.clientY - h.top;
      if (!inside) { inside = true; rx = px; ry = py; host.classList.add("is-active"); }
      const t = e.target.closest("[data-snap]");
      setSnap(t ? snaps.find((s) => s.el === t) || null : null);
    });
    on(host, "pointerleave", () => { inside = false; host.classList.remove("is-active", "is-down"); setSnap(null); });
    on(host, "pointerdown", (e) => { if (e.pointerType !== "touch") host.classList.add("is-down"); });
    on(host, "pointerup", () => host.classList.remove("is-down"));
    const stop = loopWhileVisible(host, (t) => { const dt = Math.min(0.05, t - last || 0.016); last = t; frame(dt); });
    offs.push(stop);
  } else {
    // touch preview: ghost pointer on a figure-eight that periodically snaps onto a button
    host.classList.add("is-ghost");
    const center = () => ({ w: host.clientWidth, h: host.clientHeight });
    if (calm) {
      const s = snaps[0]; if (s) { setSnap(s); const b = rel(s.el); px = rx = b.x + b.w / 2; py = ry = b.y + b.h / 2; frame(0.016); }
    } else {
      let nextSnap = 3.2, snapUntil = 0, which = 0;
      const stop = loopWhileVisible(host, (t) => {
        const dt = Math.min(0.05, t - last || 0.016); last = t;
        const { w, h } = center();
        if (t > nextSnap && !snapped && snaps.length) { setSnap(snaps[which++ % snaps.length]); snapUntil = t + 1.4; }
        if (snapped && t > snapUntil) { setSnap(null); nextSnap = t + 2.8; }
        if (snapped) { const b = rel(snapped.el); px += (b.x + b.w / 2 + 6 - px) * Math.min(1, dt * 6); py += (b.y + b.h / 2 - 3 - py) * Math.min(1, dt * 6); }
        else { const a = t * 1.25; px = w / 2 + Math.sin(a) * w * 0.36; py = h / 2 + Math.sin(a * 2) * h * 0.26; }
        if (rx < -100) { rx = px; ry = py; }
        frame(dt);
      });
      offs.push(stop);
    }
  }

  return () => {
    offs.forEach((f) => f());
    host.classList.remove("is-active", "is-ghost", "is-down");
    snaps.forEach((s) => { s.el.style.transform = ""; });
    ring.style.transform = dot.style.transform = "";
    setSnap(null);
  };
}
