import { clamp, reduced } from "../../js/core.js";

// Balloon Upload — upload progress as altitude, reached only by burner bursts.
// Envelope heat: T' = Q·burn − k·T (vent: k ×5). Buoyancy above neutral: a = κ·(T − 1) − c·v|v| (ground contact at 0).
// Pilot: target altitude = progress. Predicts y + v·LEAD and fires the burner in bursts (min BURST on, min GAP off)
// when the prediction is below target, so the balloon lags the bytes, surges, and sags in a stall.
// Horizontal: wind(y) shear drags the envelope (first-order), weak spring back to centre; the basket is a pendulum
// driven by the envelope's horizontal acceleration: φ'' = −(g/L)·sin φ − c·φ' − ax/L.

const Q = 1.25, K = 0.42, KAPPA = 0.9, CD = 5, LEAD = 1.6, BURST = 0.4, GAP = 0.25, STEP = 1 / 120;
const SAMPLE = [["tide-07.raw", 24.6], ["studio-wide.tif", 18.2], ["reel-cut-v3.mp4", 41.0]];
const mb = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + " GB" : n.toFixed(1) + " MB");

export default function mount(root) {
  const host = root.querySelector(".ma-hot-air-balloon-upload");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const sky = q("[data-hb-sky]"), svg = q("[data-hb-svg]"), envelope = q("[data-hb-envelope]"), flame = q("[data-hb-flame]"), glow = q("[data-hb-glow]"), basket = q("[data-hb-basket]");
  const clouds = [...host.querySelectorAll("[data-hb-cloud]")], fillEl = q("[data-hb-fill]");
  const fileIn = q("[data-hb-file]"), sampleB = q("[data-hb-sample]"), cancelB = q("[data-hb-cancel]");
  const prog = q("[data-hb-progress]"), pctEl = q("[data-hb-pct]"), rateEl = q("[data-hb-rate]"), list = q("[data-hb-files]");
  const readout = q("[data-hb-readout]"), meta = q("[data-hb-meta]"), live = q("[data-hb-live]");
  const RM = reduced();
  const SPEED = parseFloat(host.dataset.speed) || 1.4;
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  host.querySelectorAll("[data-img]").forEach((el) => { el.style.backgroundImage = `url("${new URL(`../../assets/img/${el.dataset.img}-sm.webp`, import.meta.url).href}")`; });

  /* ---------- state ---------- */
  let files = [], total = 0, sent = 0, p = 0, external = false, running = false, done = false, venting = false;
  let rate = 0, stall = 0, said = 0;
  let y = 0, v = 0, T = 0, burn = 0, burnT = 0, x = 0, xv = 0, phi = 0, pw = 0, t = 0;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0;
  const say = (m) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = m; }, 30); };

  const listUI = () => {
    if (!files.length) { list.innerHTML = '<li class="is-empty">nothing on board yet</li>'; return; }
    let acc2 = 0;
    list.innerHTML = files.map((f) => { const got = clamp(sent - acc2, 0, f.size); acc2 += f.size; const pc = Math.round((got / f.size) * 100);
      return `<li class="${pc >= 100 ? "is-done" : got > 0 ? "is-on" : ""}"><span class="hb-fn"></span><span class="hb-fs">${mb(f.size)}</span><b>${pc}%</b><i style="width:${pc}%"></i></li>`; }).join("");
    [...list.querySelectorAll(".hb-fn")].forEach((el, i) => (el.textContent = files[i].name));
  };
  const ui = () => {
    const pc = Math.floor(p * 100);
    prog.value = pc; pctEl.textContent = pc + "%";
    rateEl.textContent = !running ? (done ? "landed in the clouds" : venting ? "venting" : "idle") : stall > 0 ? "stalled · holding" : `${((rate * total) / 20).toFixed(1)} MB/s`;
    cancelB.disabled = !running;
    if (meta) meta.textContent = `burner · ${burn ? "on" : "off"} · envelope ${Math.round(20 + T * 60)}°C`;
    if (readout) readout.textContent = y < 0.005 ? (T > 0.6 ? "on the field · warming" : "on the field · cold") : `altitude ${Math.round(y * 100)}% · ${v > 0.01 ? "climbing" : v < -0.01 ? "sinking" : "holding"}`;
    fillEl.style.transform = `scaleY(${clamp(p, 0, 1).toFixed(3)})`;
  };

  /* ---------- upload ---------- */
  let simT = 0;
  const start = (list2) => {
    files = list2; total = files.reduce((a, f) => a + f.size, 0) || 1; sent = 0; p = 0; done = false; venting = false; running = true; external = false; said = 0;
    host.classList.remove("is-done", "is-vent");
    say(`Uploading ${files.length} file${files.length === 1 ? "" : "s"}, ${mb(total)}. Burner on.`);
    listUI(); ui(); kick();
    clearTimeout(simT); timers.delete(simT);
    const sim = () => {
      if (!running || external) return;
      const dt = 0.1;
      if (stall > 0) { stall -= dt; rate = 0; } else {
        rate = Math.max(0, SPEED * (1 + 0.4 * (Math.random() * 2 - 1)));
        if (Math.random() < 0.012) { stall = 1.2 + Math.random() * 1.5; say("Connection stalled. Holding altitude."); }
      }
      sent = Math.min(total, sent + rate * dt * (total / 20));   // demo pacing: a batch takes ~20/SPEED s whatever its size
      setP(sent / total);
      if (!done) simT = later(sim, 100);
    };
    simT = later(sim, 300);
  };
  const setP = (n) => {
    p = clamp(n, 0, 1); sent = p * total;
    const q4 = Math.floor(p * 4);
    if (q4 > said && q4 < 4) { said = q4; say(`${q4 * 25}% uploaded.`); }
    if (p >= 1 && !done) { done = true; running = false; host.classList.add("is-done"); say("Upload complete. Above the clouds."); host.dispatchEvent(new CustomEvent("hb:done", { bubbles: true })); }
    listUI(); ui(); kick();
  };
  const cancel = () => {
    if (!running) return;
    running = false; venting = true; clearTimeout(simT); timers.delete(simT);
    host.classList.add("is-vent");
    say("Rip panel pulled. Upload cancelled, coming down.");
    host.dispatchEvent(new CustomEvent("hb:cancel", { bubbles: true }));
    ui(); kick();
  };

  /* ---------- physics ---------- */
  const wind = (h) => 0.06 * Math.sin(h * 5.2 + 0.7) + 0.04 * Math.sin(t * 0.37 + h * 3);
  const step = (h) => {
    t += h;
    const target = venting ? 0 : p * 0.92 + (done ? 0.06 : 0);
    // pilot: wants a climb rate proportional to the gap, works out the envelope temperature that would hold it
    // (κ(T−1) = c·v|v| plus a correction for the rate error) and fires in bursts while T is short of that.
    burnT -= h;
    const vd = clamp((target - y) * 0.9, -0.12, 0.22);
    const Tneed = 1 + (CD * vd * Math.abs(vd) + 2.2 * (vd - v)) / KAPPA;
    const moored = done && y > 0.85;
    if (!venting && burnT <= 0) {
      if (burn) { burn = 0; burnT = GAP; }
      else if (!moored && (running || done) && T < Tneed - 0.08) { burn = 1; burnT = BURST + 0.5 * clamp(Tneed - T, 0, 1); }
    }
    if (moored) { T += (1 - T) * (1 - Math.exp(-h / 1.2)); if (burnT <= 0) burn = 0; }
    if (venting) burn = 0;
    T += (Q * burn - K * (venting ? 5 : 1) * T) * h; T = Math.max(0, T);
    const a = KAPPA * (T - 1) - CD * v * Math.abs(v) + (moored ? 0.8 * (0.98 - y) - 1.2 * v : 0);
    v += a * h; y += v * h;
    if (y <= 0) { y = 0; if (v < -0.05) bump(v); v = Math.max(0, v); }
    if (y > 1) { y = 1; v = Math.min(0, v); }
    if (venting && y === 0 && T < 0.05) venting = false;
    // horizontal + basket
    const wx = y > 0.01 ? wind(y) : 0;
    const ax = 1.2 * (wx - xv) - 0.6 * x;
    xv += ax * h; x += xv * h;
    pw += (-28 * Math.sin(phi) - 1.6 * pw - ax * 22 + (y === 0 ? -6 * pw : 0)) * h; phi += pw * h;
  };
  const bump = (vv) => { pw += vv * 4; };

  const render = () => {
    const H = sky.clientHeight, W = sky.clientWidth, bh = svg.clientHeight;
    if (RM) { y = clamp(venting ? 0 : p * 0.92 + (done ? 0.06 : 0), 0, 1); }
    const groundY = H * 0.86, topY = H * 0.08;
    const py = groundY - bh * 0.66 - y * (groundY - bh * 0.66 - topY);
    const px = (W - svg.clientWidth) / 2 + x * W * 0.9;
    svg.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
    basket.setAttribute("transform", `rotate(${((phi * 180) / Math.PI).toFixed(2)} 100 156)`);
    const fl = RM ? (burn ? 1 : 0) : burn * (0.75 + 0.25 * Math.sin(t * 47) * Math.sin(t * 13));
    flame.setAttribute("transform", `translate(100 168) scale(${(0.6 + fl * 0.9).toFixed(2)} ${(fl * 2.4).toFixed(2)}) translate(-100 -168)`);
    flame.style.opacity = fl > 0.02 ? "1" : "0";
    glow.style.opacity = clamp(T / 2.2, 0, 0.85).toFixed(2);
    const infl = venting ? clamp(T / 0.7, 0.55, 1) : 1;
    envelope.setAttribute("transform", `translate(100 156) scale(${(1 + 0.012 * Math.sin(t * 2)).toFixed(3)} ${infl.toFixed(3)}) translate(-100 -156)`);
    clouds.forEach((c, i) => { c.style.transform = `translate3d(${(((t * (6 + i * 4)) % (W + 200)) - 100).toFixed(1)}px, ${(y * (30 + i * 18)).toFixed(1)}px, 0)`; });
    ui();
  };
  const settled = () => !running && !venting && Math.abs(v) < 0.001 && (y === 0 ? T < 0.02 : true) && Math.abs(pw) < 0.01 && Math.abs(phi) < 0.004 && Math.abs(xv) < 0.002 && (done ? Math.abs(y - 0.98) < 0.02 && !burn && Math.abs(v) < 0.002 : y === 0);

  const tick = (tt) => {
    raf = 0;
    const dt = Math.min(0.05, (tt - last) / 1000 || 1 / 60); last = tt;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 10) { burn = 0; render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  function kick() {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  }

  /* ---------- input ---------- */
  on(fileIn, "change", () => {
    const fs = [...(fileIn.files || [])].slice(0, 6).map((f) => ({ name: f.name, size: Math.max(0.1, f.size / 1e6) }));
    if (fs.length) start(fs);
    fileIn.value = "";
  });
  on(sampleB, "click", () => start(SAMPLE.map(([name, size]) => ({ name, size }))));
  on(cancelB, "click", cancel);

  host.__hb = {
    progress: (n) => { if (!running) { files = files.length ? files : [{ name: "upload", size: 1 }]; total = files.reduce((a, f) => a + f.size, 0); running = true; done = false; } external = true; setP(n); },
    done: () => { external = true; running = true; setP(1); }, cancel, start: () => start(SAMPLE.map(([name, size]) => ({ name, size }))),
    get state() { return { p: +p.toFixed(3), y: +y.toFixed(3), v: +v.toFixed(3), T: +T.toFixed(2), burn, running, done, venting }; },
  };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  const ro = new ResizeObserver(() => { if (!raf) render(); });
  ro.observe(sky);
  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    host.querySelectorAll("[data-img]").forEach((el) => { el.style.backgroundImage = ""; });
    svg.style.transform = ""; clouds.forEach((c) => (c.style.transform = ""));
    host.classList.remove("is-done", "is-vent");
    delete host.__hb;
  };
}
