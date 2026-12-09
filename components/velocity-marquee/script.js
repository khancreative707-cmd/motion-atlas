import { reduced, clamp, lerp, loopWhileVisible } from "../../js/core.js";

export default function mount(root) {
  const demo = root.querySelector(".ma-velocity-marquee");
  const vp = root.querySelector(".mvm-viewport");
  if (!demo || !vp) return () => {};
  const rm = reduced();
  const boost = parseFloat(demo.dataset.boost || 0.006);
  const maxSkew = rm ? 0 : parseFloat(demo.dataset.skew || 10);
  const hudV = demo.querySelector(".mvm-v");
  const clones = [];
  const offs = [];

  const rows = [...demo.querySelectorAll(".mvm-row")].map((row) => {
    const inner = row.querySelector(".mvm-inner");
    const group = inner.querySelector(".mvm-group");
    const r = { row, inner, group, speed: parseFloat(row.dataset.speed || 40), x: 0, w: 1, hover: 1, hoverT: 1 };
    const fill = () => {
      inner.querySelectorAll(".mvm-clone").forEach((c) => c.remove());
      r.w = group.offsetWidth || 1;
      const need = Math.ceil(row.clientWidth / r.w) + 1;
      for (let i = 0; i < need; i++) { const c = group.cloneNode(true); c.classList.add("mvm-clone"); c.setAttribute("aria-hidden", "true"); inner.appendChild(c); clones.push(c); }
    };
    r.fill = fill; fill();
    const enter = () => (r.hoverT = 0.12), leave = () => (r.hoverT = 1);
    row.addEventListener("pointerenter", enter); row.addEventListener("pointerleave", leave);
    offs.push(() => { row.removeEventListener("pointerenter", enter); row.removeEventListener("pointerleave", leave); });
    return r;
  });

  // start in the middle so you can scroll both ways; recentre near the ends
  const centre = () => (vp.scrollHeight - vp.clientHeight) / 2;
  vp.scrollTop = centre();
  let lastTop = vp.scrollTop, lastT = 0, vel = 0, skew = 0, dir = 1, hudT = 0;

  const stop = loopWhileVisible(demo, (t) => {
    const dt = lastT ? Math.min(0.05, t - lastT) : 0.016; lastT = t;
    const top = vp.scrollTop;
    const delta = top - lastTop;
    const max = vp.scrollHeight - vp.clientHeight;
    const inst = dt > 0 ? delta / dt : 0;
    vel = lerp(vel, inst, 0.18);
    if (Math.abs(delta) > 0.5) dir = Math.sign(delta);
    lastTop = top;
    if (top < 400 || top > max - 400) { const c = centre(); vp.scrollTop = c; lastTop = c; }
    const sv = Math.abs(vel);
    skew = lerp(skew, clamp(-vel * 0.004 * maxSkew / 10 * 2.2, -maxSkew, maxSkew), 0.12);
    for (const r of rows) {
      r.hover = lerp(r.hover, r.hoverT, 0.08);
      const base = rm ? 0 : r.speed;
      const scrollPush = rm ? delta * Math.sign(r.speed) : 0;
      const v = base * (1 + sv * boost) * dir * r.hover;
      r.x -= v * dt + scrollPush;
      r.x = ((r.x % r.w) - r.w) % r.w; // wrap into (-w, 0]
      r.inner.style.transform = `translate3d(${r.x.toFixed(2)}px,0,0) skewX(${(skew * Math.sign(r.speed)).toFixed(2)}deg)`;
    }
    if (hudV && t - hudT > 0.1) { hudT = t; hudV.textContent = Math.round(Math.abs(vel)); }
  });

  const ro = new ResizeObserver(() => rows.forEach((r) => r.fill()));
  ro.observe(demo);
  return () => {
    stop(); ro.disconnect(); offs.forEach((f) => f());
    clones.forEach((c) => c.remove());
    rows.forEach((r) => (r.inner.style.transform = ""));
  };
}
