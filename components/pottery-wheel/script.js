import { clamp, reduced } from "../../js/core.js";

// Pottery Wheel — a weekly budget thrown on a wheel. The clay is a stack of thin slices, one week of days from the
// wheel head up; each slice holds volume V = π·r²·dh, and a day's hours are its slices' share of the total volume, so the
// budget is conserved by construction. A finger only shapes clay that turns under it: each slice under the finger's
// Gaussian footprint moves its radius toward the finger at a rate ∝ ω, and the volume it gives up (or takes) is moved
// to the slices beyond the footprint, mostly upward, as clay rises when you squeeze it. The wheel is a flywheel:
// the motor kicks it up, bearing drag and the hand's friction slow it, so shaping stops as it coasts down. Spinning also
// slowly evens out sharp steps (∂V/∂t = D·ω·∇²V). Throwing rings and specks ride the surface so the spin is visible.

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], FULL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const PER = 8, M = DAYS.length * PER, TOTAL = 40, DH = 430, BASE = 360, DHS = 4.4, RMIN = 16, RMAX = 132, K0 = 58;

export default function mount(root) {
  const host = root.querySelector(".ma-pottery-wheel");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const rig = q("[data-pw-rig]"), cv = q("[data-pw-canvas]"), g = cv.getContext("2d"), hit = q("[data-pw-hit]");
  const daysEl = q("[data-pw-days]"), totalEl = q("[data-pw-total]"), spinBtn = q("[data-pw-spin]"), resetBtn = q("[data-pw-reset]");
  const readout = q("[data-pw-readout]"), live = q("[data-pw-live]");
  const RM = reduced();
  const uid = "pw" + Math.random().toString(36).slice(2, 8);
  live.id = uid + "-live"; hit.setAttribute("aria-describedby", live.id);
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const rng = (() => { let s = 2718281; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

  const V = new Float64Array(M), ridge = new Float32Array(M);
  const START = [6, 6, 6, 6, 6, 5, 5];
  const rOfH = (h) => K0 * Math.sqrt(h / 6);
  const volFromR = (r) => Math.PI * r * r * DHS;
  let VT = 0;
  const throwEven = () => { for (let i = 0; i < M; i++) { const d = Math.floor(i / PER), t = (i % PER) / PER; const h = START[d]; V[i] = volFromR(rOfH(h) * (1 + 0.03 * Math.sin(t * Math.PI * 2))); } VT = V.reduce((a, b) => a + b, 0); ridge.fill(0); };
  throwEven();
  const rad = (i) => Math.sqrt(V[i] / (Math.PI * DHS));
  const yOf = (i) => BASE - (i + 0.5) * DHS;
  const hours = () => DAYS.map((_, d) => { let s = 0; for (let k = 0; k < PER; k++) s += V[d * PER + k]; return (s / VT) * TOTAL; });
  const specks = Array.from({ length: 70 }, () => ({ i: Math.floor(rng() * M), a: rng() * Math.PI * 2, s: 0.5 + rng() * 1.1 }));

  const S = { om: 0, th: 0, motor: 0, motorT: 0, held: null, fx: 0, fy: 0, sel: 0, kbd: 0, kbdDir: 0, wobble: 0 };

  let W = 400, H = 430, dpr = 1, sc = 1, ox = 0, oy = 0, light = false, DW = 380, CX = 170, narrow = false;
  const layout = () => {
    const r = rig.getBoundingClientRect(); W = Math.max(200, r.width); H = Math.max(240, r.height);
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    narrow = W < 440; DW = narrow ? 330 : 380; CX = narrow ? 165 : 170;
    sc = Math.min(W / DW, H / DH); ox = (W - DW * sc) / 2; oy = (H - DH * sc) / 2;
    light = document.documentElement.dataset.theme === "light"; draw();
  };

  /* ---------- shaping ---------- */
  const shape = (fi, rt, rate, sigma) => {   // move slices near fi toward radius rt, conserve volume by pushing it outward, mostly up
    let moved = 0;
    for (let i = 0; i < M; i++) {
      const w = Math.exp(-((i - fi) ** 2) / (2 * sigma * sigma)); if (w < 0.02) continue;
      const r = rad(i), tgt = clamp(rt, RMIN, RMAX);
      if ((rate > 0) && Math.abs(r - tgt) < 0.3) continue;
      const nr = r + (tgt - r) * Math.min(1, rate * w);
      const nv = volFromR(clamp(nr, RMIN, RMAX)); moved += V[i] - nv; V[i] = nv;
      ridge[i] = clamp(ridge[i] + Math.abs(nr - r) * 0.08 * (rng() - 0.3), -1, 1);
    }
    if (Math.abs(moved) < 1e-9) return;
    // receivers: outside the footprint, weighted by closeness, 70 % upward
    let ws = 0; const wt = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      const d = i - fi, ad = Math.abs(d); if (ad < sigma * 1.6) continue;
      const w = Math.exp(-((ad - sigma * 1.6) ** 2) / (2 * (sigma * 3) ** 2)) * (d > 0 ? 0.7 : 0.3) * (moved < 0 ? V[i] : 1);
      wt[i] = w; ws += w;
    }
    if (ws <= 0) return;
    for (let i = 0; i < M; i++) if (wt[i]) V[i] = clamp(V[i] + (moved * wt[i]) / ws, volFromR(RMIN), volFromR(RMAX));
    const s = V.reduce((a, b) => a + b, 0), f = VT / s; for (let i = 0; i < M; i++) V[i] *= f;   // exact conservation after clamps
  };
  const smooth = (k) => { const n = new Float64Array(V); for (let i = 1; i < M - 1; i++) n[i] = V[i] + k * (V[i - 1] - 2 * V[i] + V[i + 1]); V.set(n); };

  /* ---------- physics ---------- */
  const say = (m) => { live.textContent = m; };
  const physics = (dt) => {
    S.motorT = Math.max(0, S.motorT - dt);
    const motor = S.motorT > 0 || S.held !== null ? 9 : 0;
    const handDrag = S.held !== null ? 0.35 : 0;
    S.om += (motor * 1.6 - (0.9 + handDrag) * S.om) * dt;
    if (S.om < 0.15 && motor === 0) S.om = 0;
    S.th += S.om * dt;
    if (S.held !== null && S.om > 0.2) {
      const fi = (BASE - S.fy) / DHS - 0.5;
      if (fi > -2 && fi < M + 2) shape(fi, Math.abs(S.fx - CX) - 2, S.om * 0.4 * dt, 3.2);
    }
    if (S.kbd > 0) { S.kbd -= dt; const fi = S.sel * PER + PER / 2 - 0.5, r = rad(Math.round(fi)); shape(fi, r + S.kbdDir * 26, Math.max(S.om, 3) * 0.1 * dt, 3.2); }
    if (S.om > 0.2) smooth(Math.min(0.2, S.om * 0.004 * dt * 60));
    for (let i = 0; i < M; i++) ridge[i] *= Math.exp(-dt * 0.08 * S.om);
    S.wobble += ((S.held !== null ? 0.6 : 0) - S.wobble) * dt * 3;
  };
  const moving = () => S.om > 0 || S.motorT > 0 || S.held !== null || S.kbd > 0;

  /* ---------- drawing ---------- */
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
    const fgc = light ? "23,23,20" : "242,241,234";
    // wheel head + splash pan
    g.fillStyle = light ? "rgba(60,40,10,.12)" : "rgba(0,0,0,.45)"; g.beginPath(); g.ellipse(CX + 6, BASE + 30, 172, 22, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = light ? "#d9d4c8" : "#2b2a26"; g.beginPath(); g.ellipse(CX, BASE + 16, 168, 26, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = light ? "#c7c1b2" : "#22211e"; g.beginPath(); g.ellipse(CX, BASE + 12, 150, 20, 0, 0, Math.PI * 2); g.fill();
    const hg = g.createLinearGradient(CX - 150, 0, CX + 150, 0); hg.addColorStop(0, "#5d5a54"); hg.addColorStop(0.35, "#a9a59b"); hg.addColorStop(1, "#4a4843");
    g.fillStyle = hg; g.beginPath(); g.ellipse(CX, BASE + 4, 146, 15, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#8a867c"; g.fillRect(CX - 146, BASE + 4, 292, 6); g.beginPath(); g.ellipse(CX, BASE + 10, 146, 15, 0, 0, Math.PI); g.fill();
    g.strokeStyle = "rgba(255,255,255,.25)"; g.lineWidth = 1;   // radial marks on the head show the spin
    for (let k = 0; k < 8; k++) { const a = S.th * 1.0 + k * 0.785, c = Math.sin(a); if (Math.cos(a) < 0) continue; g.beginPath(); g.moveTo(CX + c * 120, BASE + 4 + Math.cos(a) * 12); g.lineTo(CX + c * 142, BASE + 4 + Math.cos(a) * 14); g.stroke(); }
    // clay: one band per slice, lit as a cylinder
    const wob = Math.sin(S.th * 1.0) * S.wobble;
    g.save(); g.beginPath();   // smooth silhouette through the slice centres
    g.moveTo(CX - rad(0), BASE); for (let i = 0; i < M; i++) g.lineTo(CX - rad(i) + wob * (i / M), yOf(i)); g.lineTo(CX - rad(M - 1) + wob, yOf(M - 1) - DHS / 2);
    g.lineTo(CX + rad(M - 1) + wob, yOf(M - 1) - DHS / 2); for (let i = M - 1; i >= 0; i--) g.lineTo(CX + rad(i) + wob * (i / M), yOf(i)); g.lineTo(CX + rad(0), BASE); g.closePath(); g.clip();
    for (let i = 0; i < M; i++) {
      const r = Math.max(rad(i), i > 0 ? rad(i - 1) : 0, i < M - 1 ? rad(i + 1) : 0) + 1, y = yOf(i), x0 = CX - rad(i) * (r / rad(i)) + wob * (i / M), sh = ridge[i] * 0.22 + 0.04 * Math.sin(i * 2.3 + S.th * 0.0);
      const gr = g.createLinearGradient(x0, 0, x0 + 2 * r, 0);
      const L = (a) => `rgb(${Math.round(clamp(176 * a, 0, 255))},${Math.round(clamp(98 * a, 0, 255))},${Math.round(clamp(62 * a, 0, 255))})`;
      gr.addColorStop(0, L(0.55 + sh)); gr.addColorStop(0.28, L(1.05 + sh)); gr.addColorStop(0.36, L(1.22 + sh)); gr.addColorStop(0.7, L(0.85 + sh)); gr.addColorStop(1, L(0.5 + sh));
      g.fillStyle = gr; g.fillRect(x0, y - DHS / 2 - 0.4, 2 * r, DHS + 0.8);
    }
    g.restore();
    // top: a slightly darker rim ellipse
    const rt = rad(M - 1), yt = yOf(M - 1) - DHS / 2;
    g.fillStyle = "#8f4f2e"; g.beginPath(); g.ellipse(CX, yt, rt, Math.max(3, rt * 0.12), 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#6d3a20"; g.beginPath(); g.ellipse(CX, yt, rt * 0.55, Math.max(2, rt * 0.06), 0, 0, Math.PI * 2); g.fill();
    // wet specks ride round the pot
    for (const p of specks) { const a = p.a + S.th, c = Math.cos(a); if (c < 0.15) continue; const r = rad(p.i); g.fillStyle = `rgba(255,226,196,${0.35 * c})`; g.beginPath(); g.ellipse(CX + Math.sin(a) * r * 0.97, yOf(p.i), p.s * c + 0.3, p.s * 0.7, 0, 0, Math.PI * 2); g.fill(); }
    // day ticks + labels on the right
    g.font = `500 9.5px ui-monospace, "Geist Mono", monospace`; g.textAlign = "left"; g.textBaseline = "middle";
    const hs = hours();
    for (let d = 0; d < DAYS.length; d++) {
      const y = yOf(d * PER + PER / 2 - 0.5), sel = d === S.sel;
      let rmax = 0; for (let k = 0; k < PER; k++) rmax = Math.max(rmax, rad(d * PER + k));
      if (narrow) { if (sel) { g.fillStyle = "#d0ff41"; g.beginPath(); g.arc(CX + rmax + 10, y, 3.5, 0, Math.PI * 2); g.fill(); } continue; }
      g.strokeStyle = `rgba(${fgc},${sel ? 0.7 : 0.22})`; g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(CX + rmax + 6, y); g.lineTo(DW - 70, y); g.stroke(); g.setLineDash([]);
      g.fillStyle = `rgba(${fgc},${sel ? 1 : 0.55})`; g.fillText(`${DAYS[d].toUpperCase()} ${hs[d].toFixed(1)}`, DW - 64, y);
      if (sel) { g.fillStyle = "#d0ff41"; g.beginPath(); g.arc(DW - 72, y, 3, 0, Math.PI * 2); g.fill(); }
      if (d > 0) { const yb = BASE - d * PER * DHS; g.strokeStyle = "rgba(60,30,15,.18)"; g.beginPath(); g.moveTo(CX - rad(d * PER), yb); g.lineTo(CX + rad(d * PER), yb); g.stroke(); }
    }
    // the finger
    if (S.held !== null) {
      const side = S.fx >= CX ? 1 : -1, fi = clamp(Math.round((BASE - S.fy) / DHS - 0.5), 0, M - 1), r = rad(fi);
      const fx = CX + side * Math.max(r + 2, Math.abs(S.fx - CX));
      g.fillStyle = light ? "rgba(23,23,20,.18)" : "rgba(242,241,234,.22)"; g.beginPath(); g.ellipse(fx + side * 9, S.fy, 11, 14, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#d0ff41"; g.lineWidth = 1.5; g.beginPath(); g.ellipse(fx + side * 9, S.fy, 11, 14, 0, 0, Math.PI * 2); g.stroke();
    }
    readout.textContent = S.om > 0 ? `${Math.round((S.om / (2 * Math.PI)) * 60)} rpm · ${S.held !== null ? "shaping" : "coasting"}` : "wheel still · 0 rpm";
  };

  /* ---------- ui ---------- */
  daysEl.replaceChildren(...DAYS.map((d) => { const li = document.createElement("li"); li.innerHTML = `<span>${d}</span><i><b></b></i><em></em>`; return li; }));
  let lastSig = "";
  const ui = () => {
    const hs = hours(), max = Math.max(...hs);
    const sig = hs.map((h) => h.toFixed(1)).join(",") + S.sel;
    if (sig === lastSig) return; lastSig = sig;
    [...daysEl.children].forEach((li, d) => { li.classList.toggle("is-sel", d === S.sel); li.querySelector("b").style.width = `${(hs[d] / Math.max(10, max)) * 100}%`; li.querySelector("em").textContent = `${hs[d].toFixed(1)} h`; });
    totalEl.textContent = `${hs.reduce((a, b) => a + b, 0).toFixed(1)} h`;
    hit.setAttribute("aria-valuenow", hs[S.sel].toFixed(1)); hit.setAttribute("aria-valuetext", `${FULL[S.sel]} ${hs[S.sel].toFixed(1)} hours`);
  };

  let raf = 0, last = 0, visible = false, dead = false, everSeen = false;
  const frame = (now) => {
    raf = 0; if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const n = Math.ceil(dt / (1 / 120)); for (let i = 0; i < n; i++) physics(dt / n);
    draw(); ui();
    if (moving()) raf = requestAnimationFrame(frame); else announce();
  };
  const kick = () => { if (dead || !visible || document.hidden) return; if (RM) { draw(); ui(); return; } if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const announce = () => { const hs = hours(); say(`Wheel stopped. ${FULL[S.sel]} ${hs[S.sel].toFixed(1)} hours; week ${hs.map((h, d) => `${DAYS[d]} ${h.toFixed(1)}`).join(", ")}.`); };

  /* ---------- input ---------- */
  const local = (e) => { const r = rig.getBoundingClientRect(); return [(e.clientX - r.left - ox) / sc, (e.clientY - r.top - oy) / sc]; };
  const dayAt = (y) => clamp(Math.floor((BASE - y) / DHS / PER), 0, DAYS.length - 1);
  on(hit, "pointerdown", (e) => {
    const [x, y] = local(e); if (y > BASE + 10 || y < BASE - M * DHS - 30) return;
    S.held = e.pointerId; S.fx = x; S.fy = y; S.sel = dayAt(y); hit.classList.add("is-held"); hit.setPointerCapture?.(e.pointerId); e.preventDefault();
    if (RM) { shape((BASE - y) / DHS - 0.5, Math.abs(x - CX), 1, 3.2); draw(); ui(); }
    kick();
  });
  on(hit, "pointermove", (e) => {
    if (S.held !== e.pointerId) return; [S.fx, S.fy] = local(e); S.sel = dayAt(S.fy);
    if (RM) { shape((BASE - S.fy) / DHS - 0.5, Math.abs(S.fx - CX), 1, 3.2); draw(); ui(); }
  });
  const up = (e) => { if (S.held !== e.pointerId) return; S.held = null; hit.classList.remove("is-held"); if (RM) announce(); else { S.motorT = Math.max(S.motorT, 0); kick(); } };
  on(hit, "pointerup", up); on(hit, "pointercancel", up);
  on(hit, "keydown", (e) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); S.sel = clamp(S.sel + (e.key === "ArrowUp" ? 1 : -1), 0, DAYS.length - 1); lastSig = ""; ui(); draw(); say(`${FULL[S.sel]}: ${hours()[S.sel].toFixed(1)} hours.`); return; }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault(); const dir = e.key === "ArrowRight" ? 1 : -1;
      if (RM) { const fi = S.sel * PER + PER / 2 - 0.5; shape(fi, rad(Math.round(fi)) + dir * 9, 1, 3.2); lastSig = ""; ui(); draw(); say(`${FULL[S.sel]}: ${hours()[S.sel].toFixed(1)} hours.`); return; }
      S.kbd = 0.25; S.kbdDir = dir; S.motorT = Math.max(S.motorT, 0.6); kick();
    }
  });
  on(spinBtn, "click", () => { if (RM) { say("Reduced motion: shape the clay directly, it holds still."); return; } S.motorT = 1.2; say("The wheel spins up. Press the clay while it turns."); kick(); });
  on(resetBtn, "click", () => {
    if (RM) { throwEven(); lastSig = ""; ui(); draw(); say("Recentred: back to an even week."); return; }
    const from = Float64Array.from(V); throwEven(); const to = Float64Array.from(V); V.set(from);
    let t = 0; S.motorT = 1.4; S.kbd = 0;
    const blend = () => { t = Math.min(1, t + 0.06); for (let i = 0; i < M; i++) V[i] = from[i] + (to[i] - from[i]) * (1 - (1 - t) ** 3); if (t < 1 && !dead) resetRaf = requestAnimationFrame(blend); else resetRaf = 0; };
    cancelAnimationFrame(resetRaf); resetRaf = requestAnimationFrame(blend); say("Recentring: the clay settles back to an even week."); kick();
  });
  let resetRaf = 0;

  const ro = new ResizeObserver(layout); ro.observe(rig);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { if (!everSeen && !RM) { everSeen = true; S.motorT = 1.6; } kick(); } else stop(); }); io.observe(rig);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  const mo = new MutationObserver(layout); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  ui(); layout();
  host.potteryWheel = { hours, select: (d) => { S.sel = clamp(d, 0, 6); lastSig = ""; ui(); draw(); } };

  return () => { dead = true; stop(); cancelAnimationFrame(resetRaf); offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); mo.disconnect(); daysEl.replaceChildren(); delete host.potteryWheel; };
}
