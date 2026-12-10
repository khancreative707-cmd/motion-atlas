import { clamp, reduced } from "../../js/core.js";

// Stamp Perforation — an image picker on a sheet of stamps. Every stamp is a rigid plate held to the sheet by
// the little paper bridges between its perforation holes. Each frame the plate's pose (lift z0 and slopes a, b,
// so z = z0 + a·x + b·y) is the least-squares equilibrium of those bridge springs against your finger (a 3×3
// linear solve), and the plate chases that pose on an under-damped spring. Hover presses the stamp down a hair
// under the pointer, so it tilts toward you; press and pull and the plate lifts, the bridges nearest your pull
// stretch the most and snap first, so the tear runs around the edge from where you pull until the stamp comes
// free and is carried onto the postcard as the chosen cover.

const STEP = 1 / 240;
const PITCH = 12;
const STAMPS = [
  ["dunes", "Dunes, dusk"], ["ocean", "Ocean, 18:40"], ["forest", "Forest, dawn"],
  ["night", "Night, rain"], ["concrete", "Blue hour"], ["stars", "Ridge, stars"],
];

function solve3(M, r) {
  const [a, b, c, d, e, f, g, h, i] = M;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (Math.abs(det) < 1e-12) return [0, 0, 0];
  const x = (r[0] * (e * i - f * h) - b * (r[1] * i - f * r[2]) + c * (r[1] * h - e * r[2])) / det;
  const y = (a * (r[1] * i - f * r[2]) - r[0] * (d * i - f * g) + c * (d * r[2] - r[1] * g)) / det;
  const z = (a * (e * r[2] - r[1] * h) - b * (d * r[2] - r[1] * g) + r[0] * (d * h - e * g)) / det;
  return [x, y, z];
}

