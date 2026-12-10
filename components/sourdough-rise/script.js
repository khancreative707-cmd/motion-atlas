import { clamp, reduced } from "../../js/core.js";

// Sourdough Rise — a daily streak kept as a jar of starter. Feeding discards half, tops it up and seeds fresh gas
// nuclei; yeast activity then follows a lag–peak–exhaustion curve a(τ) = (τ/τp)·e^(1−τ/τp). Each bubble's area grows
// at a share of that activity, so the starter's level is not animated: it is paste plus the summed bubble area over the
// jar's width, and it domes while rising. A longer streak means a stronger culture and a higher rise (up to ×2). Bubbles
// against the glass flatten into lenses; the peak leaves a residue line. Skipping a day collapses it (bubbles coalesce
// and burst from the top down) and a layer of hooch settles on top. The lime rubber band marks the best rise.

const DW = 300, DH = 400, JL = 78, JR = 222, JB = 354, JT = 74, H0 = 96, TP = 1.6, DAY_S = 6;

export default function mount(root) {
  const host = root.querySelector(".ma-sourdough-rise");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const rig = q("[data-sr-rig]"), cv = q("[data-sr-canvas]"), g = cv.getContext("2d");
  const streakEl = q("[data-sr-streak]"), subEl = q("[data-sr-sub]"), daysEl = q("[data-sr-days]"), bestEl = q("[data-sr-best]"), riseEl = q("[data-sr-rise]");
  const feedBtn = q("[data-sr-feed]"), nextBtn = q("[data-sr-next]"), readout = q("[data-sr-readout]"), live = q("[data-sr-live]");
  const RM = reduced();
  const uid = "sr" + Math.random().toString(36).slice(2, 8);
  live.id = uid + "-live"; cv.setAttribute("aria-describedby", live.id); cv.tabIndex = 0;
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const rng = (() => { let s = 424242; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const JW = JR - JL, P = H0 * JW;

  const riseFor = (streak) => 0.38 + 0.6 * (1 - Math.exp(-streak / 7));   // fractional rise above ×1
  const S = { streak: 11, best: 14, bestRise: 0.96, fed: false, hist: [], bubbles: [], phase: "idle", tau: 0, level: 0, levelV: 0, target: 0, peak: 0, residue: 0,
    hooch: 0, hoochT: 0, wave: new Float32Array(16), waveV: new Float32Array(16), growTotal: 0, rise: 0, peakTau: 0, collapse: 0 };
  for (let i = 0; i < 14; i++) S.hist.push(i < 2 ? i === 0 : true); S.hist[13] = false;   // two weeks back; today not fed yet

  const seed = (n, r0) => {
    S.bubbles = [];
    for (let i = 0; i < n; i++) {
      const wall = rng() < 0.3;
      S.bubbles.push({ fx: wall ? (rng() < 0.5 ? -1 : 1) : rng() * 1.9 - 0.95, fy: Math.pow(rng(), 0.8) * 0.94 + 0.03, r: r0 * (0.6 + rng() * 0.8), w: 0.4 + rng() * 1.2, wall, pop: 0 });
    }
  };
  const gas = () => S.bubbles.reduce((a, b) => a + Math.PI * b.r * b.r * (b.wall ? 0.5 : 1), 0);
  const levelFromGas = () => (P + gas()) / JW;
  const grow = (shareArea) => { const W = S.bubbles.reduce((a, b) => a + b.w, 0); for (const b of S.bubbles) { const A = Math.PI * b.r * b.r * (b.wall ? 0.5 : 1) + shareArea * b.w / W; b.r = Math.sqrt(A / (Math.PI * (b.wall ? 0.5 : 1))); } };
  // initial state: yesterday's rise, partly fallen, with its residue line
  const initState = () => {
    seed(60, 0.6); const R = riseFor(S.streak - 1); grow(R * H0 * JW * 0.78); S.level = levelFromGas(); S.target = S.level; S.residue = H0 * (1 + R); S.peak = S.residue;
  };
  initState();

  let W = 400, H = 400, dpr = 1, sc = 1, ox = 0, oy = 0, light = false;
  const layout = () => {
    const r = rig.getBoundingClientRect(); W = Math.max(200, r.width); H = Math.max(240, r.height);
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    sc = Math.min(W / DW, H / DH); ox = (W - DW * sc) / 2; oy = (H - DH * sc) / 2;
    light = document.documentElement.dataset.theme === "light"; draw();
  };

  /* ---------- simulation ---------- */
  const say = (m) => { live.textContent = m; };
  const activity = (t) => (t <= 0 ? 0 : (t / TP) * Math.exp(1 - t / TP));
  const physics = (dt) => {
    if (S.phase === "discard") {
      S.tau += dt; for (const b of S.bubbles) b.r *= Math.exp(-dt * 6);
      S.target = H0 * 0.55 + gas() / JW;
      if (S.tau > 0.45) { S.phase = "add"; S.tau = 0; S.hooch = 0; seed(Math.min(84, 44 + S.streak * 2), 0.7); S.waveV.forEach((_, i) => { S.waveV[i] += (rng() - 0.5) * 60; }); }
    } else if (S.phase === "add") {
      S.tau += dt; S.target = levelFromGas();
      if (S.tau > 0.5) { S.phase = "rise"; S.tau = 0; S.growTotal = 0; S.peakTau = 0; }
    } else if (S.phase === "rise") {
      S.tau += dt;
      const A = S.rise * H0 * JW, share = A * activity(S.tau - 0.35) / (TP * Math.E) * dt;
      grow(share); S.growTotal += share;
      for (const b of S.bubbles) b.fy = Math.min(0.97, b.fy + b.r * b.r * 0.00004 * dt);   // Stokes drift ∝ r²
      S.target = levelFromGas();
      if (S.target > S.peak) { S.peak = S.target; S.peakTau = S.tau; }
      if (S.tau > 6.5 || S.growTotal > A * 0.97) { grow(A - S.growTotal); S.target = levelFromGas(); S.peak = Math.max(S.peak, S.target); S.phase = "idle"; S.residue = Math.max(S.residue, S.peak); finishRise(); }
    } else if (S.phase === "fall" || S.phase === "collapse") {
      S.tau += dt; const hard = S.phase === "collapse";
      // coalescence then burst from the top down: the highest bubbles go first
      const top = 1 - S.tau / (hard ? 2.2 : 2.6) * (hard ? 1 : 0.35);
      for (const b of S.bubbles) if (b.fy > top) { b.r *= Math.exp(-dt * (hard ? 3.2 : 1.4)); if (b.r < 0.5) b.r = 0.5; }
      S.target = levelFromGas();
      if (hard && S.tau > 1.6) S.hooch = Math.min(1, S.hooch + dt * 0.8);
      if (S.tau > (hard ? 2.6 : 2.6)) { S.phase = "idle"; }
    }
    // the surface follows the volume on a soft spring (a dense paste, a touch of overshoot)
    S.levelV += (60 * (S.target - S.level) - 11 * S.levelV) * dt; S.level += S.levelV * dt;
    for (let i = 0; i < 16; i++) { const l = S.wave[i > 0 ? i - 1 : 0], r = S.wave[i < 15 ? i + 1 : 15]; S.waveV[i] += (500 * (l - 2 * S.wave[i] + r) - 20 * S.wave[i] - 5 * S.waveV[i]) * dt; }
    for (let i = 0; i < 16; i++) S.wave[i] += S.waveV[i] * dt;
  };
  const moving = () => S.phase !== "idle" || Math.abs(S.levelV) > 0.05 || Math.abs(S.target - S.level) > 0.05 || S.waveV.some((v) => Math.abs(v) > 0.05) || S.hooch > 0 && S.hooch < 1 && S.phase !== "idle";

  /* ---------- drawing ---------- */
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
    const fgc = light ? "23,23,20" : "242,241,234";
    const yOf = (h) => JB - h;
    // table shadow
    g.fillStyle = light ? "rgba(40,30,10,.12)" : "rgba(0,0,0,.4)"; g.beginPath(); g.ellipse((JL + JR) / 2, JB + 10, JW * 0.62, 7, 0, 0, Math.PI * 2); g.fill();
    // glass interior tint
    g.fillStyle = `rgba(${fgc},.035)`; g.beginPath(); g.roundRect(JL, JT, JW, JB - JT, [6, 6, 16, 16]); g.fill();
    // residue: dried starter smeared on the glass up to the last peak
    if (S.residue > S.level + 4) {
      const y0 = yOf(S.level), y1 = yOf(S.residue), gr0 = g.createLinearGradient(0, y1, 0, y0);
      gr0.addColorStop(0, "rgba(226,206,168,.26)"); gr0.addColorStop(0.25, "rgba(226,206,168,.1)"); gr0.addColorStop(1, "rgba(226,206,168,.04)");
      g.fillStyle = gr0; g.beginPath(); g.moveTo(JL + 2, y0);
      for (let x = JL + 2; x <= JR - 2; x += 6) g.lineTo(x, y1 + 2 + Math.sin(x * 0.31) * 1.6 + Math.sin(x * 0.07) * 2);
      g.lineTo(JR - 2, y0); g.closePath(); g.fill();
      g.strokeStyle = "rgba(226,206,168,.4)"; g.lineWidth = 1; g.beginPath();
      for (let x = JL + 2; x <= JR - 2; x += 6) { const y = y1 + 2 + Math.sin(x * 0.31) * 1.6 + Math.sin(x * 0.07) * 2; x === JL + 2 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
    }
    // the starter: paste + foam, domed while rising
    const dome = S.phase === "rise" ? clamp(S.levelV * 0.25 + 3, 0, 9) : S.phase === "collapse" ? -3 : 1.5;
    const surf = (x) => { const u = (x - JL) / JW * 2 - 1, i = clamp(Math.round((u + 1) / 2 * 15), 0, 15); return yOf(S.level) - dome * (1 - u * u) + S.wave[i]; };
    g.save(); g.beginPath(); g.roundRect(JL + 1, JT, JW - 2, JB - JT - 1, [6, 6, 15, 15]); g.clip();
    g.beginPath(); g.moveTo(JL, JB + 2); for (let x = JL; x <= JR; x += 4) g.lineTo(x, surf(x)); g.lineTo(JR, JB + 2); g.closePath();
    const gr = g.createLinearGradient(0, yOf(S.level), 0, JB); gr.addColorStop(0, "#f2e7cf"); gr.addColorStop(0.5, "#e7d6b3"); gr.addColorStop(1, "#d4bd92");
    g.fillStyle = gr; g.fill();
    g.clip();
    for (const b of S.bubbles) {
      const y = JB - 2 - b.fy * (S.level - 4);
      if (b.wall) {   // against the glass: flattened lens with a dark rim
        const x = b.fx < 0 ? JL + 1 : JR - 1;
        g.fillStyle = "rgba(255,250,238,.55)"; g.strokeStyle = "rgba(130,100,55,.45)"; g.lineWidth = 0.8;
        g.beginPath(); g.ellipse(x, y, b.r * 0.55, b.r, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      } else {
        const x = (JL + JR) / 2 + b.fx * (JW / 2 - 6);
        g.fillStyle = "rgba(160,128,78,.28)"; g.beginPath(); g.arc(x, y, b.r, 0, Math.PI * 2); g.fill();
        if (b.r > 2) { g.fillStyle = "rgba(255,255,255,.4)"; g.beginPath(); g.arc(x - b.r * 0.35, y - b.r * 0.35, b.r * 0.25, 0, Math.PI * 2); g.fill(); }
      }
    }
    if (S.hooch > 0) { g.fillStyle = `rgba(150,108,40,${0.55 * S.hooch})`; g.beginPath(); g.moveTo(JL, yOf(S.level) + 1); for (let x = JL; x <= JR; x += 4) g.lineTo(x, surf(x) - 4 * S.hooch); g.lineTo(JR, yOf(S.level) + 6); g.lineTo(JL, yOf(S.level) + 6); g.fill(); }
    g.restore();
    g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 0.8; g.beginPath(); for (let x = JL + 2; x <= JR - 2; x += 4) x === JL + 2 ? g.moveTo(x, surf(x)) : g.lineTo(x, surf(x)); g.stroke();
    // jar glass + rim
    g.strokeStyle = `rgba(${fgc},.6)`; g.lineWidth = 1.3; g.beginPath(); g.roundRect(JL, JT, JW, JB - JT, [6, 6, 16, 16]); g.stroke();
    g.beginPath(); g.roundRect(JL - 6, JT - 12, JW + 12, 14, 5); g.fillStyle = light ? "rgba(23,23,20,.06)" : "rgba(242,241,234,.06)"; g.fill(); g.stroke();
    g.strokeStyle = `rgba(${fgc},.18)`; g.lineWidth = 4; g.beginPath(); g.moveTo(JL + 10, JT + 16); g.lineTo(JL + 10, JB - 26); g.stroke();
    // scale
    g.font = `500 9px ui-monospace, "Geist Mono", monospace`; g.textAlign = "right"; g.fillStyle = `rgba(${fgc},.5)`; g.strokeStyle = `rgba(${fgc},.4)`; g.lineWidth = 1;
    for (const [m, lab] of [[1, "×1"], [1.5, "×1.5"], [2, "×2"]]) { const y = yOf(H0 * m); g.beginPath(); g.moveTo(JL - 4, y); g.lineTo(JL - 12, y); g.stroke(); g.fillText(lab, JL - 15, y + 3); }
    // rubber band at the best rise
    const by = yOf(H0 * (1 + S.bestRise));
    g.fillStyle = "#d0ff41"; g.strokeStyle = "rgba(23,23,20,.55)"; g.lineWidth = 0.8;
    g.beginPath(); g.roundRect(JL - 3, by - 3.5, JW + 6, 7, 3.5); g.fill(); g.stroke();
    g.textAlign = "left"; g.fillStyle = `rgba(${fgc},.65)`; g.fillText("best", JR + 10, by + 3);
    readout.textContent = `×${(S.level / H0).toFixed(2)} · ${S.phase === "rise" ? "rising" : S.phase === "collapse" ? "collapsing" : S.phase === "fall" ? "falling" : S.hooch > 0.5 ? "hungry" : "resting"}`;
  };

  /* ---------- ui ---------- */
  const ui = () => {
    streakEl.textContent = S.streak;
    subEl.textContent = S.fed ? "fed today" : "not fed today";
    feedBtn.setAttribute("aria-disabled", String(S.fed)); feedBtn.textContent = S.fed ? "Fed ✓" : "Feed today";
    bestEl.textContent = `${S.best} days · ×${(1 + S.bestRise).toFixed(2)}`;
    daysEl.replaceChildren(...S.hist.map((f, i) => { const li = document.createElement("li"); if (f) li.className = "is-fed"; if (i === 13) li.classList.add("is-today"); li.setAttribute("aria-label", `${13 - i === 0 ? "today" : `${13 - i} days ago`}: ${f ? "fed" : "missed"}`); return li; }));
  };
  const finishRise = () => {
    const x = S.peak / H0, hrs = 1 + S.peakTau * 0.8;   // demo clock: a ~6 s rise reads as a ~5–6 h proof
    riseEl.textContent = `×${x.toFixed(2)} in ${Math.floor(hrs)}h ${String(Math.round((hrs % 1) * 60)).padStart(2, "0")}m`;
    if (S.rise > S.bestRise + 0.004 || S.streak > S.best) { S.bestRise = Math.max(S.bestRise, x - 1); S.best = Math.max(S.best, S.streak); ui(); say(`New best: ${S.streak} days, rose to ×${x.toFixed(2)}.`); }
    else say(`Risen to ×${x.toFixed(2)}. ${S.streak}-day streak.`);
  };

  let raf = 0, last = 0, visible = false, dead = false;
  const frame = (now) => {
    raf = 0; if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const n = Math.ceil(dt / (1 / 240)); for (let i = 0; i < n; i++) physics(dt / n);
    draw(); if (moving()) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (dead || !visible || document.hidden) return; if (RM) { settleNow(); draw(); return; } if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  // reduced motion (and hidden tabs catching up): jump straight to the end of the current phase
  const settleNow = () => {
    let guard = 0; while (S.phase !== "idle" && guard++ < 3000) physics(1 / 60);
    S.level = S.target; S.levelV = 0; S.wave.fill(0); S.waveV.fill(0); if (S.phase === "idle" && S.hooch > 0) S.hooch = 1;
  };

  const feed = () => {
    if (S.fed) { say("Already fed today. Come back tomorrow."); return; }
    S.fed = true; S.hist[13] = true; S.streak += 1; S.rise = riseFor(S.streak); S.peak = 0; S.phase = "discard"; S.tau = 0;
    riseEl.textContent = "rising…"; ui(); say(`Fed. Day ${S.streak} of the streak; give it a few hours.`); kick();
  };
  const nextDay = () => {
    if (S.phase !== "idle") settleNow();
    const fed = S.fed;
    S.hist.shift(); S.hist.push(false); S.fed = false;
    if (fed) { S.phase = "fall"; S.tau = 0; say(`A new day. ${S.streak}-day streak: feed it to keep it going.`); }
    else { const was = S.streak; S.streak = 0; S.phase = "collapse"; S.tau = 0; say(was ? `Missed a day: the ${was}-day streak collapsed. Feed it to start again.` : "Still hungry. Feed it to start a streak."); }
    riseEl.textContent = "—"; ui(); kick();
  };
  on(feedBtn, "click", feed); on(nextBtn, "click", nextDay);
  const knock = () => {
    for (let i = 0; i < 16; i++) S.waveV[i] += (rng() - 0.5) * 40 + (i === 8 ? -20 : 0);
    if (S.level > H0 * 1.25 && S.phase === "idle") { for (const b of S.bubbles) if (b.fy > 0.8) b.r *= 0.9; S.target = levelFromGas(); say("Knocked the jar: a little gas escapes."); }
    kick();
  };
  on(cv, "pointerdown", knock);
  on(cv, "keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); knock(); } });

  const ro = new ResizeObserver(layout); ro.observe(rig);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); }); io.observe(rig);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  const mo = new MutationObserver(layout); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  ui(); layout();
  host.sourdough = { feed, nextDay, streak: () => S.streak };

  return () => { dead = true; stop(); offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); mo.disconnect(); delete host.sourdough; };
}
