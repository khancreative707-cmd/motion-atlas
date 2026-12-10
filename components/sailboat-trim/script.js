import { clamp, reduced } from "../../js/core.js";

// Sail Trim Tuner — a sweet-spot setting as a mainsail seen from above.
// Wind comes from bearing A (deg from the bow, starboard); A drifts as an OU process while the user is around.
// Boom angle δ: δ'' = Kw·sin(α)·q − c·δ', α = A_app − δ, constrained 0 ≤ δ ≤ δmax(sheet) — the sheet is a one-sided
// rope: the wind pushes the boom out until it goes taut (snatch + small rebound). Drive F(α): 0 when luffing,
// rising to 1 across the sweet band, collapsing when stalled. Boat: v' = 1.4·F − 0.22·v². The sail is a 12-node
// tensioned membrane (ends pinned at mast and clew) pulled toward a camber that grows with lift, with a travelling
// flutter wave from the luff when α is small and leech jitter when stalled. Telltales show the flow on each side.

const NS = "http://www.w3.org/2000/svg";
const M = [200, 150], BOOM = 168, N = 12, STEP = 1 / 120, IDLE = 9000;
const LO = 12, HI = 24;
const rad = (d) => (d * Math.PI) / 180;
const F = (a) => (a <= 4 ? 0 : a < 16 ? (a - 4) / 12 : a <= HI ? 1 : 0.32 + 0.68 * Math.exp(-(a - HI) / 7));
const per = (s) => { const n = 9 * (1 - s) ** 2.2 + 0.25; return n >= 1 ? `${Math.round(n)} a week` : `${Math.max(1, Math.round(n * 4.3))} a month`; };

