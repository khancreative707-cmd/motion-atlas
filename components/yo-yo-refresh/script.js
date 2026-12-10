import { clamp, reduced } from "../../js/core.js";

// Yo-yo Refresh — pull-to-refresh as a yo-yo on its string.
// While the string is wound the yo-yo is a rolling body: a = g/(1 + K) with K = I/(m·r²), spin ω = v/r_axle.
// At the end of the string the axle slips: translation stops (the string stretches and rings as a damped spring)
// but the spin carries on — it "sleeps" while the request runs, bled by axle friction ω' = −(0.25ω + 12).
// When data lands the hand tugs: the string bites, the stored spin becomes climbing speed v = η·ω·r, and the yo-yo
// rolls back up decelerating at the same a. If it slept too long and can't make the top it falls back and the hand
// reels it in. The string also swings as a pendulum (θ'' = −(g/ℓ)·sin θ − cθ'), excited by sideways pulls.

const G = 2200, K = 7, A = G / (1 + K), AXLE = 4, R = 27, LMAX = 132, BASE = 10 - R, ANCHOR = BASE - 14, PULL_LINE = 104, SUB = 1 / 240, ETA = 0.9;
const IMG = (n) => new URL(`../../assets/img/${n}-sm.webp`, import.meta.url).href;
const POOL = [
  { t: "Night shoot, rain on the lens", m: "photo · 2 min read", img: "night" },
  { t: "Why we stopped using purple", m: "design · 4 min", img: "silk" },
  { t: "Dune light, 6:12 am", m: "field notes", img: "dunes" },
  { t: "A hall that hums at 60 Hz", m: "sound · 3 min", img: "hall" },
  { t: "Chrome, but make it quiet", m: "material study", img: "chrome" },
  { t: "Forest at dawn, f/8", m: "photo", img: "forest" },
  { t: "Glass that remembers hands", m: "process · 5 min", img: "glass" },
  { t: "Waves, from 120 metres up", m: "drone log", img: "ocean" },
  { t: "The vase, again, lit worse", m: "studio", img: "sculpture" },
  { t: "Concrete at blue hour", m: "walk · 2 min", img: "concrete" },
];