export default function mount(root) {
  const host = root.querySelector(".ma-stamp-perforation");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const grid = q("[data-sf-grid]"), box = q("[data-sf-box]"), pcTitle = q("[data-sf-pc-title]");
  const readout = q("[data-sf-readout]"), live = q("[data-sf-live]"), resetBtn = q("[data-sf-reset]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0;
  let SW = 120, SH = 144, chosen = null;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 60); };

  const stamps = STAMPS.map(([img, name], i) => {
    const hole = document.createElement("div"); hole.className = "sf-hole";
    const el = document.createElement("div"); el.className = "sf-stamp";
    el.setAttribute("role", "button"); el.tabIndex = 0; el.setAttribute("aria-label", `${name}. Tear out as the cover.`);
    el.innerHTML = `<span class="sf-shadow"></span><span class="sf-in"><img alt="" decoding="async" draggable="false"><span class="sf-val">24</span><span class="sf-name"></span><span class="sf-shine"></span></span>`;
    el.querySelector("img").src = new URL(`../../assets/img/${img}-sm.webp`, import.meta.url).href;
    el.querySelector(".sf-name").textContent = name;
    hole.appendChild(el); grid.appendChild(hole);
    return { i, name, hole, el, sh: el.querySelector(".sf-shadow"), shine: el.querySelector(".sf-shine"),
      pose: [0, 0, 0], vel: [0, 0, 0], eq: [0, 0, 0], bridges: [], hover: null, drag: null, auto: 0, state: "on", lastSnap: 0, fly: null, clock: 0 };
  });

  /* ---------- bridges ---------- */
  const makeBridges = (s) => {
    const hw = SW / 2, hh = SH / 2, b = [];
    // one bridge between each pair of holes along every edge (holes sit on the PITCH grid)
    for (let x = -hw + PITCH; x < hw - 1; x += PITCH) { b.push({ x, y: -hh }); b.push({ x, y: hh }); }
    for (let y = -hh + PITCH; y < hh - 1; y += PITCH) { b.push({ x: -hw, y }); b.push({ x: hw, y }); }
    b.forEach((p) => { p.lim = 2.6 + Math.random() * 2.2; p.ok = true; });
    s.bridges = b;
  };

  /* ---------- equilibrium: least squares of bridge springs vs. the finger ---------- */
  const equilibrium = (s) => {
    const M = [1e-3, 0, 0, 0, 1e-3, 0, 0, 0, 1e-3], r = [0, 0, 0];
    const add = (w, x, y, z) => {
      M[0] += w; M[1] += w * x; M[2] += w * y; M[4] += w * x * x; M[5] += w * x * y; M[8] += w * y * y;
      r[0] += w * z; r[1] += w * z * x; r[2] += w * z * y;
    };
    for (const b of s.bridges) if (b.ok) add(1, b.x, b.y, 0);
    let f = null;
    if (s.drag) f = { x: s.drag.gx, y: s.drag.gy, z: s.drag.pull * 0.42, w: 6 };
    else if (s.auto) f = { x: 0, y: -SH * 0.3, z: s.auto, w: 6 };
    else if (s.hover) {
      // hovering presses the stamp in a hair where the pointer is: it dips toward you, held by its bridges
      s.eq = [-0.8, -clamp(s.hover.x / (SW / 2), -1, 1) * 0.07, -clamp(s.hover.y / (SH / 2), -1, 1) * 0.07];
      return;
    }
    if (f) add(f.w, f.x, f.y, f.z);
    M[3] = M[1]; M[6] = M[2]; M[7] = M[5];
    s.eq = solve3(M, r);
  };

  const zAt = (p, x, y) => p[0] + p[1] * x + p[2] * y;

  const stepStamp = (s, h) => {
    s.clock += h;
    if (s.state === "fly") { stepFly(s, h); return; }
    if (s.auto) s.auto += h * 60;
    equilibrium(s);
    const k = s.drag || s.auto ? 700 : 260, z = s.drag || s.auto ? 0.6 : 0.32, c = 2 * z * Math.sqrt(k);
    for (let j = 0; j < 3; j++) { s.vel[j] += (k * (s.eq[j] - s.pose[j]) - c * s.vel[j]) * h; s.pose[j] += s.vel[j] * h; }
    // the most stretched bridge over its limit lets go (one at a time, so the tear travels)
    if ((s.drag || s.auto) && s.clock - s.lastSnap > 0.012) {
      // stretch, plus bending once the plate swings about a line of bridges (a hinge has no stretch, but it creases)
      let worst = null, ex = 0;
      const tilt = Math.hypot(s.pose[1], s.pose[2]), left = s.bridges.filter((b) => b.ok).length / s.bridges.length, bend = (22 + 60 * (1 - left)) * Math.max(0, tilt - 0.18);
      const g = s.drag ? { x: s.drag.gx, y: s.drag.gy } : { x: 0, y: -SH * 0.3 };
      for (const b of s.bridges) {
        if (!b.ok) continue;
        const st = zAt(s.pose, b.x, b.y) + bend - b.lim - Math.hypot(b.x - g.x, b.y - g.y) * 0.004;
        if (st > ex) { ex = st; worst = b; }
      }
      if (worst) { worst.ok = false; s.lastSnap = s.clock; s.vel[0] -= 4; }
      if (!s.bridges.some((b) => b.ok)) free(s);
    }
  };

  /* ---------- free flight onto the postcard (FLIP + spring) ---------- */
  const free = (s) => {
    s.state = "fly";
    const first = s.el.getBoundingClientRect();
    if (s.drag) { try { s.hole.releasePointerCapture(s.drag.id); } catch {} s.drag = null; s.el.classList.remove("is-drag"); }
    s.auto = 0;
    if (chosen && chosen !== s) { const old = chosen; old.el.remove(); old.state = "gone"; }
    chosen = s;
    s.hole.classList.add("is-empty");
    box.textContent = "";
    box.appendChild(s.el);
    s.el.tabIndex = -1; s.el.removeAttribute("role"); s.el.setAttribute("aria-label", `${s.name}, the chosen cover`);
    const lastR = s.el.getBoundingClientRect();
    const sx = first.width / lastR.width, sy = first.height / lastR.height;
    s.fly = { x: first.left - lastR.left + (first.width - lastR.width) / 2, y: first.top - lastR.top + (first.height - lastR.height) / 2, sx, sy, rot: (Math.random() - 0.5) * 0.4, vx: 0, vy: -500, vs: 0, vr: 0, t: 0 };
    s.pose = [0, 0, 0]; s.vel = [0, 0, 0];
    pcTitle.textContent = s.name.toLowerCase();
    syncReadout();
    say(`${s.name} torn out and set as the cover.`);
    host.dispatchEvent(new CustomEvent("sf:pick", { bubbles: true, detail: { index: s.i, name: s.name } }));
    if (RM) { s.fly = null; s.state = "placed"; s.el.style.transform = "rotate(-3deg)"; }
    const next = stamps.find((m) => m.state === "on");
    if (next && (host.contains(document.activeElement) === false || document.activeElement === document.body || !document.activeElement || document.activeElement === s.el)) next.el.focus({ preventScroll: true, focusVisible: false });
  };
  const stepFly = (s, h) => {
    const f = s.fly; f.t += h;
    const k = 120, c = 2 * 0.72 * Math.sqrt(k);
    f.vx += (-k * f.x - c * f.vx) * h; f.vy += (-k * f.y - c * f.vy) * h; f.x += f.vx * h; f.y += f.vy * h;
    const ks = 160, cs = 2 * 0.8 * Math.sqrt(ks);
    f.vs += (-ks * (f.sx - 1) - cs * f.vs) * h; f.sx += f.vs * h; f.sy += (1 - f.sy) * Math.min(1, h * 14);
    f.vr += (-90 * (f.rot + 0.05) - 2 * 0.5 * Math.sqrt(90) * f.vr) * h; f.rot += f.vr * h;
    if (f.t > 0.5 && Math.hypot(f.x, f.y) < 0.3 && Math.abs(f.vx) + Math.abs(f.vy) < 4 && Math.abs(f.vr) < 0.02) { s.fly = null; s.state = "placed"; }
  };

  /* ---------- render ---------- */
  const render = (s) => {
    if (s.state === "fly" && s.fly) {
      const f = s.fly, lift = clamp(Math.hypot(f.x, f.y) / 300, 0, 1);
      s.el.style.transform = `translate3d(${f.x.toFixed(1)}px, ${f.y.toFixed(1)}px, 0) rotate(${f.rot.toFixed(4)}rad) scale(${(f.sx * (1 + lift * 0.12)).toFixed(4)}, ${(f.sy * (1 + lift * 0.12)).toFixed(4)})`;
      s.sh.style.opacity = (0.25 + lift * 0.4).toFixed(3); s.sh.style.transform = `translate(${(6 + lift * 14).toFixed(1)}px, ${(10 + lift * 22).toFixed(1)}px)`;
      s.shine.style.opacity = "0";
      return;
    }
    if (s.state === "placed") { s.el.style.transform = "rotate(-3deg)"; s.sh.style.opacity = "0.25"; s.sh.style.transform = "translate(3px, 5px)"; return; }
    const [z0, a, b] = s.pose;
    s.el.style.transform = `perspective(600px) translateZ(${z0.toFixed(2)}px) rotateX(${Math.atan(b).toFixed(4)}rad) rotateY(${(-Math.atan(a)).toFixed(4)}rad)`;
    const lift = clamp(z0 / 14, 0, 1);
    s.sh.style.opacity = (lift * 0.6).toFixed(3);
    s.sh.style.transform = `translate(${(a * 120 + lift * 4).toFixed(1)}px, ${(b * 120 + lift * 8).toFixed(1)}px)`;
    // a soft sheen slides across with the tilt
    const tilt = Math.hypot(a, b);
    s.shine.style.opacity = clamp(tilt * 14, 0, 0.6).toFixed(3);
    s.shine.style.background = `linear-gradient(${(Math.atan2(b, a) * 180 / Math.PI + 90).toFixed(1)}deg, rgba(255,255,255,.9), transparent 55%)`;
    s.el.style.zIndex = z0 > 0.3 ? "3" : "";
  };

  /* ---------- loop ---------- */
  const busy = (s) => s.state === "fly" || s.drag || s.auto || s.hover || s.pose.some((v, j) => Math.abs(v - s.eq[j]) > 1e-4) || s.vel.some((v) => Math.abs(v) > 1e-3);
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    const act = stamps.filter(busy);
    if (RM) {
      for (const s of act) {
        if (s.state === "fly") continue;
        if (s.auto || (s.drag && s.drag.pull > 26)) { s.bridges.forEach((b) => (b.ok = false)); free(s); continue; }
        equilibrium(s); s.pose = s.hover && !s.drag ? [0, 0, 0] : [...s.eq]; s.vel = [0, 0, 0]; if (!s.drag) s.eq = [...s.pose];
      }
    } else { acc += dt; while (acc >= STEP) { for (const s of act) stepStamp(s, STEP); acc -= STEP; } }
    for (const s of act) render(s);
    quiet = act.length ? 0 : quiet + 1;
    if (quiet < 4 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  /* ---------- input ---------- */
  stamps.forEach((s) => {
    const local = (e) => { const r = s.hole.getBoundingClientRect(); return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }; };
    on(s.hole, "pointerdown", (e) => {
      if (e.button > 0 || s.state !== "on") return;
      e.preventDefault(); s.el.focus({ preventScroll: true, focusVisible: false });
      const p = local(e);
      s.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, gx: clamp(p.x, -SW / 2, SW / 2), gy: clamp(p.y, -SH / 2, SH / 2), pull: 0, moved: 0 };
      try { s.hole.setPointerCapture(e.pointerId); } catch {}
      s.el.classList.add("is-drag"); kick();
    });
    on(s.hole, "pointermove", (e) => {
      if (s.state !== "on") return;
      if (!s.drag) { if (e.pointerType === "mouse") { s.hover = local(e); kick(); } return; }
      if (e.pointerId !== s.drag.id) return;
      const d = Math.hypot(e.clientX - s.drag.x0, e.clientY - s.drag.y0);
      s.drag.pull = d; s.drag.moved = Math.max(s.drag.moved, d); kick();
    });
    on(s.hole, "pointerleave", () => { s.hover = null; kick(); });
    const up = (e) => {
      if (!s.drag || (e && e.pointerId !== s.drag.id)) return;
      const tap = s.drag.moved < 4;
      try { s.hole.releasePointerCapture(s.drag.id); } catch {}
      s.drag = null; s.el.classList.remove("is-drag");
      const left = s.bridges.filter((b) => b.ok).length / s.bridges.length;
      if ((tap || left < 0.45) && s.state === "on") { s.auto = Math.max(1, s.pose[0]); }   // a tap, or a stamp mostly torn, finishes by itself
      kick();
    };
    on(s.hole, "pointerup", up); on(s.hole, "pointercancel", up); on(s.hole, "lostpointercapture", up);   // the hole stays put while the stamp tilts, so it owns the pointer
    on(s.el, "keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && s.state === "on") { e.preventDefault(); s.auto = 1; kick(); } });
  });

  const syncReadout = () => {
    const n = stamps.filter((s) => s.state === "on").length;
    readout.textContent = `${n} on the sheet${chosen ? " · 1 on the card" : ""}`;
  };
  on(resetBtn, "click", () => {
    stamps.forEach((s) => {
      s.state = "on"; s.fly = null; s.drag = null; s.auto = 0; s.hover = null; s.pose = [0, 0, 0]; s.vel = [0, 0, 0]; s.eq = [0, 0, 0];
      s.hole.classList.remove("is-empty"); s.hole.appendChild(s.el);
      s.el.tabIndex = 0; s.el.setAttribute("role", "button"); s.el.setAttribute("aria-label", `${s.name}. Tear out as the cover.`);
      s.el.style.transform = ""; s.el.style.zIndex = ""; s.sh.style.opacity = "0"; s.shine.style.opacity = "0";
      makeBridges(s);
    });
    chosen = null;
    box.innerHTML = "<span>place<br>stamp<br>here</span>";
    pcTitle.textContent = "none yet";
    syncReadout(); say("A fresh sheet of six stamps.");
  });

  /* ---------- layout ---------- */
  const layout = () => {
    // measure the card (fixed by its own width), not the layout, which the stamps themselves can push wider
    const cardEl = q(".sf-card"), cs = getComputedStyle(cardEl);
    const card = { width: cardEl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) };
    if (!card.width) return;
    const narrow = card.width < 600;
    const avail = narrow ? card.width - 26 : Math.min(card.width * 0.56, 420);
    const w = Math.max(72, Math.floor(avail / 3 / PITCH) * PITCH);
    const h = Math.round((w * 1.2) / PITCH) * PITCH;
    if (w === SW && h === SH && stamps[0].bridges.length) return;
    SW = w; SH = h;
    host.style.setProperty("--sf-w", SW + "px"); host.style.setProperty("--sf-h", SH + "px");
    const bw = Math.max(60, Math.round((SW * 0.8) / PITCH) * PITCH), bh = Math.round((bw * 1.2) / PITCH) * PITCH;
    host.style.setProperty("--sf-bw", bw + "px"); host.style.setProperty("--sf-bh", bh + "px");
    stamps.forEach((s) => { if (s.state === "on") makeBridges(s); });
  };
  const ro = new ResizeObserver(layout); ro.observe(q(".sf-card"));
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  layout(); stamps.forEach(makeBridges); syncReadout();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    stamps.forEach((s) => { if (s.drag) { try { s.hole.releasePointerCapture(s.drag.id); } catch {} } s.hole.remove(); s.el.remove(); });
  };
}
