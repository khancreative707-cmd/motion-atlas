// Oscilloscope Signature — strokes → timed X(t), Y(t) → resampled at RATE Hz over one period → replayed by a beam.
// Each frame: phosphor P *= e^(−dt/τ) (destination-out), then the samples swept this frame are drawn additively with
// energy per unit length ∝ 1/|Δp| (slow = bright), blanked between strokes (faint retrace). After a few replays the
// tube switches to STORE (a storage-scope hold: the whole trace drawn once, still) and the loop stops.
import { clamp, reduced } from "../../js/core.js";

const RATE = 600, REPLAYS = 3, TAUS = { short: 0.07, med: 0.22, long: 0.9 };
let uid = 0;

export default function mount(root) {
  const host = root.querySelector(".ma-oscilloscope-signature");
  if (!host) return () => {};
  const screen = host.querySelector(".os-screen"), phos = host.querySelector(".os-phos"), pctx = phos.getContext("2d");
  const chX = host.querySelector("[data-os-x]"), chY = host.querySelector("[data-os-y]"), heads = [...host.querySelectorAll(".os-head")];
  const typed = host.querySelector("[data-os-typed]"), signBtn = host.querySelector("[data-os-sign]"), clearBtn = host.querySelector("[data-os-clear]");
  const out = { state: host.querySelector("[data-os-state]"), stamp: host.querySelector("[data-os-stamp]"), live: host.querySelector("[data-os-live]"), hint: host.querySelector("[data-os-hint]") };
  const pBtns = [...host.querySelectorAll("[data-os-p]")];
  const calm = reduced(), period = clamp(parseFloat(host.dataset.period) || 1.6, 0.6, 5);
  let tau = TAUS[host.dataset.persist] || TAUS.med;
  const listeners = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); listeners.push(() => el.removeEventListener(ev, fn, o)); };
  if (!pctx) return () => {};
  void uid;

  // ---- geometry
  let W = 0, H = 0, dpr = 1;
  const layout = () => {
    const r = screen.getBoundingClientRect(); if (!r.width) return false;
    W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    phos.width = Math.round(W * dpr); phos.height = Math.round(H * dpr);
    for (const c of [chX, chY]) { const b = c.getBoundingClientRect(); c.width = Math.round(b.width * dpr); c.height = Math.round(b.height * dpr); }
    drawChannels(); if (mode === "store") drawStore();
    return true;
  };

  // ---- signal
  let strokes = [], samples = [], source = "lissajous", typedName = "";
  const lissajous = () => {
    const n = Math.round(period * RATE), s = new Array(n);
    for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; s[i] = { x: 0.5 + 0.36 * Math.sin(3 * t + Math.PI / 2), y: 0.5 + 0.34 * Math.sin(2 * t), on: true }; }
    return s;
  };
  // time-ordered strokes → uniform samples over `period` (writing speed preserved, gaps shortened to ≤ 0.15 s)
  const resample = (sts, per = period) => {
    const seq = []; let t = 0, prevEnd = null;
    for (const st of sts) {
      if (!st.length) continue;
      const t0 = st[0].t;
      if (prevEnd != null) t += Math.min(0.15, Math.max(0.04, t0 - prevEnd));
      for (const p of st) seq.push({ x: p.x, y: p.y, t: t + (p.t - t0), s: seq.length && p === st[0] }); // s: pen just landed
      t += st[st.length - 1].t - t0; prevEnd = st[st.length - 1].t;
    }
    if (seq.length < 2) return [];
    const T = seq[seq.length - 1].t || 1, n = Math.max(Math.round(per * RATE), Math.min(6000, seq.length)), outS = new Array(n);
    let j = 0;
    for (let i = 0; i < n; i++) {
      const tt = (i / (n - 1)) * T;
      while (j < seq.length - 2 && seq[j + 1].t < tt) j++;
      const a = seq[j], b = seq[j + 1], u = b.t > a.t ? clamp((tt - a.t) / (b.t - a.t), 0, 1) : 0;
      outS[i] = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, on: !b.s };          // blank while jumping to a new stroke
    }
    if (outS[0]) outS[0].on = false;      // no retrace across the screen when the replay wraps
    return outS;
  };
  // typed name → a character-generator raster: vertical scan runs per column, boustrophedon
  const rasterize = (name) => {
    const c = document.createElement("canvas"), cw = 200, ch = 44; c.width = cw; c.height = ch;
    const g = c.getContext("2d"); g.fillStyle = "#000"; g.textBaseline = "middle"; g.textAlign = "center";
    let fs = 44; const fam = getComputedStyle(host).getPropertyValue("--ma-font-serif") || "serif";
    fs = 34; do { g.font = `italic 600 ${fs}px ${fam}`; fs -= 2; } while (g.measureText(name).width > cw - 12 && fs > 12);
    g.fillText(name, cw / 2, ch / 2);
    const d = g.getImageData(0, 0, cw, ch).data, sts = []; let t = 0;
    for (let x = 0; x < cw; x += 1) {
      const ys = x % 2 ? [...Array(ch).keys()].reverse() : [...Array(ch).keys()];
      let run = null;
      for (const y of ys) {
        const lit = d[(y * cw + x) * 4 + 3] > 110;
        if (lit && !run) run = [];
        if (lit) { run.push({ x: 0.07 + (x / cw) * 0.86, y: 0.32 + (y / ch) * 0.36, t }); t += 0.0009; }
        else if (run) { sts.push(run); run = null; t += 0.001; }
      }
      if (run) sts.push(run);
    }
    return sts;
  };

  let per = period, gain = 1;
  const setSignal = (s, label, p = period) => {
    samples = s; per = p; gain = p < 0.5 ? 2.6 : 1;   // (raster steps are tiny: more beam current)
    out.state.textContent = label; drawChannels();
    mode = calm ? "store" : "replay"; play = 0; played = 0; lastIdx = 0;
    pctx.setTransform(1, 0, 0, 1, 0, 0); pctx.clearRect(0, 0, phos.width, phos.height);   // 8-bit phosphor never fully decays: start clean
    if (calm) drawStore(); else kick();
  };

  // ---- drawing
  const seg = (ax, ay, bx, by, k = 1) => {
    const len = Math.hypot(bx - ax, by - ay), e = clamp(1.6 / (len + 0.6), 0.06, 1) * k;
    pctx.strokeStyle = `rgba(150,255,60,${0.16 * e})`; pctx.lineWidth = 6.5; pctx.beginPath(); pctx.moveTo(ax, ay); pctx.lineTo(bx, by); pctx.stroke();
    pctx.strokeStyle = `rgba(214,255,140,${0.85 * e})`; pctx.lineWidth = k > 1.5 ? 2.6 : 1.6; pctx.beginPath(); pctx.moveTo(ax, ay); pctx.lineTo(bx, by); pctx.stroke();
  };
  const fade = (dt) => {
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pctx.globalCompositeOperation = "destination-out"; pctx.fillStyle = `rgba(0,0,0,${1 - Math.exp(-dt / tau)})`; pctx.fillRect(0, 0, W, H);
    pctx.globalCompositeOperation = "lighter"; pctx.lineCap = "round";
  };
  const drawStore = () => {
    if (!W) return;
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0); pctx.globalCompositeOperation = "source-over"; pctx.clearRect(0, 0, W, H);
    pctx.globalCompositeOperation = "lighter"; pctx.lineCap = "round";
    for (let i = 1; i < samples.length; i++) { const a = samples[i - 1], b = samples[i]; if (b.on) seg(a.x * W, a.y * H, b.x * W, b.y * H, 0.55 * gain); }
    heads.forEach((h) => h.style.setProperty("--x", "-2px"));
  };
  const drawChannels = () => {
    [[chX, "x"], [chY, "y"]].forEach(([c, k]) => {
      const g = c.getContext("2d"); if (!g || !c.width) return;
      const w = c.width, h = c.height; g.clearRect(0, 0, w, h);
      g.strokeStyle = "rgba(208,255,65,0.12)"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
      if (!samples.length) return;
      g.strokeStyle = "rgba(208,255,65,0.85)"; g.lineWidth = 1.2 * dpr; g.beginPath();
      const n = samples.length;
      for (let i = 0; i < n; i += 2) { const s = samples[i], X = (i / (n - 1)) * w, Y = h * (0.12 + 0.76 * (k === "x" ? 1 - s.x : s.y)); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }
      g.stroke();
    });
  };

  // ---- loop
  let mode = "replay", play = 0, played = 0, lastIdx = 0, raf = 0, last = 0, visible = false, live = null, fadeLeft = 0;
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.04, (t - (last || t)) / 1000) || 1 / 60; last = t;
    fade(dt);
    if (mode === "live" && live) {
      for (const q of live.q) seg(q[0] * W, q[1] * H, q[2] * W, q[3] * H); live.q.length = 0;
      if (live.p) { pctx.fillStyle = "rgba(230,255,170,0.9)"; pctx.beginPath(); pctx.arc(live.p.x * W, live.p.y * H, 2.2, 0, Math.PI * 2); pctx.fill(); }
    } else if (mode === "replay" && samples.length) {
      play += dt; const n = samples.length, idx = Math.floor(((play % per) / per) * n);
      let i = lastIdx; const steps = (idx - lastIdx + n) % n;
      for (let k = 0; k < steps; k++) { const a = samples[i], b = samples[(i + 1) % n]; if (b.on) seg(a.x * W, a.y * H, b.x * W, b.y * H, gain); else seg(a.x * W, a.y * H, b.x * W, b.y * H, 0.04); i = (i + 1) % n; }
      lastIdx = idx;
      const s = samples[idx]; if (s && s.on) { pctx.fillStyle = "rgba(235,255,190,0.95)"; pctx.beginPath(); pctx.arc(s.x * W, s.y * H, 2, 0, Math.PI * 2); pctx.fill(); }
      const fr = (play % per) / per; heads.forEach((h) => h.style.setProperty("--x", `${(fr * h.parentElement.clientWidth).toFixed(1)}px`));
      if (play >= Math.max(per * REPLAYS, 3.5)) { mode = "fadeout"; fadeLeft = Math.min(1.2, tau * 4); }
    } else if (mode === "fadeout") {
      fadeLeft -= dt; if (fadeLeft <= 0) { mode = "store"; out.state.textContent = out.state.textContent.replace(/^beam/, "store"); drawStore(); return; }
    }
    if (mode !== "store") kick();
  };
  const kick = () => { if (!raf && visible && !document.hidden) { if (performance.now() - last > 100) last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // ---- pen
  let finT = 0, t0 = 0;
  const rel = (e) => { const r = screen.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1), t: (performance.now() - t0) / 1000 }; };
  on(screen, "pointerdown", (e) => {
    if (e.button > 0) return;
    clearTimeout(finT);
    if (source !== "pen" || mode !== "live") {
      if (source !== "pen") { strokes = []; t0 = performance.now(); typedName = ""; typed.value = ""; }
      source = "pen"; mode = "live"; out.stamp.classList.remove("on");
      pctx.setTransform(1, 0, 0, 1, 0, 0); pctx.clearRect(0, 0, phos.width, phos.height);
    }
    const p = rel(e); strokes.push([p]); live = { q: [], p, id: e.pointerId };
    screen.setPointerCapture(e.pointerId); e.preventDefault(); out.state.textContent = "beam · writing"; kick();
  });
  on(screen, "pointermove", (e) => {
    if (!live || live.id !== e.pointerId || !live.p) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) {
      const p = rel(ev), st = strokes[strokes.length - 1], a = st[st.length - 1];
      if (Math.hypot(p.x - a.x, p.y - a.y) < 0.002) continue;
      st.push(p); live.q.push([a.x, a.y, p.x, p.y]);
      if (calm) { pctx.setTransform(dpr, 0, 0, dpr, 0, 0); pctx.globalCompositeOperation = "lighter"; pctx.lineCap = "round"; seg(a.x * W, a.y * H, p.x * W, p.y * H, 0.55); }
    }
    live.p = strokes[strokes.length - 1].at(-1); kick();
  });
  const up = (e) => {
    if (!live || live.id !== e.pointerId) return;
    live.p = null;
    finT = setTimeout(() => {           // a pause means the signature is done: replay it
      if (!alive) return;
      const len = strokes.reduce((s, st) => s + st.slice(1).reduce((a, p, i) => a + Math.hypot(p.x - st[i].x, p.y - st[i].y), 0), 0);
      signBtn.disabled = len < 0.25; live = null;
      if (len < 0.03) { clearAll(true); return; }          // a tap is not a signature: back to the idle figure
      screen.setAttribute("aria-label", "Oscilloscope screen showing your drawn signature");
      setSignal(resample(strokes), `beam · ${strokes.length} stroke${strokes.length > 1 ? "s" : ""}`);
    }, 650);
  };
  on(screen, "pointerup", up); on(screen, "pointercancel", up);

  // ---- typed alternative
  let typeT = 0;
  on(typed, "input", () => {
    clearTimeout(typeT);
    typeT = setTimeout(() => {
      const v = typed.value.trim(); typedName = v; out.stamp.classList.remove("on");
      if (!v) { clearAll(); return; }
      source = "typed"; strokes = []; signBtn.disabled = false;
      screen.setAttribute("aria-label", `Oscilloscope screen showing the typed signature ${v}`);
      setSignal(resample(rasterize(v), 0.3), "beam · character raster", 0.3);   // a character display refreshes fast
    }, 260);
  });
  const clearAll = (quiet) => {
    clearTimeout(finT); strokes = []; live = null; typedName = ""; typed.value = ""; source = "lissajous"; signBtn.disabled = true; out.stamp.classList.remove("on");
    screen.setAttribute("aria-label", "Oscilloscope screen, empty");
    setSignal(lissajous(), "beam · lissajous 3:2"); if (quiet !== true) say("Cleared.");
  };
  on(clearBtn, "click", () => clearAll());
  on(signBtn, "click", () => {
    if (signBtn.disabled) return;
    const svg = strokes.map((st) => "M" + st.map((p) => `${Math.round(p.x * 1000)} ${Math.round(p.y * 1000)}`).join("L")).join("");
    const d = new Date(), stamp = `signed ${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getFullYear()).slice(2)} · ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    out.stamp.textContent = stamp; out.stamp.classList.add("on");
    host.dispatchEvent(new CustomEvent("os:sign", { detail: { svg: source === "pen" ? svg : null, points: source === "pen" ? strokes : null, typed: source === "typed" ? typedName : null } }));
    say(`Signature confirmed, ${stamp}.`);
  });
  pBtns.forEach((b) => on(b, "click", () => {
    tau = TAUS[b.dataset.osP]; pBtns.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    if (!calm && samples.length) { mode = "replay"; play = 0; lastIdx = 0; out.state.textContent = out.state.textContent.replace(/^store/, "beam"); kick(); }
  }));
  on(screen, "pointerenter", (e) => { if (e.pointerType === "mouse" && mode === "store" && !calm) { mode = "replay"; play = 0; lastIdx = 0; out.state.textContent = out.state.textContent.replace(/^store/, "beam"); pctx.setTransform(1, 0, 0, 1, 0, 0); kick(); } });

  let liveT = 0, alive = true;
  const say = (m) => { clearTimeout(liveT); liveT = setTimeout(() => { out.live.textContent = m; }, 250); };
  if (!matchMedia("(pointer: fine)").matches) out.hint.textContent = "Sign with your finger";

  const ro = new ResizeObserver(() => layout()); ro.observe(screen);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? kick() : stop(); });
  io.observe(screen);
  const onVis = () => (document.hidden ? stop() : kick());
  document.addEventListener("visibilitychange", onVis);
  layout(); setSignal(lissajous(), "beam · lissajous 3:2");

  return () => {
    alive = false; stop(); clearTimeout(finT); clearTimeout(typeT); clearTimeout(liveT); io.disconnect(); ro.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    listeners.forEach((u) => u());
    phos.width = phos.height = chX.width = chX.height = chY.width = chY.height = 0;
  };
}