export default function mount(root) {
  const host = root.querySelector(".ma-yo-yo-refresh");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const cv = q("[data-yy-canvas]"), scroller = q("[data-yy-scroll]"), list = q("[data-yy-list]"), live = q("[data-yy-live]");
  const btn = q("[data-yy-refresh]"), slow = q("[data-yy-slow]"), metaEl = q("[data-yy-meta]"), rpmEl = q("[data-yy-rpm]"), strEl = q("[data-yy-str]"), lastEl = q("[data-yy-last]"), countEl = q("[data-yy-count]");
  const g = cv.getContext("2d");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };

  /* ---------- feed ---------- */
  let poolI = 4, posts = 4;
  const row = (p, fresh) => {
    const li = document.createElement("li"); li.className = "yy-item" + (fresh ? " is-new" : "");
    const im = document.createElement("img"); im.alt = ""; im.width = 58; im.height = 58; im.loading = "lazy"; im.decoding = "async"; im.src = IMG(p.img);
    const d = document.createElement("div"); const b = document.createElement("b"); b.textContent = p.t; const s = document.createElement("small"); s.textContent = p.m; d.append(b, s);
    li.append(im, d); return li;
  };
  POOL.slice(0, 4).forEach((p) => list.append(row(p, false)));

  /* ---------- state ---------- */
  let mode = "idle";              // idle | pull | rewind | down | sleep | up | reel
  let s = 0, v = 0, w = 0, phi = 0, th = 0, thw = 0, e = 0, ev = 0, tug = 0, tugV = 0;
  let gap = 0, gapV = 0, gapT = 0, weak = false, sleepT = 0, loaded = null, pending = false, lastPull = 0;
  let raf = 0, last = 0, acc = 0, visible = true, still = 0;

  /* ---------- canvas ---------- */
  let cw = 0, ch = 0, dpr = 1, fg = "#f2f1ea";
  const resize = () => {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cw = r.width; ch = r.height;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    fg = getComputedStyle(host).color || fg;
    draw();
  };
  const ro = new ResizeObserver(resize); ro.observe(cv);

  const pos = () => { const l = s + e + 14; return { x: cw / 2 + Math.sin(th) * l, y: ANCHOR + tug + Math.cos(th) * l, l }; };
  const draw = () => {
    if (!cw) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    const p = pos(), ax = cw / 2, ay = ANCHOR + tug;
    if (p.y < -R - 2) return;
    // string
    g.strokeStyle = fg; g.globalAlpha = 0.55; g.lineWidth = 1; g.beginPath(); g.moveTo(ax, ay); g.lineTo(p.x, p.y); g.stroke(); g.globalAlpha = 1;
    // soft shadow on the feed behind
    g.fillStyle = "rgba(0,0,0,.22)"; g.beginPath(); g.ellipse(p.x + 4, p.y + 7, R, R * 0.92, 0, 0, 7); g.fill();
    // body
    g.save(); g.translate(p.x, p.y);
    g.fillStyle = "#d0ff41"; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
    g.fillStyle = "#171714"; g.beginPath(); g.arc(0, 0, R - 4.5, 0, 7); g.fill();
    g.strokeStyle = "rgba(246,244,239,.18)"; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, R - 9, 0, 7); g.stroke();
    // printed mark + spokes, smeared over the frame's rotation (motion blur by accumulation)
    const sweep = Math.abs(w) / 60, copies = sweep > 0.25 ? Math.min(9, 2 + Math.ceil(sweep * 3)) : 1;
    const alpha = copies > 1 ? Math.max(0.1, 1.6 / copies) : 1;
    for (let k = 0; k < copies; k++) {
      const a = phi - (sweep * k) / copies;
      g.globalAlpha = alpha;
      g.strokeStyle = "#d0ff41"; g.lineWidth = 2.4; g.lineCap = "round";
      g.beginPath(); g.arc(0, 0, R - 12, a, a + 1.2); g.stroke();
      g.fillStyle = "#f6f4ef";
      for (let j = 0; j < 3; j++) { const b = a + (j * Math.PI * 2) / 3 + 2.2; g.beginPath(); g.arc(Math.cos(b) * (R - 11), Math.sin(b) * (R - 11), 1.6, 0, 7); g.fill(); }
    }
    g.globalAlpha = 1;
    if (copies > 2) { g.strokeStyle = "rgba(208,255,65,.28)"; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, R - 12, 0, 7); g.stroke(); }
    g.fillStyle = "#3a3a33"; g.beginPath(); g.arc(0, 0, 4.2, 0, 7); g.fill();
    g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.ellipse(-R * 0.35, -R * 0.45, R * 0.32, R * 0.14, -0.5, 0, 7); g.fill();
    g.restore();
    if (mode === "sleep" || mode === "up" || mode === "down" || mode === "reel") {
      g.font = "500 10px ui-monospace, Menlo, monospace";
      const rpm = `${Math.round((w * 60) / (2 * Math.PI))} rpm`;
      let label = mode === "sleep" ? `sleeping · ${rpm}` : mode === "up" ? "climbing" : mode === "reel" ? (loaded ? "reeling in" : "asleep") : "thrown";
      if (p.x + R + 12 + g.measureText(label.toUpperCase()).width > cw - 6) label = mode === "sleep" ? rpm : label; g.fillStyle = fg; g.globalAlpha = 0.6; g.textAlign = "left"; g.textBaseline = "middle";
      g.fillText(label.toUpperCase(), p.x + R + 12, p.y); g.globalAlpha = 1;
    }
  };

  /* ---------- readouts ---------- */
  let lastRead = 0;
  const readouts = (force) => {
    const now = performance.now(); if (!force && now - lastRead < 90) return; lastRead = now;
    rpmEl.textContent = `${Math.round((Math.abs(w) * 60) / (2 * Math.PI)).toLocaleString("en")} rpm`;
    strEl.textContent = `${Math.round(Math.max(0, s) * 0.4)} cm`;
  };
  const setMeta = (t) => { if (metaEl && metaEl.textContent !== t) metaEl.textContent = t; };

  /* ---------- loading ---------- */
  const latency = () => (slow && slow.checked ? 4200 : parseInt(host.dataset.latency, 10) || 1600);
  const load = () => new Promise((res) => later(() => { const n = 2; const out = []; for (let k = 0; k < n; k++) out.push(POOL[poolI++ % POOL.length]); res(out); }, latency()));
  const startLoad = () => {
    pending = true; loaded = null; list.setAttribute("aria-busy", "true"); btn.disabled = true; btn.textContent = "Fetching…";
    host.dispatchEvent(new CustomEvent("yy:refresh", { bubbles: true }));
    load().then((items) => { if (!alive) return; loaded = items; kick(); if (RM) finish(); });
  };
  const finish = () => {
    if (!loaded) return;
    const items = loaded; loaded = null; pending = false;
    items.slice().reverse().forEach((p) => list.prepend(row(p, true)));
    while (list.children.length > 8) list.lastElementChild.remove();
    posts += items.length; countEl.textContent = `${posts} posts`;
    list.setAttribute("aria-busy", "false"); btn.disabled = false; btn.textContent = "Refresh";
    lastPull = Date.now(); lastEl.textContent = "just now";
    say(`${items.length} new posts. ${items.map((i) => i.t).join(". ")}.`);
    if (RM) { s = 0; gap = 0; place(); setMeta("on the finger"); readouts(true); draw(); }
  };

  /* ---------- throws ---------- */
  const throwIt = (v0) => {
    if (pending || mode === "down" || mode === "sleep" || mode === "up" || mode === "reel") return;
    startLoad();
    if (RM) { mode = "idle"; s = LMAX; gap = gapSleep(); place(); setMeta("sleeping · fetching"); readouts(true); draw(); say("Refreshing"); return; }
    mode = "down"; v = Math.max(v, v0); weak = false; gapT = gapSleep(); setMeta("thrown");
    say("Refreshing"); kick();
  };
  const gapSleep = () => LMAX + BASE + R + 18;
  const place = () => { list.style.transform = gap > 0.3 ? `translateY(${gap.toFixed(1)}px)` : ""; };

  /* ---------- physics ---------- */
  const step = (h) => {
    // tug: the hand flicks up and returns on a stiff spring
    tugV += (-900 * tug - 38 * tugV) * h; tug += tugV * h;
    // string stretch at the end
    ev += (-420 * e - 9 * ev) * h; e += ev * h;
    // sway
    const l = Math.max(30, s + 14);
    thw += (-(G * 0.35 / l) * Math.sin(th) - 2.2 * thw) * h; th += thw * h;
    if (mode === "down") {
      v += A * h; s += v * h; w = v / AXLE;
      if (s >= LMAX) {
        s = LMAX; ev += v * 0.18; v = 0;
        if (weak || w < 30) { mode = "reel"; setMeta("reeling in"); }
        else { mode = "sleep"; sleepT = 0; setMeta("sleeping · fetching"); }
      }
    } else if (mode === "sleep") {
      w = Math.max(0, w - (0.25 * w + 12) * h); sleepT += h;
      if (loaded && sleepT > 0.35) {
        tugV -= 420;                                   // the flick
        v = -ETA * w * AXLE; mode = "up"; setMeta("climbing");
      } else if (w <= 0.5) { mode = "reel"; setMeta(loaded ? "reeling in" : "asleep · still fetching"); }
    } else if (mode === "up") {
      v += A * h; s += v * h; w = Math.abs(v) / AXLE;
      if (s <= 0) { s = 0; tugV -= Math.abs(v) * 0.12; v = 0; w = 0; caught(); }
      else if (v >= 0) { mode = "down"; weak = true; setMeta("not enough spin"); }
    } else if (mode === "reel") {
      if (loaded) { const r = 230; s -= r * h; w = r / AXLE; if (s <= 0) { s = 0; w = 0; caught(); } }
      else w = Math.max(0, w - 6 * h);
    } else if (mode === "rewind") {
      v += (-90 * s - 2 * 0.9 * Math.sqrt(90) * v) * h; s += v * h; w = Math.abs(v) / AXLE;
      if (s < 0.3 && Math.abs(v) < 4) { s = 0; v = 0; w = 0; mode = "idle"; setMeta("on the finger"); }
      if (s < 0) { s = 0; v = 0; }
    }
    phi += w * h;
    // the feed makes room
    if (mode !== "pull") { gapV += (170 * (gapT - gap) - 2 * 0.9 * 13 * gapV) * h; gap += gapV * h; }
  };
  const caught = () => {
    mode = "idle"; gapT = 0; setMeta("on the finger");
    finish();
  };
  const settled = () => (mode === "idle" || (mode === "reel" && !loaded && w < 0.5)) && Math.abs(gap - gapT) < 0.3 && Math.abs(gapV) < 2 && Math.abs(tug) < 0.05 && Math.abs(tugV) < 0.5 && Math.abs(th) < 0.002 && Math.abs(thw) < 0.01 && Math.abs(e) < 0.05;
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.034, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= SUB) { step(SUB); acc -= SUB; }
    place(); draw(); readouts();
    still = settled() && mode !== "sleep" ? still + 1 : 0;
    if (still > 3) { gap = gapT; th = 0; thw = 0; place(); draw(); readouts(true); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => { still = 0; if (raf || !visible || document.hidden || RM) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(tick); };

  /* ---------- pulling ---------- */
  const rubber = (dy) => 210 * (1 - Math.exp(-Math.max(0, dy) / 230));
  let pull = null;
  const pullStart = (y, x) => { pull = { y0: y, x0: x, lx: x, ly: y, lt: performance.now(), vel: 0, on: false }; };
  const pullMove = (y, x) => {
    if (!pull) return false;
    const dy = y - pull.y0;
    if (!pull.on) { if (dy > 6 && scroller.scrollTop <= 0 && mode === "idle" && !pending) { pull.on = true; mode = "pull"; pull.y0 = y - 6; } else return false; }
    const now = performance.now(), dt = Math.max(1, now - pull.lt);
    pull.vel = pull.vel * 0.6 + ((y - pull.ly) / dt) * 1000 * 0.4;
    if (!RM) { th += (x - pull.lx) * 0.0016; thw += ((x - pull.lx) / dt) * 0.4; }
    pull.lx = x; pull.ly = y; pull.lt = now;
    const ng = rubber(y - pull.y0), ns = Math.max(0, ng - 22);
    w = RM ? 0 : (Math.abs(ns - s) / (dt / 1000)) / AXLE * 0.4 + w * 0.6; phi += (ns - s) / AXLE;
    gap = ng; gapV = 0; s = ns; place(); draw(); readouts(RM);
    setMeta(gap > PULL_LINE ? "let go to throw" : "pulling");
    if (!RM) kick();
    return true;
  };
  const pullEnd = () => {
    if (!pull) return; const p = pull; pull = null;
    if (!p.on) return;
    if (gap > PULL_LINE) { mode = "idle"; throwIt(380 + clamp(p.vel * 0.6, 0, 900)); }
    else { mode = RM ? "idle" : "rewind"; v = 0; gapT = 0; if (RM) { s = 0; gap = 0; place(); draw(); } setMeta(RM ? "on the finger" : "rewinding"); kick(); }
  };
  on(scroller, "pointerdown", (e) => { if (e.pointerType !== "mouse" || e.button > 0) return; pullStart(e.clientY, e.clientX); });
  on(window, "pointermove", (e) => { if (e.pointerType !== "mouse" || !pull) return; if (pullMove(e.clientY, e.clientX)) e.preventDefault(); });
  on(window, "pointerup", (e) => { if (e.pointerType === "mouse") pullEnd(); });
  on(scroller, "touchstart", (e) => { const t = e.touches[0]; if (t) pullStart(t.clientY, t.clientX); }, { passive: true });
  on(scroller, "touchmove", (e) => { const t = e.touches[0]; if (t && pullMove(t.clientY, t.clientX) && e.cancelable) e.preventDefault(); }, { passive: false });
  on(scroller, "touchend", pullEnd); on(scroller, "touchcancel", pullEnd);
  on(scroller, "dragstart", (e) => e.preventDefault());
  on(scroller, "keydown", (e) => { if ((e.key === "r" || e.key === "R") && !e.metaKey && !e.ctrlKey) { e.preventDefault(); throwIt(720); } });
  on(btn, "click", () => throwIt(720));
  host.__yy = { refresh: () => throwIt(720), state: () => ({ mode, s, w, gap, pending, posts }) };

  /* ---------- lifecycle ---------- */
  const agoTimer = () => { if (lastPull) { const m = Math.round((Date.now() - lastPull) / 60000); lastEl.textContent = m < 1 ? "just now" : `${m} min ago`; } later(agoTimer, 30000); };
  later(agoTimer, 30000);
  let alive = true;
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { resize(); kick(); } });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  resize(); readouts(true);

  return () => {
    alive = false;
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    list.replaceChildren(); list.style.transform = ""; list.setAttribute("aria-busy", "false");
    btn.disabled = false; btn.textContent = "Refresh";
    delete host.__yy;
  };
}
