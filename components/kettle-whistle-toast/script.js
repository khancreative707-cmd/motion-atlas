import { clamp, reduced } from "../../js/core.js";

// Kettle Whistle Toast — a background job heats a glass kettle; when it's done the kettle boils, whistles, and the
// notification rides out of the spout on the steam. Water temperature follows the job through thermal lag. Bubbles
// nucleate at sites on the base at a rate that climbs steeply past 70 °C, grow, detach, rise (v ∝ r², capped), and in
// subcooled water condense and collapse on the way up (dr/dt ∝ −(100 − T)) — the simmer — until at the boil they reach
// the surface and kick its 1D wave. Boiling generates steam into the headspace: p' = s − c·√p, spout flow q = c·√p.
// A whistle only sings above an onset flow and its pitch rises with flow speed, so lifting the kettle off makes it glide
// down and quit. Steam puffs are buoyant, drag-limited and stirred by OU turbulence; the lid rattles when the pressure
// kicks it off its seat. The toast is a light body: carried up the plume by a decaying buoyancy, sprung to its slot,
// and swiped away with a fling.

const DW = 330, DH = 330, VX = 38, VY = 92, KX = 180, BOT = 352, TOP = 196, WL = 236, SITES = 9;

export default function mount(root) {
  const host = root.querySelector(".ma-kettle-whistle-toast");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const rig = q("[data-kw-rig]"), cv = q("[data-kw-canvas]"), g = cv.getContext("2d"), toast = q("[data-kw-toast]"), offBtn = q("[data-kw-off]");
  const goBtn = q("[data-kw-go]"), soundBtn = q("[data-kw-sound]"), soundLabel = q("[data-kw-sound-label]");
  const jobEl = q("[data-kw-job]"), tempEl = q("[data-kw-temp]"), pitchEl = q("[data-kw-pitch]"), readout = q("[data-kw-readout]"), live = q("[data-kw-live]");
  const RM = reduced();
  const uid = "kw" + Math.random().toString(36).slice(2, 8);
  live.id = uid + "-live"; cv.setAttribute("aria-describedby", live.id); toast.id = uid + "-toast";
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const rng = (() => { let s = 4711; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += rng(); return (u - 2) * 1.2; };

  const sites = Array.from({ length: SITES }, (_, i) => ({ x: KX - 64 + (i + 0.5) * (128 / SITES) + (rng() - 0.5) * 6, acc: rng(), grow: 0 }));
  const S = { state: "idle", p: 0, ou: 0, T: 20, burner: 0, flame: 0, s: 0, pr: 0, qf: 0, whistle: 0, lid: 0, lidV: 0, lift: 0, liftV: 0, bubbles: [], puffs: [], wave: new Float32Array(20), waveV: new Float32Array(20), t: 0, puffAcc: 0,
    toast: { on: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, sc: 0.3, a: 0, buoy: 0, drag: null, gone: false } };

  let W = 400, H = 440, dpr = 1, sc = 1, ox = 0, oy = 0, light = false;
  const puffSprite = document.createElement("canvas"); puffSprite.width = puffSprite.height = 64;
  { const pg = puffSprite.getContext("2d"), gr = pg.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,.55)"); gr.addColorStop(0.5, "rgba(255,255,255,.22)"); gr.addColorStop(1, "rgba(255,255,255,0)"); pg.fillStyle = gr; pg.fillRect(0, 0, 64, 64); }
  const layout = () => {
    const r = rig.getBoundingClientRect(); W = Math.max(200, r.width); H = Math.max(240, r.height);
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    sc = Math.min(W / DW, (H - 60) / DH); ox = (W - DW * sc) / 2 - VX * sc; oy = (H - DH * sc) / 2 + 30 - VY * sc;
    light = document.documentElement.dataset.theme === "light"; placeToast(); draw();
  };
  const D = (x, y) => [ox + x * sc, oy + y * sc];
  const SPOUT = () => [320, 138 - S.lift];
  const slot = () => { const tw = toast.offsetWidth || 280; return [clamp(W - tw - 10, 8, W), 10]; };

  /* ---------- sound (opt-in) ---------- */
  let ac = null, soundOn = false, wg = null, o1 = null, o2 = null, ng = null, src = null;
  const ensureAudio = () => {
    if (ac) return ac; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ac = new AC(); wg = ac.createGain(); wg.gain.value = 0; wg.connect(ac.destination);
    o1 = ac.createOscillator(); o2 = ac.createOscillator(); o1.frequency.value = 1200; o2.frequency.value = 1206; o1.connect(wg); o2.connect(wg); o1.start(); o2.start();
    const len = ac.sampleRate, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    src = ac.createBufferSource(); src.buffer = b; src.loop = true; const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 3000; bp.Q.value = 0.8;
    ng = ac.createGain(); ng.gain.value = 0; src.connect(bp).connect(ng).connect(ac.destination); src.start();
    return ac;
  };
  const audio = (pitch) => {
    if (!ac) return; const t = ac.currentTime;
    wg.gain.setTargetAtTime(soundOn ? 0.05 * S.whistle : 0, t, 0.05); ng.gain.setTargetAtTime(soundOn ? Math.min(0.05, S.qf * 0.015 + (S.T > 80 ? (S.T - 80) / 20 * 0.01 : 0)) : 0, t, 0.08);
    if (pitch) { o1.frequency.setTargetAtTime(pitch, t, 0.04); o2.frequency.setTargetAtTime(pitch * 1.006, t, 0.04); }
  };

  /* ---------- simulation ---------- */
  const say = (m) => { live.textContent = m; };
  const pitchOf = () => 950 + 620 * Math.max(0, S.qf - 1.1);
  const physics = (dt) => {
    S.t += dt;
    if (S.state === "running") {
      S.ou += -S.ou * 1.3 * dt + Math.sqrt(dt) * 0.9 * gauss() * 0.5;
      S.p = Math.min(1, S.p + dt * clamp(0.16 * (1 + 0.5 * S.ou), 0.03, 0.3));
      if (S.p >= 1) { S.state = "boiling"; say("Render finished: the kettle is coming to the boil."); }
    }
    const heat = S.state === "running" || S.state === "boiling" || S.state === "whistling";
    S.burner = heat ? 1 : 0;
    S.flame += (S.burner - S.flame) * (1 - Math.exp(-dt * (S.burner ? 5 : 3)));
    const Tt = S.state === "running" ? 20 + 76 * S.p : S.state === "idle" ? 20 : 101;
    if (S.state === "off") S.T += (20 - S.T) * (1 - Math.exp(-dt / 40));
    else S.T += (Tt - S.T) * (1 - Math.exp(-dt / (S.state === "running" ? 0.7 : 0.9)));
    S.T = Math.min(100, S.T);
    // steam generation → headspace pressure → spout flow
    const sT = S.T >= 99.6 && S.burner ? 2.4 : 0;
    S.s += (sT - S.s) * (1 - Math.exp(-dt / (sT ? 0.7 : 0.9)));
    const c = 1.5; S.pr = Math.max(0, S.pr + (S.s - c * Math.sqrt(S.pr)) * dt * 3); S.qf = c * Math.sqrt(S.pr);
    const sing = S.qf > 1.1 ? Math.min(1, (S.qf - 1.1) * 2.2) : 0;
    S.whistle += (sing - S.whistle) * (1 - Math.exp(-dt * 14));
    if (S.state === "boiling" && S.whistle > 0.5) { S.state = "whistling"; showToast(); }
    // bubbles: nucleation, growth, detachment, rise, condensation or surfacing
    const nuc = S.T > 62 ? ((S.T - 62) / 38) ** 2 * 7 : 0;
    for (const st of sites) {
      st.acc += nuc * dt * (0.6 + rng() * 0.8);
      if (st.acc >= 1 && S.bubbles.length < 90) { st.acc = 0; S.bubbles.push({ x: st.x, y: BOT - 6, r: 1.2 + rng() * 1.4 + (S.T > 98 ? rng() * 2.5 : 0), vx: 0, life: 0 }); }
    }
    for (let i = S.bubbles.length - 1; i >= 0; i--) {
      const b = S.bubbles[i]; b.life += dt;
      const v = Math.min(160, 12 * b.r * b.r + 20); b.y -= v * dt; b.x += Math.sin(b.life * 9 + b.r) * 8 * dt;
      b.r += (S.T >= 99 ? 1.6 : -(100 - S.T) * 0.09) * dt;
      if (b.r < 0.5) { S.bubbles.splice(i, 1); continue; }
      if (b.y < WL + 2) { const j = clamp(Math.round((b.x - (KX - 74)) / 148 * 19), 0, 19); S.waveV[j] -= b.r * 9; S.bubbles.splice(i, 1); }
    }
    for (let i = 0; i < 20; i++) { const l = S.wave[i > 0 ? i - 1 : 0], r = S.wave[i < 19 ? i + 1 : 19]; S.waveV[i] += (600 * (l - 2 * S.wave[i] + r) - 30 * S.wave[i] - 4 * S.waveV[i]) * dt; }
    for (let i = 0; i < 20; i++) S.wave[i] = clamp(S.wave[i] + S.waveV[i] * dt, -4, 4);
    // lid: pressure kicks it off its seat
    if (S.pr > 1.4 && rng() < dt * 10 * (S.pr - 1.4)) S.lidV += 40 + rng() * 40;
    S.lidV -= 1600 * dt; S.lid += S.lidV * dt; if (S.lid < 0) { S.lid = 0; S.lidV = Math.abs(S.lidV) > 20 ? -S.lidV * 0.3 : 0; }
    // lifting the kettle off the ring
    S.liftV += (220 * ((S.state === "off" ? 16 : 0) - S.lift) - 22 * S.liftV) * dt; S.lift += S.liftV * dt;
    // steam puffs
    const [sx, sy] = SPOUT(), emitRate = S.qf * 22 + (S.T > 85 ? (S.T - 85) * 0.4 : 0);
    S.puffAcc += emitRate * dt;
    while (S.puffAcc >= 1 && S.puffs.length < 60) { S.puffAcc -= 1; const sp = 40 + 110 * S.qf; S.puffs.push({ x: sx + 4, y: sy - 2, vx: sp * 0.72 + gauss() * 8, vy: -sp * 0.5 + gauss() * 8, r: 4 + rng() * 3, a: 0.5 + 0.4 * Math.min(1, S.qf), life: 0, tl: 1.1 + rng() * 0.8, ou: 0 }); }
    if (S.puffs.length >= 60) S.puffAcc = 0;
    for (let i = S.puffs.length - 1; i >= 0; i--) {
      const p = S.puffs[i]; p.life += dt; p.ou += -p.ou * 2 * dt + Math.sqrt(dt) * 60 * gauss();
      p.vx += (-1.6 * p.vx + p.ou) * dt; p.vy += (-140 - 1.6 * p.vy) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += 16 * dt;
      if (p.life > p.tl) S.puffs.splice(i, 1);
    }
    // toast body
    const tb = S.toast;
    if (tb.on && !tb.drag) {
      const [tx, ty] = tb.gone ? [tb.goneX, tb.y] : slot();
      if (tb.gone) { tb.vx *= Math.exp(-dt * 1.2); tb.x += tb.vx * dt; tb.vy -= 40 * dt; tb.y += tb.vy * dt; tb.a = Math.max(0, tb.a - dt * 2.2); if (tb.a <= 0) hideToast(); }
      else {
        tb.buoy *= Math.exp(-dt * 1.8);
        const plume = S.qf * 40 * Math.min(1, tb.buoy / 300);   // the plume only buffets it while it is still riding the steam
        tb.vx += (36 * (tx - tb.x) - 9 * tb.vx + gauss() * plume) * dt;
        tb.vy += (36 * (ty - tb.y) - 9 * tb.vy - tb.buoy) * dt;
        tb.x += tb.vx * dt; tb.y += tb.vy * dt;
        tb.sc += (1 - tb.sc) * (1 - Math.exp(-dt * 7)); tb.a = Math.min(1, tb.a + dt * 3);
      }
      tb.rot = clamp(tb.vx * 0.006, -0.2, 0.2);
    }
  };
  const moving = () => S.state === "running" || S.state === "boiling" || S.state === "whistling" || S.flame > 0.01 || S.whistle > 0.01 || S.pr > 0.01 || S.bubbles.length || S.puffs.length ||
    Math.abs(S.liftV) > 0.05 || S.lid > 0 || S.waveV.some((v) => Math.abs(v) > 0.05) || (S.toast.on && (S.toast.drag || S.toast.gone || Math.hypot(S.toast.vx, S.toast.vy) > 0.5 || S.toast.sc < 0.995));

  /* ---------- toast ---------- */
  const placeToast = () => { const tb = S.toast; if (!tb.on) return; toast.style.transform = `translate(${tb.x}px, ${tb.y}px) rotate(${tb.rot}rad) scale(${tb.sc})`; toast.style.opacity = String(tb.a); };
  const showToast = () => {
    const tb = S.toast; toast.hidden = false; const [sx, sy] = D(...SPOUT());
    Object.assign(tb, { on: true, gone: false, x: sx - 60, y: sy - 30, vx: 80, vy: -40, sc: RM ? 1 : 0.35, a: RM ? 1 : 0, buoy: 900 });
    if (RM) { [tb.x, tb.y] = slot(); }
    placeToast(); say("Render finished. The kettle is whistling: scene-04, 4K, 2 minutes 41 seconds.");
    jobEl.textContent = "done"; goBtn.textContent = "Take it off";
  };
  const hideToast = () => { S.toast.on = false; toast.hidden = true; };
  const takeOff = (why) => {
    if (S.state === "idle" || S.state === "off") return;
    S.state = "off"; S.p = Math.max(S.p, 1);
    const tb = S.toast;
    if (tb.on && !tb.gone) { tb.gone = true; tb.goneX = tb.x; tb.vx = tb.vx || 0; tb.vy = -60; }
    if (RM) { hideToast(); S.pr = 0; S.qf = 0; S.whistle = 0; S.s = 0; S.puffs = []; S.bubbles = []; }
    say(why || "Lifted off the heat. The whistle dies down.");
    goBtn.textContent = "Start another render"; jobEl.textContent = "done";
    kick();
  };
  on(offBtn, "click", (e) => { e.stopPropagation(); takeOff(); });
  on(toast, "keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); takeOff(); } });
  let drag = null;
  on(toast, "pointerdown", (e) => { if (e.target.closest("button")) return; const tb = S.toast; drag = { id: e.pointerId, x0: e.clientX, tx: tb.x, last: e.clientX, t: performance.now(), v: 0 }; tb.drag = true; toast.setPointerCapture?.(e.pointerId); kick(); });
  on(toast, "pointermove", (e) => { if (!drag || drag.id !== e.pointerId) return; const now = performance.now(), dtm = Math.max(1, now - drag.t); drag.v = ((e.clientX - drag.last) / dtm) * 1000; drag.last = e.clientX; drag.t = now; S.toast.x = drag.tx + (e.clientX - drag.x0); S.toast.rot = clamp((e.clientX - drag.x0) * 0.0015, -0.2, 0.2); placeToast(); });
  const dragEnd = (e) => {
    if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x0, v = drag.v; drag = null; S.toast.drag = false;
    if (Math.abs(dx) > 90 || Math.abs(v) > 700) { S.toast.vx = v || Math.sign(dx) * 800; takeOff("Notification swiped away; the kettle comes off the heat."); S.toast.vx = v || Math.sign(dx) * 800; }
    else { S.toast.vx = v * 0.3; }
    kick();
  };
  on(toast, "pointerup", dragEnd); on(toast, "pointercancel", dragEnd);

  /* ---------- drawing ---------- */
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
    const fgc = light ? "23,23,20" : "242,241,234";
    // hob + burner ring + flames
    g.fillStyle = light ? "rgba(23,23,20,.06)" : "rgba(242,241,234,.05)"; g.beginPath(); g.ellipse(KX, BOT + 24, 150, 20, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(${fgc},.35)`; g.lineWidth = 3; g.beginPath(); g.ellipse(KX, BOT + 20, 64, 9, 0, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = `rgba(${fgc},.5)`; g.lineWidth = 2; for (const s of [-1, 1]) for (const k of [0, 1]) { g.beginPath(); g.moveTo(KX + s * (40 + k * 50), BOT + 22 + k * 3); g.lineTo(KX + s * (70 + k * 40), BOT + 12 - k * 2); g.stroke(); }
    if (S.flame > 0.02) {
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2, x = KX + Math.cos(a) * 62, y = BOT + 20 + Math.sin(a) * 8.5, front = Math.sin(a) > 0;
        const h = S.flame * (9 + 3 * Math.sin(S.t * 23 + k * 1.7) + 2 * Math.sin(S.t * 37 + k)) * (RM ? 1 : 1);
        g.fillStyle = front ? `rgba(90,150,255,${0.85 * S.flame})` : `rgba(90,150,255,${0.45 * S.flame})`;
        g.beginPath(); g.moveTo(x - 2.4, y); g.quadraticCurveTo(x, y - h * 1.3, x + 2.4, y); g.fill();
        g.fillStyle = `rgba(200,230,255,${0.6 * S.flame})`; g.beginPath(); g.moveTo(x - 1, y); g.quadraticCurveTo(x, y - h * 0.5, x + 1, y); g.fill();
      }
    }
    g.save(); g.translate(0, -S.lift);
    // handle (behind)
    g.strokeStyle = light ? "#2a2a26" : "#3b3a35"; g.lineWidth = 9; g.lineCap = "round";
    g.beginPath(); g.moveTo(KX - 66, TOP + 18); g.bezierCurveTo(KX - 128, TOP + 10, KX - 130, BOT - 70, KX - 74, BOT - 40); g.stroke();
    // spout (glass)
    g.lineCap = "butt";
    const body = () => { g.beginPath(); g.moveTo(KX - 64, TOP); g.lineTo(KX + 64, TOP); g.bezierCurveTo(KX + 72, TOP + 60, KX + 84, BOT - 40, KX + 80, BOT - 10); g.quadraticCurveTo(KX + 78, BOT, KX + 66, BOT); g.lineTo(KX - 66, BOT); g.quadraticCurveTo(KX - 78, BOT, KX - 80, BOT - 10); g.bezierCurveTo(KX - 84, BOT - 40, KX - 72, TOP + 60, KX - 64, TOP); g.closePath(); };
    g.fillStyle = `rgba(${fgc},.05)`; g.strokeStyle = `rgba(${fgc},.55)`; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(KX + 66, TOP + 66); g.bezierCurveTo(KX + 110, TOP + 40, KX + 120, 150, 318, 134); g.lineTo(322, 144); g.bezierCurveTo(KX + 128, 166, KX + 118, TOP + 70, KX + 72, TOP + 96); g.closePath(); g.fill(); g.stroke();
    // water
    g.save(); body(); g.clip();
    const wy = (i) => WL + S.wave[i];
    g.beginPath(); g.moveTo(KX - 90, wy(0)); for (let i = 0; i < 20; i++) g.lineTo(KX - 74 + (i / 19) * 148, wy(i)); g.lineTo(KX + 90, wy(19)); g.lineTo(KX + 90, BOT + 2); g.lineTo(KX - 90, BOT + 2); g.closePath();
    const heatTint = clamp((S.T - 20) / 80, 0, 1);
    const wgr = g.createLinearGradient(0, WL, 0, BOT); wgr.addColorStop(0, `rgba(${Math.round(150 + 30 * heatTint)},205,235,.16)`); wgr.addColorStop(1, `rgba(${Math.round(110 + 40 * heatTint)},180,225,.3)`);
    g.fillStyle = wgr; g.fill();
    g.strokeStyle = "rgba(255,255,255,.4)"; g.lineWidth = 1; g.beginPath(); for (let i = 0; i < 20; i++) { const x = KX - 74 + (i / 19) * 148; i ? g.lineTo(x, wy(i)) : g.moveTo(x, wy(i)); } g.stroke();
    for (const b of S.bubbles) { g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 0.8; g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.stroke(); if (b.r > 2) { g.fillStyle = "rgba(255,255,255,.5)"; g.beginPath(); g.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.25, 0, Math.PI * 2); g.fill(); } }
    // base plate seen through the glass + scale
    g.fillStyle = "rgba(160,160,150,.35)"; g.fillRect(KX - 70, BOT - 6, 140, 6);
    g.restore();
    body(); g.fillStyle = `rgba(${fgc},.04)`; g.fill(); g.strokeStyle = `rgba(${fgc},.6)`; g.lineWidth = 1.4; g.stroke();
    g.strokeStyle = "rgba(255,255,255,.22)"; g.lineWidth = 5; g.beginPath(); g.moveTo(KX - 60, TOP + 24); g.bezierCurveTo(KX - 66, TOP + 70, KX - 70, BOT - 60, KX - 68, BOT - 22); g.stroke();
    g.font = `500 8.5px ui-monospace, "Geist Mono", monospace`; g.fillStyle = `rgba(${fgc},.5)`; g.textAlign = "left";
    for (const y of [WL, WL + 40, WL + 80]) g.fillRect(KX + 52, y, 10, 1);
    // band + lid
    g.fillStyle = light ? "#2a2a26" : "#3b3a35"; g.fillRect(KX - 66, TOP - 6, 132, 8);
    const ly = TOP - 6 - S.lid, lr = S.lid > 0 ? Math.sin(S.t * 31) * 0.03 * Math.min(1, S.lid / 3) : 0;
    g.save(); g.translate(KX, ly); g.rotate(lr);
    g.fillStyle = light ? "#3a3933" : "#55534c"; g.beginPath(); g.ellipse(0, 0, 58, 6, 0, Math.PI, 0); g.fill();
    g.beginPath(); g.moveTo(-58, 0); g.quadraticCurveTo(0, -24, 58, 0); g.fill();
    g.fillStyle = "#d0ff41"; g.beginPath(); g.roundRect(-9, -24, 18, 9, 4); g.fill();
    g.restore();
    // whistle cap on the spout, buzzing with flow
    const [sx, sy] = SPOUT(); const bz = S.whistle * Math.sin(S.t * 80) * 0.6;
    g.save(); g.translate(sx, sy + S.lift + bz); g.rotate(-0.5);
    g.fillStyle = light ? "#2a2a26" : "#55534c"; g.beginPath(); g.roundRect(-4, -7, 16, 14, 4); g.fill();
    g.fillStyle = light ? "#c8c5ba" : "#1c1c19"; g.beginPath(); g.arc(8, 0, 2.2, 0, Math.PI * 2); g.fill();
    g.restore();
    g.restore();
    // steam
    for (const p of S.puffs) { const a = p.a * (1 - p.life / p.tl); g.globalAlpha = light ? a * 0.55 : a; g.drawImage(puffSprite, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); }
    g.globalAlpha = 1;
    placeToast(); ui();
  };

  /* ---------- ui ---------- */
  let lastT = -1, lastJob = "";
  const ui = () => {
    const t = Math.round(S.T);
    if (t !== lastT) { lastT = t; tempEl.textContent = `${t} °C`; }
    const pitch = S.whistle > 0.05 ? `${(pitchOf() / 1000).toFixed(2)} kHz` : "—"; pitchEl.textContent = pitch;
    const job = S.state === "running" ? `rendering ${Math.floor(S.p * 100)}%` : S.state === "idle" ? "idle" : "done";
    if (job !== lastJob) { lastJob = job; jobEl.textContent = job; if (S.state === "running" && Math.floor(S.p * 100) % 25 === 0 && S.p > 0.01) say(`Rendering ${Math.floor(S.p * 100)}%.`); }
    readout.textContent = `${t} °C · ${S.whistle > 0.3 ? "whistling" : S.T >= 99.5 ? "boiling" : S.T > 70 ? "simmering" : S.state === "running" ? "heating" : "cold"}`;
    audio(S.whistle > 0.02 ? pitchOf() : 0);
  };

  let raf = 0, last = 0, visible = false, dead = false, everSeen = false, rmTimer = 0;
  const frame = (now) => {
    raf = 0; if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const n = Math.ceil(dt / (1 / 180)); for (let i = 0; i < n; i++) physics(dt / n);
    draw(); if (moving()) raf = requestAnimationFrame(frame); else audio(0);
  };
  // reduced motion: the same thermal model stepped twice a second with no bubbles, flames flicker or steam puffs
  const rmStep = () => {
    rmTimer = 0; if (dead || !visible || document.hidden) return;
    for (let i = 0; i < 60; i++) physics(0.5 / 60);
    S.bubbles = []; S.puffs = []; S.wave.fill(0); S.waveV.fill(0); S.lid = 0; S.lift = S.state === "off" ? 16 : 0; S.flame = S.burner;
    if (S.toast.on) { [S.toast.x, S.toast.y] = slot(); S.toast.sc = 1; S.toast.a = 1; S.toast.rot = 0; }
    draw();
    if (S.state === "running" || S.state === "boiling" || S.state === "whistling") rmTimer = setTimeout(rmStep, 500);
  };
  const kick = () => { if (dead || !visible || document.hidden) return; if (RM) { if (!rmTimer) rmStep(); return; } if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; clearTimeout(rmTimer); rmTimer = 0; audio(0); };

  const start = () => {
    if (S.state === "running" || S.state === "boiling" || S.state === "whistling") { takeOff("Render cancelled; the kettle is off the heat."); return; }
    if (soundOn && ac?.state === "suspended") ac.resume();
    hideToast(); S.state = "running"; S.p = 0; S.T = Math.max(20, S.T); goBtn.textContent = "Cancel"; say("Render started: the water heats with it."); kick();
  };
  on(goBtn, "click", start);
  on(cv, "click", () => { if (S.state === "whistling" || S.state === "boiling") takeOff(); });
  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn) { if (!ensureAudio()) { soundOn = false; soundLabel.textContent = "No audio"; return; } ac.resume?.(); }
    soundBtn.setAttribute("aria-checked", String(soundOn)); soundLabel.textContent = soundOn ? "Sound on" : "Sound off"; audio(S.whistle > 0.02 ? pitchOf() : 0);
  });

  const ro = new ResizeObserver(layout); ro.observe(rig);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { if (!everSeen) { everSeen = true; start(); } kick(); } else stop(); }); io.observe(rig);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  const mo = new MutationObserver(layout); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  layout();
  host.kettle = { start, takeOff: () => takeOff(), state: () => S.state };

  return () => {
    dead = true; stop(); offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); mo.disconnect();
    try { o1?.stop(); o2?.stop(); src?.stop(); ac?.close(); } catch (_) {}
    hideToast(); toast.style.transform = ""; toast.style.opacity = ""; delete host.kettle;
  };
}
