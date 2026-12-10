import { clamp, reduced } from "../../js/core.js";

// Semaphore Status — a two-arm upper-quadrant semaphore as a status indicator, fail-safe like the real one.
// Each arm (with its spectacle casting) is a rigid body about its pivot: I·θ'' = Kw·max(0, θw − θ) − G·cos θ − c·θ'.
// The wire is a one-sided spring from the signal lever (θw = u·WIRE): it can pull an arm up to clear but never push
// it down — danger is gravity. The danger stop is a hard contact with restitution e, so a released arm bangs down
// and bounces a few times; the clear stop is soft. Levers travel on a critically damped "signalman" spring, and
// the frame is interlocked: the distant lever can't be reversed unless the home lever is, and the home lever is
// locked reversed while the distant one is pulled. The lamp colour is the overlap of each lens with the lamp.

const NS = "http://www.w3.org/2000/svg";
const PX = 208, ARM = 132;
const ARMS = [{ y: 150, kind: "home" }, { y: 300, kind: "distant" }];
const LV = [{ x: 64 }, { x: 122 }], LY = 494, LLEN = 66, PHI = 22;
const G = 22, KW = 560, DAMP = 0.9, E = 0.48, CLEAR = 0.8, WIRE = 0.9;
const LENS = [32, 16];
const STEP = 1 / 240;
const COPY = {
  operational: { t: "All clear, <em>full speed.</em>", s: "Every service is answering. Both arms are off; the line is yours.", rows: ["clear", "clear", "clear"] },
  degraded: { t: "Running, <em>carefully.</em>", s: "Checkout is slow in one region. Trains are moving; expect the next signal at caution.", rows: ["clear", "slow · eu-west", "clear"] },
  outage: { t: "Stopped, <em>for now.</em>", s: "Checkout is down. The home arm dropped by itself the moment we let go; we're on it.", rows: ["clear", "down · all regions", "queued"] },
};
const ORDER = ["operational", "degraded", "outage"];
const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

