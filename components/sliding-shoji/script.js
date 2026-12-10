import { clamp, reduced } from "../../js/core.js";

// Sliding Shoji — four panels on two tracks (panel i rides track i % 2), positions in bay units 0..3.
// Each panel: mass on rollers. Driven toward a target by a damped spring (the "hand"), or coasting free with rolling
// friction after a fling. Same-track panels collide (inelastic), rails end in stops that knock the frame on hard hits.
// The tab is the bay that is open: chosen directly, or the most-uncovered bay once a flung panel comes to rest.

const img = (n) => new URL(`../../assets/img/${n}-sm.webp`, import.meta.url).href;
const ROOMS = [
  { id: "garden", t: "Garden", title: "Garden room", img: img("forest"), line: "moss, maples and one stone lantern that does all the work.", meta: "8 mats · north light" },
  { id: "tea", t: "Tea", title: "Tea room", img: img("sculpture"), line: "a single vase and a great deal of considered silence.", meta: "4½ mats · east" },
  { id: "bath", t: "Bath", title: "Cedar bath", img: img("ocean"), line: "a cedar tub, the sea, and no reason to check your phone.", meta: "onsen · south" },
  { id: "study", t: "Study", title: "Study", img: img("hall"), line: "a desk that faces a wall, on purpose. you'll thank it.", meta: "6 mats · west" },
];
let uid = 0;