export default function mount(root) {
  const host = root.querySelector(".ma-sailboat-trim");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const svg = q("[data-sb-svg]"), art = q("[data-sb-art]"), track = q("[data-sb-track]"), fill = q("[data-sb-fill]"), thumb = q("[data-sb-thumb]"), band = q("[data-sb-band]");
  const valEl = q("[data-sb-val]"), speedEl = q("[data-sb-speed]"), stateEl = q("[data-sb-state]");
  const readout = q("[data-sb-readout]"), meta = q("[data-sb-meta]"), live = q("[data-sb-live]");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const mk = (tag, attrs, parent = art) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };

  /* ---------- scene ---------- */
  const streaks = [];
  const sg = mk("g", { class: "sb-streaks" });
  for (let i = 0; i < 18; i++) streaks.push({ el: mk("line", { class: "sb-streak" }, sg), x: Math.random() * 400, y: Math.random() * 400, l: 10 + Math.random() * 16 });
  const wake = mk("path", { class: "sb-wake" });
  const shadow = mk("path", { class: "sb-hull-shadow", d: "M200 74 C238 120 252 190 246 260 C242 300 232 326 226 334 H174 C168 326 158 300 154 260 C148 190 162 120 200 74 Z" });
  const hullG = mk("g", {});
  mk("path", { class: "sb-hull", d: "M200 74 C238 120 252 190 246 260 C242 300 232 326 226 334 H174 C168 326 158 300 154 260 C148 190 162 120 200 74 Z" }, hullG);
  mk("path", { class: "sb-deck", d: "M200 96 C226 134 236 190 232 252 C229 290 222 312 218 318 H182 C178 312 171 290 168 252 C164 190 174 134 200 96 Z" }, hullG);
  mk("rect", { class: "sb-cockpit", x: 182, y: 248, width: 36, height: 56, rx: 10 }, hullG);
  const sheetLine = mk("path", { class: "sb-sheetline" });
  const boomEl = mk("line", { class: "sb-boom" });
  const sail = mk("path", { class: "sb-sail" });
  const tellW = mk("path", { class: "sb-tell sb-tw" }), tellL = mk("path", { class: "sb-tell sb-tl" });
  const mast = mk("circle", { class: "sb-mast", cx: M[0], cy: M[1], r: 5.5 });
  const windG = mk("g", { class: "sb-windg" });
  mk("path", { class: "sb-windarrow", d: "M0 -22 L0 18 M-7 10 L0 20 L7 10" }, windG);
  const windTxt = mk("text", { class: "sb-windtxt", "text-anchor": "middle", y: -30 }, windG);

  /* ---------- state ---------- */
  let s = clamp(parseFloat(host.dataset.sheet), 0, 1); if (Number.isNaN(s)) s = 0.36;
  let A = 48, Ab = 48, dl = 0, dw = 0, v = 1.8, heel = 0.4, t = 0, awake = 1, lastTouch = performance.now(), fade = 1;
  const y = new Float32Array(N), yv = new Float32Array(N);
  let pre = false;
  let stallN = 0, state = "", raf = 0, last = 0, acc = 0, visible = true, quiet = 0;
  const dmax = () => 4 + 76 * s;
  dl = dmax();

  const say = (m) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = m; }, 30); };
  const alpha = () => A - 4 * v / 2.5 - dl;
  const ui = () => {
    const a = alpha();
    const st = a < LO - 4 ? "luffing" : a > HI + 2 ? "stalled" : a < LO ? "nearly · just luffing" : a > HI ? "nearly · just stalling" : "drawing";
    const simple = st.startsWith("nearly") ? (a < LO ? "luffing" : "stalled") : st;
    valEl.textContent = per(s); speedEl.textContent = `${(v * 2.6).toFixed(1)} kn`; stateEl.textContent = st === "drawing" ? "drawing well" : st.replace("nearly · ", "");
    host.dataset.sail = simple === "drawing" ? "draw" : simple === "luffing" ? "luff" : "stall";
    if (st.startsWith("nearly")) host.dataset.sail = "near";
    if (meta) meta.textContent = `α ${Math.round(a)}°`;
    if (readout) readout.textContent = `wind ${Math.round(A)}° · ${simple}`;
    track.setAttribute("aria-valuenow", String(Math.round(s * 100)));
    track.setAttribute("aria-valuetext", `${per(s)}, ${simple === "drawing" ? "drawing well" : simple}`);
    const p = (s * 100).toFixed(2) + "%";
    thumb.style.left = p; fill.style.width = p;
    // where the sweet band sits on the sheet right now
    const sLo = clamp((A - 4 * v / 2.5 - HI - 4) / 76, 0, 1), sHi = clamp((A - 4 * v / 2.5 - LO - 4) / 76, 0, 1);
    band.style.left = (sLo * 100).toFixed(1) + "%"; band.style.width = ((sHi - sLo) * 100).toFixed(1) + "%";
    if (simple !== state) { const prev = state; state = simple; if (prev) say(simple === "drawing" ? `Drawing well at ${per(s)}.` : simple === "luffing" ? "Luffing: too few, nobody notices. Haul in." : "Stalled: too many, everyone mutes. Ease out."); host.dispatchEvent(new CustomEvent("st:trim", { bubbles: true, detail: { sheet: s, state: simple } })); }
  };

  /* ---------- physics ---------- */
  const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += Math.random(); return (u - 3) / Math.sqrt(0.5); };
  const step = (h) => {
    t += h;
    awake = performance.now() - lastTouch < IDLE ? 1 : 0;
    fade += ((awake ? 1 : 0) - fade) * (1 - Math.exp(-h / 1.2));
    if (!RM && awake && !pre) A += (Ab - A) * 0.35 * h + 5 * Math.sqrt(2 * 0.35 * h) * gauss();
    A = clamp(A, 34, 66);
    const Aa = A - 4 * v / 2.5, a = Aa - dl;
    // boom
    if (RM) { dl = Math.min(dmax(), Aa); dw = 0; }
    else {
      dw += (9 * Math.sin(rad(a)) * (0.5 + 0.5 * Math.min(1, v / 2)) * 60 - 3.2 * dw) * h;
      dl += dw * h;
      const mx = dmax();
      if (dl > mx) { dl = mx; if (dw > 6) { dw = -dw * 0.22; snatch(); } else dw = Math.min(dw, 0); }
      if (dl < 0) { dl = 0; dw = Math.max(0, dw); }
    }
    const f = F(a);
    v += (1.4 * f - 0.22 * v * v - 0.05 * v) * h * (RM ? 8 : 1);
    v = Math.max(0, v);
    const side = a <= 4 ? 0 : Math.min(1.3, f + 0.035 * Math.max(0, a - HI));
    heel += (side - heel) * (1 - Math.exp(-h / 0.6));
    // membrane
    const luff = clamp((LO - 2 - a) / 8, 0, 1), stall = clamp((a - HI) / 12, 0, 1);
    stallN += (gauss() * 3 - stallN) * h * 4;
    const depth = a <= 4 ? 2 : 30 * Math.min(1, f * 1.1) + 6 * stall;
    for (let i = 1; i < N - 1; i++) {
      const u = i / (N - 1), shape = Math.sin(Math.PI * u ** 0.75);
      let acc2 = 900 * (y[i - 1] - 2 * y[i] + y[i + 1]) + 40 * (depth * shape - y[i]) - 9 * yv[i];
      if (!RM) {
        acc2 += luff * fade * 4200 * Math.sin(t * 26 - i * 1.1) * (1 - u) * (0.6 + 0.4 * Math.sin(t * 3.1));
        acc2 += stall * fade * 260 * stallN * u * u;
      }
      yv[i] += acc2 * h;
    }
    for (let i = 1; i < N - 1; i++) y[i] += yv[i] * h;
    if (RM) { for (let i = 1; i < N - 1; i++) { const u = i / (N - 1); y[i] = depth * Math.sin(Math.PI * u ** 0.75); yv[i] = 0; } }
    // streaks
    const wx = -Math.sin(rad(A)), wy = Math.cos(rad(A)), sp = 90 * (0.4 + 0.6 * fade);
    for (const k of streaks) { k.x += wx * sp * h; k.y += wy * sp * h; if (k.x < -30) k.x += 460; if (k.x > 430) k.x -= 460; if (k.y > 430) k.y -= 460; if (k.y < -30) k.y += 460; }
  };
  let snatchAt = 0;
  const snatch = () => { const n = performance.now(); if (n - snatchAt < 300) return; snatchAt = n; host.classList.remove("is-snatch"); void host.offsetWidth; host.classList.add("is-snatch"); };

  const render = () => {
    const d = rad(dl), bx = -Math.sin(d), by = Math.cos(d), nx = -Math.cos(d), ny = -Math.sin(d);
    const ex = M[0] + bx * BOOM, ey = M[1] + by * BOOM;
    boomEl.setAttribute("x1", M[0]); boomEl.setAttribute("y1", M[1]); boomEl.setAttribute("x2", ex.toFixed(1)); boomEl.setAttribute("y2", ey.toFixed(1));
    let p = `M${M[0]} ${M[1]}`;
    const pts = [];
    for (let i = 0; i < N; i++) { const u = i / (N - 1), cx = M[0] + bx * BOOM * u + nx * y[i], cy = M[1] + by * BOOM * u + ny * y[i]; pts.push([cx, cy]); if (i) p += ` L${cx.toFixed(1)} ${cy.toFixed(1)}`; }
    sail.setAttribute("d", p + ` L${M[0]} ${M[1]} Z`);
    sheetLine.setAttribute("d", `M${ex.toFixed(1)} ${ey.toFixed(1)} Q${((ex + 200) / 2).toFixed(1)} ${(Math.max(ey, 300) + 10).toFixed(1)} 200 318`);
    // telltales at ~22% chord
    const a = alpha(), luff = clamp((LO - a) / 8, 0, 1), stall = clamp((a - HI) / 10, 0, 1);
    const [tx, ty] = pts[3], fl = RM ? 0 : fade;
    const tell = (el, side, wig, lift) => {
      const ox = tx + nx * 3 * side, oy = ty + ny * 3 * side;
      const ang = Math.atan2(by, bx) + side * rad(lift) + rad(wig * fl * 38 * Math.sin(t * (side > 0 ? 17 : 13) + side));
      const L2 = 24, mx = ox + Math.cos(ang) * L2 * 0.55 + nx * side * wig * 6 * fl * Math.sin(t * 21), my = oy + Math.sin(ang) * L2 * 0.55 + ny * side * wig * 6 * fl * Math.sin(t * 21);
      el.setAttribute("d", `M${ox.toFixed(1)} ${oy.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${(ox + Math.cos(ang) * L2).toFixed(1)} ${(oy + Math.sin(ang) * L2).toFixed(1)}`);
    };
    tell(tellW, -1, luff, luff * 55); tell(tellL, 1, stall, stall * 70);
    // hull heel: narrows and the mast tip leans to leeward
    const hs = 1 - 0.08 * heel;
    hullG.setAttribute("transform", `translate(200 0) scale(${hs.toFixed(3)} 1) translate(-200 0)`);
    shadow.setAttribute("transform", `translate(${(-10 * heel).toFixed(1)} ${(4 + 2 * heel).toFixed(1)})`);
    mast.setAttribute("cx", (M[0] - 9 * heel).toFixed(1));
    const wl = 30 + v * 26;
    wake.setAttribute("d", `M178 330 Q190 ${330 + wl * 0.6} ${172 - v * 6} ${330 + wl} M222 330 Q210 ${330 + wl * 0.6} ${228 + v * 6} ${330 + wl}`);
    wake.style.opacity = Math.min(0.8, v / 2.5).toFixed(2);
    const wxs = -Math.sin(rad(A)), wys = Math.cos(rad(A));
    for (const k of streaks) { k.el.setAttribute("x1", k.x.toFixed(1)); k.el.setAttribute("y1", k.y.toFixed(1)); k.el.setAttribute("x2", (k.x - wxs * k.l).toFixed(1)); k.el.setAttribute("y2", (k.y - wys * k.l).toFixed(1)); }
    windG.setAttribute("transform", `translate(${(200 + Math.sin(rad(A)) * 168).toFixed(1)} ${(200 - Math.cos(rad(A)) * 168).toFixed(1)}) rotate(${A.toFixed(1)})`);
    windTxt.setAttribute("transform", `rotate(${(-A).toFixed(1)} 0 -30)`);
    windTxt.textContent = `wind ${Math.round(A)}°`;
    ui();
  };
  const settled = () => !awake && fade < 0.02 && Math.abs(dw) < 0.05 && Math.abs(1.4 * F(alpha()) - 0.22 * v * v - 0.05 * v) < 0.01 && yv.every((x) => Math.abs(x) < 0.05);

  const tick = (tt) => {
    raf = 0;
    const dt = Math.min(0.05, (tt - last) / 1000 || 1 / 60); last = tt;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 6) return;
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  function kick() {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  }
  const touch = () => { lastTouch = performance.now(); kick(); };

  /* ---------- input ---------- */
  const setS = (n) => { s = clamp(n, 0, 1); touch(); if (RM) { for (let i = 0; i < 40; i++) step(STEP); render(); } };
  let tdrag = null;
  on(track, "pointerdown", (e) => {
    if (e.button > 0) return;
    track.focus({ preventScroll: true }); tdrag = e.pointerId;
    try { track.setPointerCapture(e.pointerId); } catch {}
    const r = track.getBoundingClientRect(); setS((e.clientX - r.left) / r.width);
  });
  on(track, "pointermove", (e) => { if (e.pointerId !== tdrag) return; const r = track.getBoundingClientRect(); setS((e.clientX - r.left) / r.width); });
  const tup = (e) => { if (e.pointerId === tdrag) tdrag = null; };
  on(track, "pointerup", tup); on(track, "pointercancel", tup);
  on(track, "keydown", (e) => {
    const m = { ArrowRight: 0.02, ArrowUp: 0.02, ArrowLeft: -0.02, ArrowDown: -0.02, PageUp: 0.1, PageDown: -0.1 }[e.key];
    if (m != null) { e.preventDefault(); setS(s + m); } else if (e.key === "Home") { e.preventDefault(); setS(0); } else if (e.key === "End") { e.preventDefault(); setS(1); }
  });
  // dragging on the water sets the sheet from the boom angle you point at
  let sdrag = null;
  const fromPoint = (e) => { const r = svg.getBoundingClientRect(), k = 400 / r.width, x = (e.clientX - r.left) * k - M[0], yy = (e.clientY - r.top) * k - M[1]; const d = (Math.atan2(-x, yy) * 180) / Math.PI; setS((d - 4) / 76); };
  on(svg, "pointerdown", (e) => { if (e.button > 0) return; sdrag = e.pointerId; try { svg.setPointerCapture(e.pointerId); } catch {} fromPoint(e); });
  on(svg, "pointermove", (e) => { if (e.pointerId === sdrag) fromPoint(e); else if (e.pointerType === "mouse") touch(); });
  const sup = (e) => { if (e.pointerId === sdrag) sdrag = null; };
  on(svg, "pointerup", sup); on(svg, "pointercancel", sup);

  host.__st = { wind: (deg) => { Ab = A = clamp(deg, 34, 66); touch(); }, set: setS, get state() { return { s: +s.toFixed(2), A: +A.toFixed(1), boom: +dl.toFixed(1), alpha: +alpha().toFixed(1), v: +v.toFixed(2), sail: state }; } };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  // pre-settle so first paint already shows a realistic sail
  pre = true; for (let i = 0; i < 240; i++) step(STEP); pre = false;
  lastTouch = performance.now();
  render(); kick();

  return () => {
    offs.forEach((f2) => f2());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    art.replaceChildren();
    delete host.dataset.sail; host.classList.remove("is-snatch");
    delete host.__st;
  };
}
