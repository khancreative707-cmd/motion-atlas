import { clamp, reduced } from "../../js/core.js";

// Piano Roll Scroll — a changelog on a pianola roll.
// Roll position p (px of paper). Roll: v' = pump − DRAG·v − MU·sgn(v) (Coulomb paper friction stops it dead below
// MU·dt), soft end stops, the hand tows the paper directly and lets go with its fling velocity. A slot at roll coordinate
// [Y, Y+len] uncovers the tracker-bar hole while Y ≤ p ≤ Y+len; that lane's key target is down. Keys are pneumatic:
// stiff suction spring down (K_DOWN), softer return (K_UP), ζ 0.42, a felt bed at full travel with restitution 0.3.

const DRAG = 1.6, MU = 70, PUMP = 520, K_DOWN = 1400, K_UP = 380, KZ = 0.42, STEP = 1 / 240;
const W = 600, H = 500, X0 = 72, X1 = 528, BAR = 362, TOP = 40, LANE_N = 8, SP = 190, Y0 = 200;
const LANES = [["Editor", "EDT"], ["Sync", "SYN"], ["Mobile", "MOB"], ["API", "API"], ["Billing", "BIL"], ["Search", "SRC"], ["Perf", "PRF"], ["Design", "DSN"]];
const NOTES = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];
const RELEASES = [
  { v: "v4.0", date: "02.01.26", title: "A new editor, written from scratch", areas: { Editor: 4, Design: 3, Perf: 1 } },
  { v: "v4.1", date: "21.01.26", title: "Offline drafts that actually sync back", areas: { Sync: 3, Mobile: 2 } },
  { v: "v4.2", date: "09.02.26", title: "Search that forgives typos", areas: { Search: 4, API: 1 } },
  { v: "v4.3", date: "27.02.26", title: "Annual billing, finally", areas: { Billing: 3, Design: 1 } },
  { v: "v4.4", date: "18.03.26", title: "Webhooks with retries and a log", areas: { API: 4, Sync: 1 } },
  { v: "v4.5", date: "06.04.26", title: "Half the bundle, twice the speed", areas: { Perf: 4, Editor: 1, Mobile: 1 } },
  { v: "v4.6", date: "29.04.26", title: "Dark mode that respects your photos", areas: { Design: 4, Mobile: 2 } },
  { v: "v4.7", date: "15.05.26", title: "Comments, threads and the end of email", areas: { Editor: 3, Sync: 2, Mobile: 1 } },
  { v: "v4.8", date: "08.06.26", title: "Saved searches and smart filters", areas: { Search: 3, Editor: 1 } },
  { v: "v4.9", date: "02.07.26", title: "Team seats you can move yourself", areas: { Billing: 4, API: 1 } },
  { v: "v5.0", date: "11.08.26", title: "Everything, on every device, instantly", areas: { Sync: 4, Mobile: 4, Perf: 2, Design: 2 } },
  { v: "v5.1", date: "17.09.26", title: "Public API v2 with typed SDKs", areas: { API: 4, Search: 1 } },
  { v: "v5.2", date: "22.10.26", title: "Tables in the editor, no plugin", areas: { Editor: 4, Design: 1 } },
  { v: "v5.3", date: "30.11.26", title: "Quiet hours and a calmer inbox", areas: { Mobile: 2, Design: 2, Sync: 1 } },
];

function makeSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const out = ctx.createGain(); out.gain.value = 0.18; out.connect(ctx.destination);
  return {
    ctx,
    note(i, vel = 1) {
      const t = ctx.currentTime + 0.005, o = ctx.createOscillator(), o2 = ctx.createOscillator(), e = ctx.createGain();
      o.type = "triangle"; o.frequency.value = NOTES[i]; o2.type = "sine"; o2.frequency.value = NOTES[i] * 2.003;
      const g2 = ctx.createGain(); g2.gain.value = 0.25;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.6 * vel, t + 0.012); e.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
      o.connect(e); o2.connect(g2); g2.connect(e); e.connect(out); o.start(t); o2.start(t); o.stop(t + 1.15); o2.stop(t + 1.15);
    },
    close() { ctx.close().catch(() => {}); },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-piano-roll-scroll");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const canvas = q("[data-pr-canvas]"), machine = q(".pr-machine"), hit = q("[data-pr-roll]");
  const verEl = q("[data-pr-ver]"), dateEl = q("[data-pr-date]"), titleEl = q("[data-pr-title]"), areasEl = q("[data-pr-areas]"), countEl = q("[data-pr-count]");
  const prevBtn = q("[data-pr-prev]"), nextBtn = q("[data-pr-next]"), pumpBtn = q("[data-pr-pump]"), soundBtn = q("[data-pr-sound]"), soundLabel = q("[data-pr-sound-label]"), live = q("[data-pr-live]");
  const g = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const laneW = (X1 - X0) / LANE_N;

  /* ---------- roll layout ---------- */
  let rel = [], slots = [], PMIN = 0, PMAX = 0;
  function layout(list) {
    rel = list.map((r, i) => ({ ...r, Y: Y0 + i * SP }));
    slots = [];
    rel.forEach((r, i) => {
      for (const [name, size] of Object.entries(r.areas)) {
        const L = LANES.findIndex((l) => l[0] === name); if (L < 0) continue;
        const jit = ((L * 37 + i * 11) % 5) * 4;
        slots.push({ L, Y: r.Y + jit, len: 16 + size * 24, i });
      }
    });
    PMIN = rel[0].Y - 150; PMAX = rel[rel.length - 1].Y + 140;
  }
  layout(RELEASES);

  /* ---------- state ---------- */
  let p = rel[0].Y - 90, v = 0, held = false, hand = p, pumping = false, servo = null;
  const keys = LANES.map(() => ({ d: 0, v: 0, down: false }));
  let raf = 0, last = 0, acc = 0, visible = true, alive = true, sound = null;

  /* ---------- drawing ---------- */
  let S = 1, paperTex = null;
  function buildPaper() { // a strip of paper fibre, tiled vertically
    const c = document.createElement("canvas"); c.width = Math.round((X1 - X0) * S); c.height = Math.round(240 * S);
    const t = c.getContext("2d"); t.scale(S, S);
    t.fillStyle = "#e7dfc9"; t.fillRect(0, 0, X1 - X0, 240);
    let seed = 9; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let k = 0; k < 260; k++) { t.fillStyle = `rgba(120,100,70,${0.03 + rnd() * 0.05})`; t.fillRect(rnd() * (X1 - X0), rnd() * 240, 0.6 + rnd() * 6, 0.6); }
    for (let L = 1; L < LANE_N; L++) { t.fillStyle = "rgba(120,100,70,.09)"; t.fillRect(L * laneW - 0.3, 0, 0.6, 240); }
    paperTex = c;
  }
  function resize() {
    const w = machine.clientWidth; if (!w) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round((w * H / W) * dpr);
    S = canvas.width / W; buildPaper(); draw();
  }
  function spool(cy, r, theta) {
    const gr = g.createLinearGradient(0, cy - r, 0, cy + r);
    gr.addColorStop(0, "#8f846d"); gr.addColorStop(0.35, "#efe7d1"); gr.addColorStop(0.6, "#cfc5ab"); gr.addColorStop(1, "#5d5444");
    g.fillStyle = gr; g.fillRect(X0 - 4, cy - r, X1 - X0 + 8, r * 2);
    g.strokeStyle = "rgba(60,50,35,.35)"; g.lineWidth = 0.8;
    for (let k = 0; k < 7; k++) { const a = theta + (k * Math.PI * 2) / 7; if (Math.cos(a) > 0) { const y = cy + r * Math.sin(a); g.beginPath(); g.moveTo(X0, y); g.lineTo(X1, y); g.stroke(); } }
    // flanges
    for (const x of [X0 - 14, X1 + 4]) {
      const fg = g.createLinearGradient(x, 0, x + 10, 0); fg.addColorStop(0, "#3b3530"); fg.addColorStop(0.5, "#8a7b62"); fg.addColorStop(1, "#2c2622");
      g.fillStyle = fg; g.beginPath(); g.roundRect ? g.roundRect(x, cy - 30, 10, 60, 4) : g.rect(x, cy - 30, 10, 60); g.fill();
    }
  }
  function draw() {
    if (!paperTex) return;
    g.setTransform(S, 0, 0, S, 0, 0); g.clearRect(0, 0, W, H);
    const frac = clamp((p - PMIN) / (PMAX - PMIN), 0, 1);
    const rTop = 14 + 12 * (1 - frac), rBot = 10 + 12 * frac;
    // paper from top spool to the bar (and a little beyond, under the bar)
    const yTop = TOP + rTop * 0.2, yEnd = BAR + 26;
    g.save(); g.beginPath(); g.rect(X0, yTop, X1 - X0, yEnd - yTop); g.clip();
    const tile = 240, off = ((p % tile) + tile) % tile;
    for (let y = yTop - tile + off - ((yTop) % tile); y < yEnd; y += tile) g.drawImage(paperTex, X0, y, X1 - X0, tile);
    // slots
    g.fillStyle = "#1c1916";
    for (const s of slots) {
      const yb = BAR - (s.Y - p), ya = BAR - (s.Y + s.len - p);
      if (yb < yTop || ya > yEnd) continue;
      const x = X0 + s.L * laneW + laneW * 0.26;
      g.beginPath(); g.roundRect ? g.roundRect(x, ya, laneW * 0.48, yb - ya, 4) : g.rect(x, ya, laneW * 0.48, yb - ya); g.fill();
    }
    // printed release marks in the margin
    g.font = "600 7.5px 'Geist Mono', monospace"; g.textAlign = "left";
    rel.forEach((r) => {
      const y = BAR - (r.Y - p);
      if (y < yTop - 10 || y > yEnd + 10) return;
      g.fillStyle = "rgba(60,48,32,.75)"; g.fillRect(X0, y + 0.5, X1 - X0, 0.6);
      g.fillText(`${r.v.toUpperCase()} · ${r.date}`, X0 + 4, y - 4);
    });
    // curvature shading near the spool and the bar
    const sh = g.createLinearGradient(0, yTop, 0, yTop + 60); sh.addColorStop(0, "rgba(40,30,20,.55)"); sh.addColorStop(1, "rgba(40,30,20,0)");
    g.fillStyle = sh; g.fillRect(X0, yTop, X1 - X0, 60);
    const sb = g.createLinearGradient(0, BAR - 40, 0, BAR); sb.addColorStop(0, "rgba(40,30,20,0)"); sb.addColorStop(1, "rgba(40,30,20,.28)");
    g.fillStyle = sb; g.fillRect(X0, BAR - 40, X1 - X0, 40);
    g.restore();
    spool(TOP, rTop, -p / rTop);
    // tracker bar
    const bg = g.createLinearGradient(0, BAR - 9, 0, BAR + 13); bg.addColorStop(0, "#f1d79a"); bg.addColorStop(0.45, "#b48a44"); bg.addColorStop(1, "#5e4520");
    g.fillStyle = bg; g.beginPath(); g.roundRect ? g.roundRect(X0 - 18, BAR - 9, X1 - X0 + 36, 22, 5) : g.rect(X0 - 18, BAR - 9, X1 - X0 + 36, 22); g.fill();
    for (let L = 0; L < LANE_N; L++) {
      const x = X0 + (L + 0.5) * laneW, open = keys[L].down;
      g.fillStyle = open ? "#d0ff41" : "#2a1f10"; g.beginPath(); g.roundRect ? g.roundRect(x - 5, BAR - 2, 10, 6, 2) : g.rect(x - 5, BAR - 2, 10, 6); g.fill();
    }
    spool(BAR + 34, rBot, p / rBot);
    // keys
    const kw = laneW - 6;
    for (let L = 0; L < LANE_N; L++) {
      const k = keys[L], d = RM ? (k.down ? 1 : 0) : clamp(k.d, -0.2, 1.05), x = X0 + L * laneW + 3, y = 420 + d * 7, hgt = 66 - d * 9;
      g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(x + 2, 424, kw, 70);
      const kg = g.createLinearGradient(0, y, 0, y + hgt); kg.addColorStop(0, d > 0.5 ? "#d9d3bd" : "#f6f1e2"); kg.addColorStop(1, d > 0.5 ? "#a9a28b" : "#cfc8b2");
      g.fillStyle = kg; g.beginPath(); g.roundRect ? g.roundRect(x, y, kw, hgt, [2, 2, 6, 6]) : g.rect(x, y, kw, hgt); g.fill();
      g.fillStyle = `rgba(208,255,65,${clamp(d, 0, 1)})`; g.fillRect(x + kw / 2 - 8, y + hgt - 9, 16, 3);
      g.fillStyle = "rgba(23,23,20,.62)"; g.font = "600 8px 'Geist Mono', monospace"; g.textAlign = "center"; g.fillText(LANES[L][1], x + kw / 2, y + 18);
    }
  }

  /* ---------- side panel ---------- */
  let shownIdx = -1, sayT = 0;
  const say = (m) => { clearTimeout(sayT); sayT = setTimeout(() => { if (alive) live.textContent = m; }, 300); };
  const idxAt = (pp) => { let i = 0; rel.forEach((r, k) => { if (r.Y <= pp + 8) i = k; }); return i; };
  function panel(announce = true) {
    const i = idxAt(p);
    if (i === shownIdx) return;
    shownIdx = i; const r = rel[i];
    verEl.textContent = r.v; dateEl.textContent = r.date; titleEl.textContent = r.title;
    titleEl.classList.remove("is-in"); void titleEl.offsetWidth; titleEl.classList.add("is-in");
    areasEl.textContent = "";
    Object.entries(r.areas).sort((a, b) => b[1] - a[1]).forEach(([name, size]) => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="pr-dot" aria-hidden="true"></span><span class="pr-name"></span><span class="pr-lead" aria-hidden="true"></span><span class="pr-size">${["", "tweak", "small", "big", "huge"][Math.min(4, size)]}</span>`;
      li.querySelector(".pr-name").textContent = name; areasEl.append(li);
    });
    countEl.textContent = `${String(i + 1).padStart(2, "0")} / ${String(rel.length).padStart(2, "0")}`;
    hit.setAttribute("aria-valuemax", String(rel.length)); hit.setAttribute("aria-valuenow", String(i + 1));
    hit.setAttribute("aria-valuetext", `${r.v}, ${r.date}: ${r.title}`);
    if (announce) say(`${r.v}, ${r.date}. ${r.title}. ${Object.keys(r.areas).join(", ")}.`);
    host.dispatchEvent(new CustomEvent("roll:release", { detail: { index: i, release: { v: r.v, date: r.date, title: r.title, areas: { ...r.areas } } } }));
  }

  /* ---------- physics ---------- */
  function step(dt) {
    if (held) { const k = 900; v += (k * (hand - p) - 2 * Math.sqrt(k) * v) * dt; p += v * dt; }
    else if (RM) { v = 0; if (servo !== null) { p = servo; servo = null; } }
    else {
      let F = pumping ? PUMP : 0;
      if (servo !== null) { const e = servo - p; F += 60 * e - 2 * Math.sqrt(60) * v; if (Math.abs(e) < 0.6 && Math.abs(v) < 6) { p = servo; v = 0; servo = null; F = 0; } }
      if (p < PMIN) F += 40 * (PMIN - p); else if (p > PMAX) F += 40 * (PMAX - p);
      const fr = MU * Math.sign(v);
      if (v === 0 && Math.abs(F) <= MU && servo === null) { /* static */ }
      else { const nv = v + (F - DRAG * v - (servo !== null ? 0 : fr)) * dt; v = v !== 0 && Math.sign(nv) !== Math.sign(v) && Math.abs(F) <= MU && servo === null ? 0 : nv; }
      p += v * dt;
    }
    if (RM) p = clamp(p, PMIN, PMAX);
    // keys
    for (let L = 0; L < LANE_N; L++) {
      const k = keys[L];
      const want = slots.some((s) => s.L === L && s.Y <= p && p <= s.Y + s.len);
      if (want && !k.down && sound) sound.note(L, clamp(Math.abs(v) / 300 + 0.5, 0.5, 1));
      k.down = want;
      if (RM) { k.d = want ? 1 : 0; k.v = 0; continue; }
      const K = want ? K_DOWN : K_UP;
      k.v += (K * ((want ? 1 : 0) - k.d) - 2 * KZ * Math.sqrt(K) * k.v) * dt; k.d += k.v * dt;
      if (k.d > 1) { k.d = 1; k.v *= -0.3; }
    }
  }
  const busy = () => held || pumping || servo !== null || v !== 0 || p < PMIN - 0.5 || p > PMAX + 0.5 || keys.some((k) => Math.abs(k.v) > 0.01 || Math.abs((k.down ? 1 : 0) - k.d) > 0.002);
  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    acc += dt; while (acc >= STEP) { step(STEP); acc -= STEP; }
    draw(); panel();
    if (busy()) kick(); else last = 0;
  }
  function kick() { if (!raf && visible && !document.hidden && alive) raf = requestAnimationFrame(tick); }
  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };

  /* ---------- input ---------- */
  const goTo = (i) => { i = clamp(i, 0, rel.length - 1); servo = rel[i].Y + 14; if (RM) { p = servo; servo = null; } kick(); };
  on(prevBtn, "click", () => goTo(idxAt(p) - (p - rel[idxAt(p)].Y > 30 ? 0 : 1)));
  on(nextBtn, "click", () => goTo(idxAt(p) + 1));
  const pumpOn = () => { if (RM) { goTo(idxAt(p) + 1); return; } servo = null; pumping = true; pumpBtn.setAttribute("aria-pressed", "true"); kick(); };
  const pumpOff = () => { pumping = false; pumpBtn.setAttribute("aria-pressed", "false"); kick(); };
  on(pumpBtn, "pointerdown", (e) => { if (e.button > 0) return; pumpBtn.setPointerCapture(e.pointerId); e.preventDefault(); pumpOn(); });
  on(pumpBtn, "pointerup", pumpOff); on(pumpBtn, "pointercancel", pumpOff); on(pumpBtn, "lostpointercapture", pumpOff);
  on(pumpBtn, "keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); pumpOn(); } });
  on(pumpBtn, "keyup", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); pumpOff(); } });
  on(pumpBtn, "blur", pumpOff);
  on(hit, "wheel", (e) => {
    const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    const atEnd = (p >= PMAX && d > 0) || (p <= PMIN && d < 0);
    if (atEnd) return;   // let the page scroll on past the ends
    e.preventDefault(); servo = null;
    if (RM) { p = clamp(p + d * 0.6, PMIN, PMAX); draw(); panel(); return; }
    v = clamp(v + d * 4.2, -1600, 1600); kick();
  }, { passive: false });
  let pid = null, y0 = 0, p0 = 0, scale = 1;
  on(hit, "pointerdown", (e) => {
    if (e.button > 0 || pid !== null) return;
    pid = e.pointerId; hit.setPointerCapture(pid); e.preventDefault(); hit.focus({ preventScroll: true });
    scale = W / machine.clientWidth; y0 = e.clientY; p0 = p; hand = p; held = true; servo = null; hit.classList.add("is-held"); kick();
  });
  on(hit, "pointermove", (e) => {
    if (e.pointerId !== pid) return;
    hand = clamp(p0 + (e.clientY - y0) * scale, PMIN - 40, PMAX + 40);
    if (RM) { p = clamp(hand, PMIN, PMAX); draw(); panel(); }
    kick();
  });
  const end = (e) => { if (e.pointerId !== pid) return; pid = null; held = false; hit.classList.remove("is-held"); if (RM) v = 0; kick(); };
  on(hit, "pointerup", end); on(hit, "pointercancel", end);
  on(hit, "keydown", (e) => {
    if (e.key === " " && !e.repeat) { e.preventDefault(); pumpOn(); return; }
    let handled = true;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") { if (RM) { p = clamp(p + 40, PMIN, PMAX); draw(); panel(); } else { servo = null; v += 260; kick(); } }
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { if (RM) { p = clamp(p - 40, PMIN, PMAX); draw(); panel(); } else { servo = null; v -= 260; kick(); } }
    else if (e.key === "PageDown") goTo(idxAt(p) + 1); else if (e.key === "PageUp") goTo(idxAt(p) - 1);
    else if (e.key === "Home") goTo(0); else if (e.key === "End") goTo(rel.length - 1); else handled = false;
    if (handled) e.preventDefault();
  });
  on(hit, "keyup", (e) => { if (e.key === " ") { e.preventDefault(); pumpOff(); } });
  on(hit, "blur", () => { if (pumping) pumpOff(); });
  on(soundBtn, "click", () => {
    if (sound) { sound.close(); sound = null; } else { sound = makeSound(); if (sound && sound.ctx.state === "suspended") sound.ctx.resume(); }
    soundBtn.setAttribute("aria-pressed", String(!!sound)); soundLabel.textContent = sound ? "Sound on" : "Sound off";
  });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(resize); ro.observe(machine);
  let booted = RM, bootT = 0;
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible) { if (!booted) { booted = true; bootT = setTimeout(() => { if (alive && p < rel[0].Y) goTo(0); }, 500); } kick(); } else stop();
  });
  io.observe(host);
  const onVis = () => { if (document.hidden) { pumpOff(); stop(); } else kick(); };
  document.addEventListener("visibilitychange", onVis);
  resize(); panel(false);

  host.__roll = { goTo, setReleases: (list) => { if (!list?.length) return; layout(list); p = clamp(p, PMIN, PMAX); shownIdx = -1; panel(false); draw(); kick(); }, get index() { return idxAt(p); } };
  return () => {
    alive = false; stop(); clearTimeout(sayT); clearTimeout(bootT); ro.disconnect(); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    offs.forEach((u) => u()); if (sound) sound.close(); sound = null; delete host.__roll;
  };
}
