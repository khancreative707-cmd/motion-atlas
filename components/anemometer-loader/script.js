import { clamp, reduced } from "../../js/core.js";

// Anemometer Loader — upload throughput as wind on a three-cup anemometer.
// Torque on the rotor is the difference of quadratic drag on the open cups and the round backs:
//   τ = k·[C_CUP·(v − ωr)·|v − ωr| − C_BACK·(v + ωr)·|v + ωr|]·(1 + 0.18·sin 3φ) − b·ω
// so the rotor settles at a tip-speed ratio λ = ωr/v ≈ 0.30 (C 1.4 vs 0.4), spins up fast in a gust (torque grows
// with v²) and coasts through lulls on its inertia; the 3φ ripple is the real cups' torque pulsation. The readout is
// taken from the rotor (ω / λ), exactly like a real anemometer, so it lags and overshoots like one.

const C_CUP = 1.4, C_BACK = 0.4, KD = 0.2, BEARING = 0.09, LAMBDA = 0.303, WIND_PER_MB = 1.6;
const NETS = { "3g": [0.7, 0.35], "4g": [3.2, 0.5], wifi: [9.5, 0.45] };      // mean MB/s, gustiness
const BEAU = [[0.2, "calm"], [1, "light air"], [2.5, "light breeze"], [5, "gentle breeze"], [8, "moderate breeze"], [12, "fresh breeze"], [17, "strong breeze"], [24, "near gale"], [1e9, "gale"]];
const CX = 180, CY = 120, RX = 112, RY = 34, CUP = 23, STEP = 1 / 120;
const NS = "http://www.w3.org/2000/svg";
const beau = (s) => { const i = BEAU.findIndex((b) => s < b[0]); return [i, BEAU[i][1]]; };