export default function mount(root) {
  const host = root.querySelector(".ma-sliding-shoji");
  if (!host) return () => {};
  const $ = (s) => host.querySelector(s);
  const tabsEl = $("[data-ss-tabs]"), frame = $("[data-ss-frame]"), roomsEl = $("[data-ss-rooms]"), panelsEl = $("[data-ss-panels]");
  const panel = $("[data-ss-panel]"), copy = panel.querySelector(".ss-copy"), roomEl = $("[data-ss-room]"), lineEl = $("[data-ss-line]");
  const rmeta = $("[data-ss-roommeta]"), metaEl = $("[data-ss-meta]"), live = $("[data-ss-live]"), book = $("[data-ss-book]");
  const RM = reduced(), id = `ss${++uid}${Math.random().toString(36).slice(2, 6)}`;
  const offs = []; const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  // ---- build
  const tabs = ROOMS.map((r, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "ss-tab"; b.setAttribute("role", "tab");
    b.id = `${id}-tab-${i}`; b.setAttribute("aria-controls", `${id}-panel`); b.innerHTML = `<span class="n">0${i + 1}</span><span class="t">${r.t}</span>`;
    tabsEl.appendChild(b); return b;
  });
  panel.id = `${id}-panel`;
  const bays = ROOMS.map((r) => { const d = document.createElement("div"); d.className = "ss-bay"; d.style.backgroundImage = `url(${r.img})`; roomsEl.appendChild(d); return d; });
  const doors = [0, 1, 2, 3].map((i) => {
    const d = document.createElement("div"); d.className = `ss-door ${i % 2 ? "front" : "back"} ${i % 2 ? "odd" : "even"}`;
    d.innerHTML = `<div class="ss-behind">${ROOMS.map((r) => `<i style="background-image:url(${r.img})"></i>`).join("")}</div><div class="ss-paper"></div><span class="ss-pull"></span>`;
    panelsEl.appendChild(d); return { el: d, behind: d.firstElementChild };
  });

  // ---- physics state
  const X = new Float64Array([0, 1, 2, 3]), V = new Float64Array(4), T = new Float64Array([0, 1, 2, 3]);
  const free = [false, false, false, false];
  let active = -1, bayW = 100, raf = 0, last = 0, visible = true, drag = null, shake = 0, shakeV = 0, settleFree = false;
  const K = 46, C = 2 * Math.sqrt(K) * 0.82, MU = 1.1, B = 0.9;
  const config = (k) => { const t = [0, 1, 2, 3]; t[k] = k < 3 ? k + 1 : 2; return t; };

  const openFrac = (b) => {
    const iv = []; for (let i = 0; i < 4; i++) { const a = Math.max(b, X[i]), z = Math.min(b + 1, X[i] + 1); if (z > a) iv.push([a, z]); }
    iv.sort((p, q) => p[0] - q[0]); let cov = 0, end = b;
    for (const [a, z] of iv) { if (z <= end) continue; cov += z - Math.max(a, end); end = z; }
    return 1 - cov;
  };

  const layout = () => { bayW = frame.clientWidth / 4; doors.forEach((d) => { d.behind.style.width = frame.clientWidth + "px"; }); render(); };
  const render = () => {
    for (let i = 0; i < 4; i++) {
      const px = X[i] * bayW; doors[i].el.style.transform = `translate3d(${px.toFixed(2)}px,0,0)`;
      doors[i].behind.style.transform = `translate3d(${(-px - 5).toFixed(2)}px,0,0)`;
    }
    for (let b = 0; b < 4; b++) { const o = openFrac(b); bays[b].style.setProperty("--ss-lit", (0.5 + o * 0.5).toFixed(3)); bays[b].style.setProperty("--ss-glow", o.toFixed(3)); }
    frame.style.transform = shake ? `translate3d(${shake.toFixed(2)}px,0,0)` : "";
  };

  const knock = (v) => { if (RM) return; shakeV += clamp(v, -6, 6) * 9; };
  const step = (h) => {
    for (let i = 0; i < 4; i++) {
      let F;
      if (drag && drag.i === i) F = 900 * (drag.x - X[i]) - 2 * Math.sqrt(900) * 0.9 * V[i];
      else if (free[i]) F = -B * V[i] - (Math.abs(V[i]) > 1e-4 ? Math.sign(V[i]) * MU : 0);
      else F = K * (T[i] - X[i]) - C * V[i] - (Math.abs(V[i]) > 1e-3 ? Math.sign(V[i]) * 0.12 : 0);
      V[i] += F * h; X[i] += V[i] * h;
      if (free[i] && Math.abs(V[i]) < MU * h * 1.5) V[i] = 0;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const [a, b] of [[0, 2], [1, 3]]) {
        const gap = X[b] - X[a];
        if (gap < 1) {
          const ma = drag && drag.i === a ? 1e6 : 1, mb = drag && drag.i === b ? 1e6 : 1, pen = 1 - gap;
          X[a] -= pen * mb / (ma + mb); X[b] += pen * ma / (ma + mb);
          const rel = V[a] - V[b];
          if (rel > 0) { const e = 0.18, j = (1 + e) * rel / (1 / ma + 1 / mb); V[a] -= j / ma; V[b] += j / mb; if (rel > 1.2) knock(rel * (V[b] > 0 ? 1 : -1) * 0.4); if (free[a] || free[b]) { free[a] = free[b] = true; } }
        }
      }
      for (let i = 0; i < 4; i++) {
        if (X[i] < 0) { if (V[i] < -1.2) knock(V[i]); X[i] = 0; if (V[i] < 0) V[i] = -V[i] * 0.22; }
        if (X[i] > 3) { if (V[i] > 1.2) knock(V[i]); X[i] = 3; if (V[i] > 0) V[i] = -V[i] * 0.22; }
      }
    }
    shakeV += (-900 * shake - 2 * Math.sqrt(900) * 0.28 * shakeV) * h; shake += shakeV * h;
  };

  const tick = (now) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016); last = now;
    for (let k = 0; k < 4; k++) step(dt / 4);
    render();
    const moving = V.some((v) => Math.abs(v) > 0.004);
    if (settleFree && !drag && !free.some((f, i) => f && Math.abs(V[i]) > 0.06)) { settleFree = false; pickOpen(); }
    const atRest = !drag && !moving && !free.some(Boolean) && X.every((x, i) => Math.abs(x - T[i]) < 0.002) && Math.abs(shake) < 0.05 && Math.abs(shakeV) < 0.5;
    if (atRest) { for (let i = 0; i < 4; i++) { X[i] = T[i]; V[i] = 0; } shake = shakeV = 0; render(); last = 0; return; }
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); };

  const announce = (k, quiet) => {
    const r = ROOMS[k];
    tabs.forEach((t, i) => { t.setAttribute("aria-selected", String(i === k)); t.tabIndex = i === k ? 0 : -1; });
    panel.setAttribute("aria-labelledby", tabs[k].id);
    roomEl.textContent = r.title; lineEl.textContent = r.line; rmeta.textContent = r.meta;
    metaEl.textContent = `bay 0${k + 1} · open`;
    book.classList.remove("is-held"); book.textContent = "Hold this room";
    if (!RM) { copy.classList.remove("is-in"); void copy.offsetWidth; copy.classList.add("is-in"); }
    if (!quiet) { live.textContent = `${r.title} open. ${r.meta}.`; host.dispatchEvent(new CustomEvent("ss:change", { bubbles: true, detail: { index: k, id: r.id, title: r.title } })); }
  };
  const select = (k, quiet) => {
    const t = config(k); for (let i = 0; i < 4; i++) { T[i] = t[i]; free[i] = false; }
    if (RM) { for (let i = 0; i < 4; i++) { X[i] = T[i]; V[i] = 0; } render(); bays[k].animate?.([{ opacity: .3 }, { opacity: 1 }], { duration: 260 }); }
    else wake();
    if (k !== active) { active = k; announce(k, quiet); }
  };
  const pickOpen = () => {
    let best = active, bv = -1; for (let b = 0; b < 4; b++) { const o = openFrac(b) + (b === active ? 0.02 : 0); if (o > bv) { bv = o; best = b; } }
    select(best);
  };

  // ---- input: tabs
  tabs.forEach((t, i) => on(t, "click", () => select(i)));
  on(tabsEl, "keydown", (e) => {
    const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; let n = null;
    if (k) n = (active + k + 4) % 4; else if (e.key === "Home") n = 0; else if (e.key === "End") n = 3;
    if (n === null) return; e.preventDefault(); select(n); tabs[n].focus();
  });
  on(book, "click", () => { const held = book.classList.toggle("is-held"); book.textContent = held ? "Held · 24 h" : "Hold this room"; live.textContent = held ? `${ROOMS[active].title} held for 24 hours.` : "Hold released."; });

  // ---- input: drag a door
  doors.forEach((d, i) => {
    on(d.el, "pointerdown", (e) => {
      if (e.button > 0 || RM) return;
      const r = frame.getBoundingClientRect();
      drag = { i, id: e.pointerId, off: (e.clientX - r.left) / bayW - X[i], left: r.left, lastX: e.clientX, lastT: performance.now(), vx: 0 };
      drag.x = X[i]; free[i] = true; d.el.classList.add("is-grab");
      try { d.el.setPointerCapture(e.pointerId); } catch (_) {}
      wake();
    });
    on(d.el, "pointermove", (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const now = performance.now(), dtm = Math.max(1, now - drag.lastT);
      drag.vx = drag.vx * 0.6 + ((e.clientX - drag.lastX) / bayW / (dtm / 1000)) * 0.4; drag.lastX = e.clientX; drag.lastT = now;
      drag.x = clamp((e.clientX - drag.left) / bayW - drag.off, -0.2, 3.2); wake();
    });
    const up = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const { i: di, vx } = drag; drag = null; d.el.classList.remove("is-grab");
      V[di] = clamp(vx, -9, 9); free[di] = true; settleFree = true; wake();
    };
    on(d.el, "pointerup", up); on(d.el, "pointercancel", up);
  });

  const ro = new ResizeObserver(layout); ro.observe(frame);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }); io.observe(host);
  const vis = () => { if (!document.hidden) wake(); }; on(document, "visibilitychange", vis);

  select(0, true); for (let i = 0; i < 4; i++) X[i] = T[i]; layout();
  return () => { offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); raf = 0; tabsEl.innerHTML = ""; roomsEl.innerHTML = ""; panelsEl.innerHTML = ""; frame.style.transform = ""; };
}
