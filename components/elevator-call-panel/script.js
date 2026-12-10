import { clamp, reduced } from "../../js/core.js";

// Elevator Call Panel — floor navigation run by a lift controller.
// Collective control: registered calls are served in the current direction first, then the sweep reverses.
// The car (x in floors) drives a jerk-limited S-curve: a chases ±ACC or 0 at most JERK per second, and starts braking
// when the remaining distance reaches v²/2A + v·A/2J; a final slow re-level creeps onto the sill. A cable-driven
// half-moon indicator follows on an under-damped spring. Doors: o'' = K(target − o) − C·o' with separate speed caps
// for opening and closing; a hand in the gap while closing sends the target back to open (safety edge).

const NS = "http://www.w3.org/2000/svg";
const VMAX = 2.4, ACC = 3, JERK = 9, DWELL = 2200, NF = 6, STEP = 1 / 240;
const NAMES = ["lobby", "reception", "studio", "library", "showroom", "roof"];
const lbl = (f) => (f === 0 ? "G" : String(f));
const angle = (x) => -72 + (x * 144) / (NF - 1);

export default function mount(root) {
  const host = root.querySelector(".ma-elevator-call-panel");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const dial = q("[data-ec-dial]"), needle = q("[data-ec-needle]"), floorsEl = q("[data-ec-floors]");
  const dl = q("[data-ec-dl]"), dr = q("[data-ec-dr]"), gap = q("[data-ec-gap]"), upL = q("[data-ec-up]"), dnL = q("[data-ec-down]");
  const posEl = q("[data-ec-pos]"), speedEl = q("[data-ec-speed]"), queueEl = q("[data-ec-queue]");
  const btns = [...host.querySelectorAll("[data-call]")], openB = q("[data-ec-open]"), closeB = q("[data-ec-close]");
  const readout = q("[data-ec-readout]"), meta = q("[data-ec-meta]"), live = q("[data-ec-live]");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const mk = (tag, attrs, parent = dial) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };

  host.querySelectorAll("[data-img]").forEach((el) => { el.style.backgroundImage = `linear-gradient(180deg, transparent 40%, rgba(10,10,9,.78)), url("${new URL(`../../assets/img/${el.dataset.img}-sm.webp`, import.meta.url).href}")`; });

  /* ---------- dial ---------- */
  const P = [150, 112];
  const pol = (r, a) => { const t = (a * Math.PI) / 180; return [P[0] + r * Math.sin(t), P[1] - r * Math.cos(t)]; };
  const [a0x, a0y] = pol(96, -80), [a1x, a1y] = pol(96, 80);
  mk("path", { d: `M${a0x} ${a0y} A96 96 0 0 1 ${a1x} ${a1y}`, class: "ec-arc" });
  const flbls = [];
  for (let f = 0; f < NF; f++) {
    const a = angle(f), [x0, y0] = pol(88, a), [x1, y1] = pol(98, a), [tx, ty] = pol(112, a);
    mk("line", { x1: x0, y1: y0, x2: x1, y2: y1, class: "ec-tick" });
    const t = mk("text", { x: tx, y: ty + 4, "text-anchor": "middle", class: "ec-flbl" }); t.textContent = lbl(f); flbls.push(t);
  }

  /* ---------- state ---------- */
  let floor = clamp(parseInt(host.dataset.floor, 10) || 0, 0, NF - 1);
  let x = floor, v = 0, a = 0, tgt = null, dir = 0, phase = "parked";
  let o = 1, ov = 0, dT = 1, nth = angle(x), nw = 0, dwellT = 0, holdOpen = false;
  const calls = new Set();
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, lastShown = -1;

  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const order = () => {
    const list = [...calls];
    const ahead = (d) => list.filter((f) => (f - x) * d > 0.001).sort((p, q2) => (p - q2) * d);
    const d = dir || 1;
    return [...ahead(d), ...ahead(-d)];
  };
  const ui = () => {
    btns.forEach((b) => { const f = +b.dataset.call, reg = calls.has(f); b.setAttribute("aria-pressed", String(reg)); b.classList.toggle("is-here", f === floor && phase !== "moving" && phase !== "leveling"); });
    const ord = order();
    queueEl.innerHTML = ord.length ? ord.map((f, i) => `<li${i === 0 ? ' class="is-next"' : ""}>${lbl(f)} · ${NAMES[f]}</li>`).join("") : `<li class="is-empty">no calls · resting at ${lbl(floor)}</li>`;
    if (meta) meta.textContent = `${calls.size} call${calls.size === 1 ? "" : "s"}`;
    upL.classList.toggle("is-on", dir > 0); dnL.classList.toggle("is-on", dir < 0);
    const ds = dT === 1 ? (o > 0.99 ? "doors open" : "doors opening") : o < 0.01 ? "doors shut" : "doors closing";
    if (readout) readout.textContent = phase === "moving" || phase === "leveling" ? `car · ${dir > 0 ? "up" : "down"} to ${lbl(tgt)}` : `car · ${lbl(floor).toLowerCase()} · ${ds}`;
  };

  const brakeDist = (sp) => (sp * sp) / (2 * ACC) + (sp * ACC) / (2 * JERK);
  const depart = () => {
    const ord = order();
    if (!ord.length) { dir = 0; phase = "parked"; ui(); return; }
    tgt = ord[0]; dir = Math.sign(tgt - x); phase = "moving";
    say(`Going ${dir > 0 ? "up" : "down"} · ${lbl(tgt)}.`);
    if (RM) { x = tgt; v = a = 0; arrive(); return; }
    ui(); kick();
  };
  const arrive = () => {
    x = tgt; v = a = 0; floor = tgt; calls.delete(tgt); tgt = null; phase = "parked";
    const nxt = order(); if (!nxt.length) dir = 0; else dir = Math.sign(nxt[0] - x);
    dT = 1; if (RM) { o = 1; ov = 0; }
    say(`Floor ${lbl(floor)}, ${NAMES[floor]}. Doors opening.`);
    host.dispatchEvent(new CustomEvent("ec:arrive", { bubbles: true, detail: { floor, name: NAMES[floor] } }));
    ui(); kick();
  };
  const scheduleClose = (ms) => {
    clearTimeout(dwellT); timers.delete(dwellT);
    dwellT = later(() => { if (holdOpen || phase === "moving") return; if (calls.size) { dT = 0; if (RM) { o = 0; doorsShut(); } ui(); kick(); } }, ms);
  };
  const doorsOpened = () => { if (calls.size) scheduleClose(DWELL); };
  const doorsShut = () => { if (calls.size && phase === "parked") later(depart, RM ? 0 : 160); };
  const call = (f) => {
    f = clamp(f | 0, 0, NF - 1);
    if (f === floor && phase === "parked") { dT = 1; if (RM) o = 1; say(`Already at ${lbl(f)}, ${NAMES[f]}.`); if (calls.size) scheduleClose(DWELL); ui(); kick(); return; }
    if (calls.has(f)) return;
    calls.add(f);
    host.dispatchEvent(new CustomEvent("ec:call", { bubbles: true, detail: { floor: f } }));
    if (phase === "moving" && dir && (f - x) * dir > 0 && (f - tgt) * dir < 0) {     // a call on the way: stop there if we still can
      const sp = v * dir;
      if (Math.abs(f - x) > brakeDist(Math.max(0, sp)) + 0.05) tgt = f;
    }
    say(`${lbl(f)}, ${NAMES[f]}: call registered.`);
    if (phase === "parked") { if (o < 0.01 && dT === 0) depart(); else scheduleClose(RM ? 400 : 700); }
    ui(); kick();
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    if (phase === "moving") {
      const d = tgt - x, s = Math.sign(d) || dir, dist = Math.abs(d), sp = v * s;
      let ad;
      if (dist <= brakeDist(Math.max(0, sp)) + 0.003) ad = -ACC * s;
      else ad = sp < VMAX - 0.01 ? ACC * s : 0;
      if (sp >= VMAX && ad * s > 0) ad = 0;
      a += clamp(ad - a, -JERK * h, JERK * h);
      v += a * h;
      if (v * s < 0 && ad * s < 0) { v = 0; a = 0; }
      x += v * h;
      if (dist < 0.012 || (sp < 0.04 && dist < 0.06) || (tgt - x) * s < 0) phase = "leveling";
    } else if (phase === "leveling") {
      const d = tgt - x;
      v = clamp(d * 6, -0.08, 0.08); a = 0; x += v * h;
      if (Math.abs(d) < 0.0008) arrive();
    }
    // doors
    if (!RM) {
      const K = 90, C = 2 * 0.85 * Math.sqrt(K);
      ov += (K * (dT - o) - C * ov) * h;
      ov = clamp(ov, dT === 1 ? -0.4 : -1.15, 1.9);
      o += ov * h;
      if (o < 0) { o = 0; ov = 0; } if (o > 1) { o = 1; ov = 0; }
    }
    // indicator needle on its cable spring
    const ka = 80, ca = 2 * 0.42 * Math.sqrt(ka);
    nw += (ka * (angle(x) - nth) - ca * nw) * h; nth += nw * h;
  };

  let doorState = o > 0.99 ? "open" : "shut";
  const render = () => {
    dl.style.transform = `translate3d(${(-o * 100).toFixed(2)}%,0,0)`;
    dr.style.transform = `translate3d(${(o * 100).toFixed(2)}%,0,0)`;
    floorsEl.style.transform = `translate3d(0,${((x - (NF - 1)) * 100 / NF).toFixed(3)}%,0)`;
    needle.setAttribute("transform", `rotate(${nth.toFixed(2)} 150 112)`);
    const near = Math.round(x);
    if (near !== lastShown) { lastShown = near; posEl.textContent = lbl(near); flbls.forEach((t, i) => t.classList.toggle("is-on", i === near)); }
    speedEl.textContent = `${Math.abs(v * 3.5).toFixed(2)} m/s`;
    host.classList.toggle("is-moving", phase === "moving" || phase === "leveling");
    gap.hidden = !(o > 0.02 && phase === "parked");
    const ds = o > 0.99 && dT === 1 ? "open" : o < 0.003 && dT === 0 ? "shut" : "moving";
    if (ds !== doorState) { doorState = ds; if (ds === "open") doorsOpened(); if (ds === "shut") doorsShut(); ui(); }
  };
  const settled = () => (phase === "parked") && Math.abs(ov) < 0.001 && (o === 0 || o === 1) && Math.abs(nw) < 0.01 && Math.abs(nth - angle(x)) < 0.05;

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 4) { nth = angle(x); nw = 0; render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  function kick() {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  }

  /* ---------- input ---------- */
  btns.forEach((b) => on(b, "click", () => call(+b.dataset.call)));
  const open = () => { if (phase !== "parked") return; dT = 1; if (RM) o = 1; if (calls.size) scheduleClose(DWELL); ui(); kick(); };
  on(openB, "pointerdown", () => { holdOpen = true; open(); });
  const releaseHold = () => { if (!holdOpen) return; holdOpen = false; if (calls.size) scheduleClose(DWELL * 0.6); };
  on(openB, "pointerup", releaseHold); on(openB, "pointerleave", releaseHold); on(openB, "pointercancel", releaseHold);
  on(openB, "click", (e) => { if (e.detail === 0) open(); });
  on(closeB, "click", () => { if (phase !== "parked") return; clearTimeout(dwellT); dT = 0; if (RM) { o = 0; render(); } ui(); kick(); });
  on(gap, "click", () => {
    if (phase !== "parked") return;
    if (dT === 0) { dT = 1; say("Safety edge: doors re-opening."); if (calls.size) scheduleClose(DWELL); }
    ui(); kick();
  });
  on(q("[data-ec-cop]"), "keydown", (e) => {
    if (/^[0-5]$/.test(e.key) || e.key === "g" || e.key === "G") { e.preventDefault(); const f = e.key === "g" || e.key === "G" ? 0 : +e.key; btns.find((b) => +b.dataset.call === f)?.focus(); call(f); }
  });

  host.__ec = { call, open, get floor() { return floor; }, get state() { return { x: +x.toFixed(3), v: +v.toFixed(3), phase, o: +o.toFixed(3), calls: [...calls] }; } };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });
  render(); ui();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    dial.replaceChildren(); queueEl.replaceChildren();
    [dl, dr, floorsEl].forEach((el) => (el.style.transform = ""));
    host.querySelectorAll("[data-img]").forEach((el) => { el.style.backgroundImage = ""; });
    host.classList.remove("is-moving");
    delete host.__ec;
  };
}