export default function mount(root) {
  const host = root.querySelector(".ma-anemometer-loader");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const svg = q("[data-an-svg]"), defs = q("[data-an-defs]"), backG = q("[data-an-back]"), frontG = q("[data-an-front]"), streakG = q("[data-an-streaks]"), orbit = q("[data-an-orbit]");
  const speedEl = q("[data-an-speed]"), beauEl = q("[data-an-beau]"), forceEl = q("[data-an-force]"), prog = q("[data-an-prog]"), barEl = q("[data-an-bar]"), doneEl = q("[data-an-done]"), etaEl = q("[data-an-eta]");
  const readout = q("[data-an-readout]"), live = q("[data-an-live]"), toggle = q("[data-an-toggle]");
  const nets = [...host.querySelectorAll("[data-an-net]")];
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };

  /* ---------- cups + streaks, built once ---------- */
  const uid = "an" + Math.random().toString(36).slice(2, 8);
  const shell = mk("radialGradient", { id: uid + "-cup", cx: "36%", cy: "30%", r: "75%" }, defs);
  [["0", "#f2f1ea"], [".35", "#a9a69b"], [".8", "#3b3a35"], ["1", "#1b1a17"]].forEach(([o, c]) => mk("stop", { offset: o, "stop-color": c }, shell));
  const cups = [0, 1, 2].map(() => {
    const g = document.createElementNS(NS, "g");
    const arm = mk("line", { class: "an-arm", x1: CX, y1: CY }, g);
    const body = mk("circle", { r: CUP, fill: `url(#${uid}-cup)` }, g);
    const mouth = mk("ellipse", { class: "an-mouth", ry: CUP - 1.5 }, g);
    const rim = mk("ellipse", { class: "an-rim", ry: CUP - 1.5 }, g);
    return { g, arm, body, mouth, rim, front: null };
  });
  const streaks = Array.from({ length: 7 }, (_, i) => ({ el: mk("line", { y1: 30 + i * 34, y2: 30 + i * 34 }, streakG), x: (i * 97) % 360, len: 30 + ((i * 37) % 50), y: 30 + i * 34 }));

  /* ---------- state ---------- */
  const total = Math.max(0.1, parseFloat(host.dataset.total) || 148.6);
  let net = NETS[host.dataset.net] ? host.dataset.net : "wifi";
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += rnd(); return (s - 2) * 1.73; };
  let running = false, done = 0, x = NETS[net][0] * 0.6, burst = 1, userGust = 0, fed = null, extProgress = false;
  let phi = 0.4, w = 0, reading = 0, sinceSay = 0, lastBeau = -1, finished = false;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, booted = false, swipe = null;

  const say = (t) => { if (live) live.textContent = t; };
  const throughput = () => {
    if (!running || finished) return userGust;
    if (fed !== null) return fed + userGust;
    return Math.max(0, x * burst) + userGust;
  };

  /* ---------- simulated network ---------- */
  const netStep = (h) => {
    const [m, g] = NETS[net];
    x += 0.9 * (m - x) * h + g * m * Math.sqrt(h) * gauss() * 0.9;
    x = Math.max(m * 0.08, x);
    if (rnd() < 0.55 * h) burst = 1.6 + rnd() * 1.4;            // a gust
    if (rnd() < 0.25 * h) burst = 0.25 + rnd() * 0.25;          // a stall
    burst += (1 - burst) * (1 - Math.exp(-h / 0.7));
  };

  const step = (h) => {
    if (running && !finished && fed === null) netStep(h);
    userGust *= Math.exp(-h / 0.8);
    const V = throughput();
    if (running && !finished && !extProgress) {
      done = Math.min(total, done + V * h);
      if (done >= total) finish();
    }
    const v = V * WIND_PER_MB;
    if (RM) { w = v * LAMBDA; reading = V; return; }
    const a = v - w, b = v + w;
    const tq = KD * (C_CUP * a * Math.abs(a) - C_BACK * b * Math.abs(b)) * (1 + 0.18 * Math.sin(3 * phi)) - BEARING * w - 0.05 * Math.sign(w);
    w = Math.max(0, w + tq * h);
    if (v === 0 && w < 0.015) w = 0;
    phi += w * h;
    reading += (w / 0.24 / WIND_PER_MB - reading)   /* calibrated: bearing drag lowers the effective λ */ * (1 - Math.exp(-h / 0.25));
    for (const s of streaks) { s.x += v * 22 * h; if (s.x > 400) s.x -= 460; }
  };

  const finish = () => {
    finished = true; running = false;
    toggle.textContent = "Again"; toggle.setAttribute("aria-pressed", "false");
    say(`Upload complete: ${total.toFixed(1)} MB.`);
    host.dispatchEvent(new CustomEvent("an:done", { bubbles: true, detail: { total } }));
  };

  /* ---------- render ---------- */
  const render = (dt) => {
    for (let i = 0; i < 3; i++) {
      const c = cups[i], p = phi + (i * 2 * Math.PI) / 3;
      const cx = CX + RX * Math.cos(p), cy = CY + RY * Math.sin(p), depth = Math.sin(p);
      const s = 1 + depth * 0.12;
      const front = depth > 0;
      if (front !== c.front) { c.front = front; (front ? frontG : backG).append(c.g); }
      c.arm.setAttribute("x2", cx.toFixed(1)); c.arm.setAttribute("y2", cy.toFixed(1));
      c.body.setAttribute("cx", cx.toFixed(1)); c.body.setAttribute("cy", cy.toFixed(1)); c.body.setAttribute("r", (CUP * s).toFixed(2));
      // the mouth faces backwards along the rotation; it shows when that faces us
      const nd = -Math.cos(p), nx = Math.sin(p);
      const vis = nd > 0.02;
      c.mouth.style.display = c.rim.style.display = vis ? "" : "none";
      if (vis) {
        const rx = (CUP - 1.5) * s * nd, mx = cx + nx * 2;
        for (const el of [c.mouth, c.rim]) { el.setAttribute("cx", mx.toFixed(1)); el.setAttribute("cy", cy.toFixed(1)); el.setAttribute("rx", Math.max(0.5, rx).toFixed(2)); el.setAttribute("ry", ((CUP - 1.5) * s).toFixed(2)); }
      }
    }
    const V = throughput();
    for (const s of streaks) {
      s.el.setAttribute("x1", s.x.toFixed(1)); s.el.setAttribute("x2", (s.x + s.len * Math.min(1.6, 0.3 + V / 8)).toFixed(1));
      s.el.setAttribute("stroke-opacity", Math.min(0.22, V / 60).toFixed(3));
    }
    orbit.style.strokeOpacity = (0.06 + Math.min(0.2, w * 0.03)).toFixed(3);
    text(dt);
  };
  const text = (dt) => {
    const sp = Math.max(0, reading);
    speedEl.textContent = sp < 10 ? sp.toFixed(1) : sp.toFixed(0);
    const [bi, bw] = beau(sp);
    if (beauEl.textContent !== bw) { beauEl.textContent = bw; forceEl.textContent = `force ${bi}`; }
    const p = done / total;
    barEl.style.setProperty("--an-p", p.toFixed(4));
    const pct = Math.floor(p * 100);
    doneEl.textContent = `${done.toFixed(1)} of ${total.toFixed(1)} MB`;
    const eta = finished ? "landed" : sp > 0.05 && running ? `${Math.max(1, Math.ceil((total - done) / sp))} s left` : running ? "waiting for wind" : "paused";
    if (etaEl.textContent !== eta) etaEl.textContent = eta;
    prog.setAttribute("aria-valuenow", String(pct)); prog.setAttribute("aria-valuetext", `${pct}%, ${done.toFixed(1)} of ${total.toFixed(1)} MB, ${bw}`);
    if (readout) readout.textContent = `${speedEl.textContent} MB/s · ${bw}`;
    sinceSay += dt || 0;
    if (bi !== lastBeau && sinceSay > 4 && running) { lastBeau = bi; sinceSay = 0; say(`${bw[0].toUpperCase() + bw.slice(1)}, ${speedEl.textContent} megabytes a second.`); }
  };

  /* ---------- loop ---------- */
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render(dt);
    quiet = !running && w === 0 && userGust < 0.01 && Math.abs(reading) < 0.01 ? quiet + 1 : 0;
    if (RM && !running) quiet = 5;
    if (quiet > 4) { reading = 0; render(0); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  /* ---------- controls ---------- */
  const setRunning = (r) => {
    if (r && finished) { finished = false; done = 0; lastBeau = -1; }
    running = r;
    toggle.textContent = r ? "Pause" : finished ? "Again" : "Resume";
    toggle.setAttribute("aria-pressed", String(!r && !finished));
    kick();
  };
  on(toggle, "click", () => setRunning(!running));
  nets.forEach((b, i) => {
    const pick = (el) => { net = el.dataset.anNet; nets.forEach((o) => { const s = o === el; o.setAttribute("aria-checked", String(s)); o.tabIndex = s ? 0 : -1; }); kick(); };
    on(b, "click", () => pick(b));
    on(b, "keydown", (e) => {
      const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!d) return; e.preventDefault(); const nb = nets[(i + d + nets.length) % nets.length]; nb.focus(); pick(nb);
    });
  });
  const gust = (amount) => { userGust = Math.min(30, userGust + amount); kick(); };
  on(svg, "pointerdown", (e) => { if (e.button > 0) return; host.classList.remove("is-kbd"); swipe = { id: e.pointerId, x: e.clientX, t: performance.now() }; try { svg.setPointerCapture(e.pointerId); } catch {} });
  on(svg, "pointermove", (e) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const now = performance.now(), dt = Math.max(8, now - swipe.t) / 1000, vx = Math.abs(e.clientX - swipe.x) / dt;
    gust(Math.min(3, vx / 900)); swipe.x = e.clientX; swipe.t = now;
  });
  const endSwipe = (e) => { if (!swipe || (e && e.pointerId !== swipe.id)) return; try { svg.releasePointerCapture(swipe.id); } catch {} swipe = null; };
  on(svg, "pointerup", (e) => { if (swipe && performance.now() - swipe.t < 250) gust(4); endSwipe(e); });
  on(svg, "pointercancel", endSwipe); on(svg, "lostpointercapture", endSwipe);
  on(svg, "keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); host.classList.add("is-kbd"); gust(8); } });

  host.__an = {
    feed: (mbps) => { fed = mbps == null ? null : Math.max(0, +mbps || 0); if (!running && fed !== null) setRunning(true); kick(); },
    progress: (d, t) => { extProgress = true; done = clamp((+d / (+t || total)) * total, 0, total); if (done >= total && !finished) finish(); kick(); },
    start: () => setRunning(true), pause: () => setRunning(false),
  };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible && !booted) { booted = true; setRunning(true); }
    else if (visible) kick();
  });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });

  render(0);

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    defs.replaceChildren(); backG.replaceChildren(); frontG.replaceChildren(); streakG.replaceChildren();
    host.classList.remove("is-kbd");
    delete host.__an;
  };
}