export default function mount(root) {
  const host = root.querySelector(".ma-semaphore-flags");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const svg = q("[data-sf-svg]"), art = q("[data-sf-art]");
  const radios = [...host.querySelectorAll(".sf-radio")], titleEl = q("[data-sf-title]"), subEl = q("[data-sf-sub]");
  const rowEls = [...host.querySelectorAll("[data-row]")], readout = q("[data-sf-readout]"), live = q("[data-sf-live]");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const mk = (tag, attrs, parent = art) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
  const uid = "sf" + Math.random().toString(36).slice(2, 8);

  /* ---------- build ---------- */
  const defs = mk("defs", {});
  mk("path", { d: `M${PX - 7} 60 H${PX + 7} V${LY - 6} H${PX - 7} Z`, class: "sf-post" });
  for (let y = 80; y < LY - 20; y += 22) mk("path", { d: `M${PX - 7} ${y} L${PX + 7} ${y + 11}`, class: "sf-lattice" });
  mk("path", { d: `M${PX - 12} 54 H${PX + 12} L${PX + 8} 62 H${PX - 8} Z`, class: "sf-cap" });
  mk("path", { d: `M${PX + 7} ${ARMS[0].y - 26} h18 M${PX + 25} ${ARMS[0].y - 32} v60`, class: "sf-ladder" });
  mk("rect", { x: 18, y: LY - 4, width: 272, height: 14, rx: 4, class: "sf-frame" });
  mk("text", { x: 20, y: LY + 26, class: "sf-flbl" }).textContent = "LEVER FRAME";

  const rods = [], arms = ARMS.map((A, k) => {
    const lampX = PX + LENS[0], lampY = A.y + LENS[1];
    mk("rect", { x: lampX - 11, y: lampY - 11, width: 26, height: 22, rx: 5, class: "sf-lamphouse" });
    const gr = mk("radialGradient", { id: `${uid}-glow${k}` }, defs);
    const stops = [[0, 0.85], [0.3, 0.32], [1, 0]].map(([o, a]) => mk("stop", { offset: String(o), "stop-color": "#fff", "stop-opacity": String(a) }, gr));
    const halo = mk("circle", { cx: lampX, cy: lampY, r: 34, fill: `url(#${uid}-glow${k})`, class: "sf-halo" });
    const lamp = mk("circle", { cx: lampX, cy: lampY, r: 6.5, class: "sf-lamp" });
    rods.push(mk("path", { d: "", class: "sf-rod" }));
    const g = mk("g", { class: "sf-arm sf-" + A.kind });
    const tip = A.kind === "distant" ? `L${-ARM} -11 L${-ARM + 14} 0 L${-ARM} 11` : `L${-ARM} -11 L${-ARM} 11`;
    mk("path", { d: `M-8 -11 ${tip} L-8 11 Z`, class: "sf-blade" }, g);
    mk("path", { d: A.kind === "distant" ? `M${-ARM + 26} -11 l-10 11 l10 11 h7 l-10 -11 l10 -11 Z` : `M${-ARM + 20} -11 h10 v22 h-10 Z`, class: "sf-mark" }, g);
    const [cx, cy] = rot(LENS, -CLEAR);
    mk("path", { d: `M0 0 L${LENS[0]} ${LENS[1]} M0 0 L${cx.toFixed(1)} ${cy.toFixed(1)}`, class: "sf-spec-arm" }, g);
    mk("circle", { cx: LENS[0], cy: LENS[1], r: 10, class: "sf-lens sf-lens-on" }, g);
    mk("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: 10, class: "sf-lens sf-lens-off" }, g);
    mk("circle", { r: 7, class: "sf-hub" }, g);
    const hit = mk("path", { d: `M-${ARM} -24 H18 V24 H-${ARM} Z`, class: "sf-armhit" }, g);
    hit.dataset.arm = k;
    return { ...A, g, lamp, halo, stops, lampX, lampY, th: 0, w: 0, onC: A.kind === "home" ? [255, 77, 61] : [255, 190, 46], offC: [208, 255, 65] };
  });
  const levers = LV.map((L, k) => {
    const g = mk("g", { class: "sf-lever sf-lv" + k, tabindex: "0", role: "switch", "aria-checked": "false", "aria-label": k === 0 ? "Home signal lever" : "Distant signal lever" });
    mk("path", { d: `M-3.5 0 L-2.5 ${-LLEN} H2.5 L3.5 0 Z`, class: "sf-lv-rod" }, g);
    mk("rect", { x: -7, y: -LLEN - 18, width: 14, height: 22, rx: 7, class: "sf-lv-grip" }, g);
    mk("rect", { x: -18, y: -LLEN - 30, width: 36, height: LLEN + 40, fill: "transparent", class: "sf-lv-hit" }, g);
    mk("circle", { cx: L.x, cy: LY + 3, r: 5, class: "sf-lv-pivot" });
    mk("text", { x: L.x, y: LY - LLEN - 34, "text-anchor": "middle", class: "sf-lv-lbl" }).textContent = k === 0 ? "HOME" : "DIST";
    return { ...L, g, phi: -PHI, pw: 0, target: -PHI, drag: null, refuse: 0 };
  });

  /* ---------- state ---------- */
  let status = ORDER.includes(host.dataset.status) ? host.dataset.status : "degraded";
  let shownStatus = status, raf = 0, last = 0, acc = 0, visible = true, quiet = 0;
  const u = (lv) => (lv.phi + PHI) / (2 * PHI);
  const targetsFor = (s) => [s === "outage" ? -PHI : PHI, s === "operational" ? PHI : -PHI];
  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };

  const limits = (k) => { // interlocking
    if (k === 1 && u(levers[0]) < 0.92) return [-PHI, -PHI + 5];
    if (k === 0 && u(levers[1]) > 0.1) return [PHI - 5, PHI];
    return [-PHI, PHI];
  };
  const shown = () => {
    const h = arms[0].th, d = arms[1].th;
    if (h < 0.25) return "outage";
    if (h > 0.6 && d < 0.25) return "degraded";
    if (h > 0.6 && d > 0.6) return "operational";
    return null;
  };
  const texts = () => {
    radios.forEach((r) => { const sel = r.dataset.v === status; r.setAttribute("aria-checked", String(sel)); r.tabIndex = sel ? 0 : -1; });
    const c = COPY[status];
    titleEl.innerHTML = c.t; subEl.textContent = c.s;
    rowEls.forEach((el, i) => { el.textContent = c.rows[i]; el.dataset.state = c.rows[i] === "clear" ? "ok" : c.rows[i].startsWith("down") ? "bad" : "warn"; });
    host.dataset.state = status;
    levers.forEach((lv, k) => lv.g.setAttribute("aria-checked", String(lv.target > 0)));
  };

  const set = (s, quietly) => {
    if (!ORDER.includes(s)) return;
    status = s;
    const [a, b] = targetsFor(s);
    levers[0].target = a; levers[1].target = b;
    if (RM) { levers.forEach((lv) => { lv.phi = lv.target; lv.pw = 0; }); arms.forEach((A, k) => { A.th = u(levers[k]) > 0.5 ? CLEAR : 0; A.w = 0; }); }
    texts(); if (!quietly) host.dispatchEvent(new CustomEvent("sf:status", { bubbles: true, detail: { status: s } }));
    render(); kick();
  };
  const fromLevers = () => { const h = levers[0].target > 0, d = levers[1].target > 0; return !h ? "outage" : d ? "operational" : "degraded"; };

  /* ---------- physics ---------- */
  const step = (h) => {
    levers.forEach((lv, k) => {
      const [lo, hi] = limits(k);
      if (lv.drag) { const p = clamp(lv.drag.phi, lo, hi); lv.pw = (p - lv.phi) / h * 0.2; lv.phi += (p - lv.phi) * 0.35; }
      else {
        const tg = clamp(lv.target, lo, hi), K = 120, C = 2 * Math.sqrt(K);
        lv.pw += (K * (tg - lv.phi) - C * lv.pw) * h; lv.phi += lv.pw * h;
        if (lv.phi < lo) { lv.phi = lo; lv.pw = 0; } if (lv.phi > hi) { lv.phi = hi; lv.pw = 0; }
      }
    });
    arms.forEach((A, k) => {
      const tw = u(levers[k]) * WIRE;
      const a = KW * Math.max(0, tw - A.th) - G * Math.cos(A.th) - DAMP * A.w;
      A.w += a * h; A.th += A.w * h;
      if (A.th < 0) { A.th = 0; A.w = A.w < -0.5 ? -A.w * E : 0; if (Math.abs(A.w) > 0.8) thump(A); }
      if (A.th > CLEAR) { A.th = CLEAR; A.w = A.w > 0.6 ? -A.w * 0.18 : Math.min(A.w, 0); }
    });
  };
  const thump = (A) => { A.g.classList.remove("is-thump"); void A.g.getBBox?.(); A.g.classList.add("is-thump"); };

  const render = () => {
    levers.forEach((lv) => lv.g.setAttribute("transform", `translate(${lv.x} ${LY}) rotate(${lv.phi.toFixed(2)})`));
    arms.forEach((A, k) => {
      const deg = (A.th * 180) / Math.PI;
      A.g.setAttribute("transform", `translate(${PX} ${A.y}) rotate(${deg.toFixed(2)})`);
      const [ox, oy] = rot(LENS, A.th), [fx, fy] = rot(rot(LENS, -CLEAR), A.th);
      const wOn = clamp(1 - Math.hypot(ox - LENS[0], oy - LENS[1]) / 15, 0, 1), wOff = clamp(1 - Math.hypot(fx - LENS[0], fy - LENS[1]) / 15, 0, 1);
      const c = A.onC.map((v, i) => Math.round(54 + (v - 54) * wOn + (A.offC[i] - 54) * wOff));
      const col = `rgb(${c[0]},${c[1]},${c[2]})`;
      if (col !== A.col) { A.col = col; A.lamp.setAttribute("fill", col); A.stops.forEach((st) => st.setAttribute("stop-color", col)); }
      A.halo.setAttribute("opacity", (0.2 + 0.8 * Math.max(wOn, wOff)).toFixed(2));
      // down-rod from the spectacle crank to the frame
      const [rx, ry] = rot([20, 26], A.th);
      rods[k].setAttribute("d", `M${(PX + rx).toFixed(1)} ${(A.y + ry).toFixed(1)} L${PX + 20 + 4 * k} ${LY - 6} L${levers[k].x + Math.sin((levers[k].phi * Math.PI) / 180) * 26} ${LY - 6}`);
    });
    if (readout) readout.textContent = `home ${arms[0].th > 0.4 ? "off" : "on"} · distant ${arms[1].th > 0.4 ? "off" : "on"}`;
  };

  const settled = () => levers.every((lv) => !lv.drag && Math.abs(lv.pw) < 0.05 && Math.abs(lv.phi - clamp(lv.target, ...limits(levers.indexOf(lv)))) < 0.05) &&
    arms.every((A) => Math.abs(A.w) < 0.02 && (A.th === 0 || A.th === CLEAR || Math.abs(A.w) < 0.005));

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    const s = shown();
    quiet = settled() ? quiet + 1 : 0;
    if (s && s !== shownStatus && quiet > 2) { shownStatus = s; say(`Signal shows ${s}: ${s === "outage" ? "home arm at danger" : s === "degraded" ? "distant arm at caution" : "both arms off"}.`); }
    if (quiet > 8) return;
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  function kick() {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  }

  /* ---------- input ---------- */
  radios.forEach((r) => on(r, "click", () => set(r.dataset.v)));
  on(q("[data-sf-radios]"), "keydown", (e) => {
    const i = ORDER.indexOf(status), m = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!m) return; e.preventDefault();
    const n = ORDER[(i + m + 3) % 3]; set(n); radios[ORDER.indexOf(n)].focus();
  });
  const svgPt = (e) => { const r = svg.getBoundingClientRect(), s = 300 / r.width; return [(e.clientX - r.left) * s, (e.clientY - r.top) * s]; };
  const refuse = (k) => {
    const lv = levers[k]; lv.g.classList.remove("is-refuse"); void lv.g.getBBox?.(); lv.g.classList.add("is-refuse");
    lv.pw += lv.target > 0 ? 40 : -40;
    say(k === 1 ? "Distant lever is locked: clear the home signal first." : "Home lever is locked while the distant signal is off.");
    kick();
  };
  const toggleLever = (k) => {
    const lv = levers[k], want = lv.target > 0 ? -PHI : PHI;
    if (k === 1 && want > 0 && levers[0].target < 0) return refuse(1);
    if (k === 0 && want < 0 && levers[1].target > 0) return refuse(0);
    lv.target = want; status = fromLevers(); texts();
    host.dispatchEvent(new CustomEvent("sf:status", { bubbles: true, detail: { status } }));
    if (RM) set(status, true); else kick();
  };
  levers.forEach((lv, k) => {
    on(lv.g, "pointerdown", (e) => {
      if (e.button > 0) return;
      e.preventDefault(); lv.g.focus({ preventScroll: true });
      const [x, y] = svgPt(e);
      lv.drag = { id: e.pointerId, phi: lv.phi, x0: x, y0: y, moved: false };
      try { lv.g.setPointerCapture(e.pointerId); } catch {}
      kick();
    });
    on(lv.g, "pointermove", (e) => {
      if (!lv.drag || e.pointerId !== lv.drag.id) return;
      const [x, y] = svgPt(e);
      if (Math.hypot(x - lv.drag.x0, y - lv.drag.y0) > 4) lv.drag.moved = true;
      lv.drag.phi = clamp((Math.atan2(x - lv.x, LY - y) * 180) / Math.PI, -PHI, PHI);
      if (RM) { lv.phi = clamp(lv.drag.phi, ...limits(k)); render(); }
      kick();
    });
    const up = (e) => {
      if (!lv.drag || (e && e.pointerId !== lv.drag.id)) return;
      const d = lv.drag; lv.drag = null;
      try { lv.g.releasePointerCapture(d.id); } catch {}
      if (!d.moved) { toggleLever(k); return; }
      const want = lv.phi > 0 ? PHI : -PHI, [lo, hi] = limits(k);
      if (d.phi > 0 && hi < 0) { lv.target = -PHI; refuse(k); return; }
      if (d.phi < 0 && lo > 0) { lv.target = PHI; refuse(k); return; }
      lv.target = want; status = fromLevers(); texts();
      host.dispatchEvent(new CustomEvent("sf:status", { bubbles: true, detail: { status } }));
      if (RM) set(status, true); else kick();
    };
    on(lv.g, "pointerup", up); on(lv.g, "pointercancel", up); on(lv.g, "lostpointercapture", up);
    on(lv.g, "keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggleLever(k); } });
  });
  on(art, "click", (e) => { // a knock on the arm makes it jump on its stop
    const h = e.target.closest(".sf-armhit"); if (!h || RM) return;
    const A = arms[+h.dataset.arm]; A.w += A.th > 0.4 ? -1.4 : 2.6; kick();
  });

  host.__sf = { set: (s) => set(s), get status() { return status; }, get arms() { return arms.map((A) => +A.th.toFixed(3)); } };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });

  // start at danger and let the levers clear to the initial status — the reveal is the signal being pulled off
  set(status, true);
  if (RM) shownStatus = status;

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    art.replaceChildren();
    delete host.dataset.state;
    delete host.__sf;
  };
}
