import { clamp, reduced } from "../../js/core.js";

// Thread Spool Loader — sync progress wound onto a cross-wound spool.
// The spool is a flywheel whose inertia grows with the thread on it (J = J₀ + k·(r⁴ − r₀⁴)). A torque-limited motor
// winds at a constant LINEAR thread speed, so ω = v / r: the spool visibly slows as it fills, and a full spool spins
// up and coasts down lazily. Thread is cross-wound: a level-wind guide traverses the barrel every few turns (it is a
// mass on a spring, so it overshoots a hair at each reversal), each pass adds one thread diameter to the radius, and
// the two helix families scroll sideways in opposite directions as it turns, so the diamonds shimmer with speed.
// Grab the spool to spin it by hand: wind ahead, or flick it backwards and the thread pays out into a slack loop
// (a verlet rope whose length is the chord plus the slack) that the motor takes back up before it winds again.
// The supply cone on the left shrinks by exactly what the spool gains.

const STEP = 1 / 120, ROPE = 18, LAYERS = 12, TURNS = 5;   // turns per traverse pass

export default function mount(root) {
  const host = root.querySelector(".ma-thread-spool-loader");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-ts-stage]"), canvas = q("[data-ts-canvas]"), spoolEl = q("[data-ts-spool]"), bar = q("[data-ts-bar]");
  const go = q("[data-ts-go]"), cancel = q("[data-ts-cancel]"), readout = q("[data-ts-readout]"), live = q("[data-ts-live]");
  const pctEl = q("[data-ts-pct]"), layerEl = q("[data-ts-layer]"), rpmEl = q("[data-ts-rpm]");
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0;
  let W = 0, H = 0, dpr = 1, cx = 0, cy = 0, w = 160, Rf = 90, r0 = 26, d = 4, railY = 40, pig = { x: 0, y: 0 }, cone = { x: 0, y: 0 };
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 80); };

  // state: wound turns T (continuous). layer = floor(T / TURNS); traverse position from the remainder.
  const TT = LAYERS * TURNS;
  let T = 0, om = 0, ang = 0, slack = 0, running = false, cancelling = false, target = 0, rate = 0.05, stall = 0, milestone = 0, doneSaid = false;
  const guide = { x: 0, v: 0 };
  let hand = null;
  const rope = { x: new Float32Array(ROPE + 1), y: new Float32Array(ROPE + 1), ox: new Float32Array(ROPE + 1), oy: new Float32Array(ROPE + 1) };

  const layerOf = (t) => Math.min(LAYERS - 1, Math.floor(t / TURNS));
  const radius = (t) => r0 + d * (Math.min(t, TT) / TURNS);           // effective (smooth) radius
  const travFrac = (t) => { const L = Math.floor(t / TURNS), f = (t - L * TURNS) / TURNS; return L % 2 ? 1 - f : f; };
  const inertia = (r) => 1 + 7 * ((r ** 4 - r0 ** 4) / ((r0 + d * LAYERS) ** 4 - r0 ** 4));
  const tangent = () => ({ x: cx - w / 2 + travFrac(T) * w, y: cy - radius(T) });

  /* ---------- physics ---------- */
  const step = (h) => {
    // simulated sync with stalls
    if (running && !cancelling) {
      if (stall > 0) stall -= h;
      else { rate += (0.055 - rate) * h + (Math.random() - 0.5) * 0.04; rate = clamp(rate, 0.015, 0.11); target = Math.min(1, target + rate * h); if (Math.random() < h * 0.3) stall = 0.4 + Math.random() * 0.9; }
      if (target >= 1) running = false;
    }
    if (cancelling) { target = 0; slack = Math.max(0, slack - 700 * h); }   // the cone reels the loose loop back in
    const r = radius(T), J = inertia(r);
    if (hand) {
      // hand contact: the rim follows the finger (stiff, but the flywheel still has to be dragged)
      const wantOm = hand.v / r;
      om += (wantOm - om) * Math.min(1, h * 30 / Math.sqrt(J));
    } else {
      // motor: constant linear speed toward the target, torque limited; first takes up any slack
      const tgtT = target * TT, err = tgtT - T;
      const vmax = cancelling ? 1800 : 1300;
      const v = slack > 0.5 && !cancelling ? 380 : Math.sign(err) * Math.min(vmax, Math.sqrt(2 * 2600 * Math.abs(err) * 2 * Math.PI * r));   // brake-to-stop speed profile
      const wt = Math.abs(err) < 0.02 && slack < 0.5 ? 0 : v / r;
      const tau = clamp(9 * (wt - om), -70, 70);
      om += (tau / J) * h;
      om *= Math.exp(-0.25 * h);
    }
    // thread paid out backwards goes into slack; winding forward takes slack up first
    let dT = (om * h) / (2 * Math.PI);
    if (dT < 0) { const back = Math.max(dT, -T); if (!cancelling) slack = Math.min(420, slack - back * 2 * Math.PI * r); T += back; if (T <= 0 && om < 0) { om *= -0.25; } }
    else if (dT > 0) {
      const lin = dT * 2 * Math.PI * r;
      if (slack > 0) { const take = Math.min(slack, lin); slack -= take; dT -= take / (2 * Math.PI * r); }
      T += dT; if (T >= TT) { T = TT; if (!hand) om *= 0.2; }
    }
    ang += om * h;
    // level-wind guide: mass on a spring chasing the traverse point
    const gx = tangent().x;
    guide.v += (900 * (gx - guide.x) - 2 * 0.55 * 30 * guide.v) * h; guide.x += guide.v * h;
    // rope pigtail → guide, length = chord + slack
    const ex = guide.x, ey = railY;
    const chord = Math.hypot(ex - pig.x, ey - pig.y), seg = (chord + slack) / ROPE;
    for (let i = 1; i < ROPE; i++) { const vx = (rope.x[i] - rope.ox[i]) * 0.975, vy = (rope.y[i] - rope.oy[i]) * 0.975; rope.ox[i] = rope.x[i]; rope.oy[i] = rope.y[i]; rope.x[i] += vx; rope.y[i] += vy + 900 * h * h; }
    for (let it = 0; it < 10; it++) {
      rope.x[0] = pig.x; rope.y[0] = pig.y; rope.x[ROPE] = ex; rope.y[ROPE] = ey;
      for (let i = 1; i <= ROPE; i++) {
        const dx = rope.x[i] - rope.x[i - 1], dy = rope.y[i] - rope.y[i - 1], dd = Math.hypot(dx, dy) || 1e-4, k = (dd - seg) / dd;
        const wa = i === 1 ? 0 : i === ROPE ? 1 : 0.5;
        rope.x[i - 1] += dx * k * wa; rope.y[i - 1] += dy * k * wa;
        if (i < ROPE) { rope.x[i] -= dx * k * (1 - wa); rope.y[i] -= dy * k * (1 - wa); }
      }
      for (let i = 1; i < ROPE; i++) if (rope.y[i] > H - 10) { rope.y[i] = H - 10; rope.ox[i] = rope.x[i] - (rope.x[i] - rope.ox[i]) * 0.6; }
    }
    if (cancelling && T < 0.06 && slack < 0.5) { T = 0; om = 0; }
    if (cancelling && T <= 0.001 && slack < 0.5) { cancelling = false; target = 0; om = 0; syncButtons(); say("Sync cancelled. Spool empty."); }
  };

  /* ---------- render ---------- */
  const wood = (x0, x1, y0, y1) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, "#a8916c"); g.addColorStop(0.35, "#d7c29b"); g.addColorStop(0.7, "#9a8160"); g.addColorStop(1, "#6b573d"); return g; };
  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = radius(T), L = layerOf(T), rl = r0 + d * Math.floor(Math.min(T, TT - 1e-6) / TURNS), tf = travFrac(T), dirR = L % 2 === 0;
    // floor shadow
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(cx, cy + Rf + 12, w / 2 + 40, 7, 0, 0, Math.PI * 2); ctx.fill();
    // stand
    ctx.fillStyle = "#2a2a25"; ctx.fillRect(cx - 4, cy, 8, Rf + 10); ctx.fillRect(cx - w / 2 - 30, cy + Rf + 8, w + 60, 5);
    // supply cone (shrinks as thread leaves)
    const left = 1 - Math.min(T, TT) / TT;
    const ch = 34 + 58 * Math.sqrt(left), cb = (16 + 22 * Math.sqrt(left)) * (W < 520 ? 0.8 : 1);
    ctx.fillStyle = "#3b3a33"; ctx.beginPath(); ctx.moveTo(cone.x - 6, cone.y); ctx.lineTo(cone.x - 3, cone.y - 104); ctx.lineTo(cone.x + 3, cone.y - 104); ctx.lineTo(cone.x + 6, cone.y); ctx.fill();
    const cg = ctx.createLinearGradient(cone.x - cb, 0, cone.x + cb, 0); cg.addColorStop(0, "#9fbf24"); cg.addColorStop(0.45, "#d0ff41"); cg.addColorStop(1, "#7f9a1c");
    ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(cone.x - cb, cone.y - 2); ctx.lineTo(cone.x - cb * 0.42, cone.y - 2 - ch); ctx.lineTo(cone.x + cb * 0.42, cone.y - 2 - ch); ctx.lineTo(cone.x + cb, cone.y - 2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(23,23,20,.18)"; ctx.lineWidth = 1;
    for (let k = 1; k < 8; k++) { const y = cone.y - 2 - (ch * k) / 8, hw = cb - (cb * 0.58 * k) / 8; ctx.beginPath(); ctx.moveTo(cone.x - hw, y); ctx.lineTo(cone.x + hw, y + 2); ctx.stroke(); }
    // thread: cone tip → pigtail (straight, taut), rope → guide, guide → spool tangent
    const tp = tangent();
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    const thread = (fn) => { fn(); ctx.strokeStyle = "rgba(40,50,0,.5)"; ctx.lineWidth = 2.4; ctx.stroke(); fn(); ctx.strokeStyle = "#d0ff41"; ctx.lineWidth = 1.3; ctx.stroke(); };
    thread(() => { ctx.beginPath(); ctx.moveTo(cone.x, cone.y - 2 - ch); ctx.lineTo(pig.x, pig.y); });
    thread(() => { ctx.beginPath(); ctx.moveTo(rope.x[0], rope.y[0]); for (let i = 1; i < ROPE; i++) { const mx = (rope.x[i] + rope.x[i + 1]) / 2, my = (rope.y[i] + rope.y[i + 1]) / 2; ctx.quadraticCurveTo(rope.x[i], rope.y[i], mx, my); } ctx.lineTo(rope.x[ROPE], rope.y[ROPE]); });
    // pigtail + rail + guide
    ctx.strokeStyle = "#8a877b"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(pig.x, pig.y, 4, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#55534a"; ctx.fillRect(cx - w / 2 - 30, railY - 9, w + 60, 3);
    ctx.fillStyle = "#2f2e29"; ctx.beginPath(); ctx.roundRect(guide.x - 9, railY - 14, 18, 10, 3); ctx.fill();
    ctx.strokeStyle = "#a9a596"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(guide.x, railY, 3.4, 0, Math.PI * 2); ctx.stroke();

    // spool: barrel + wound thread (front view, axis horizontal)
    const x0 = cx - w / 2, x1 = cx + w / 2;
    ctx.fillStyle = wood(x0, x1, cy - r0, cy + r0); ctx.fillRect(x0, cy - r0, w, 2 * r0);
    const body = (rad, xa, xb) => {
      if (rad <= r0 + 0.1 || xb <= xa) return;
      const g = ctx.createLinearGradient(0, cy - rad, 0, cy + rad);
      g.addColorStop(0, "#6f8a14"); g.addColorStop(0.18, "#c4ef3a"); g.addColorStop(0.32, "#e4ff7a"); g.addColorStop(0.55, "#b4dc30"); g.addColorStop(0.85, "#5d7410"); g.addColorStop(1, "#3c4b08");
      ctx.fillStyle = g; ctx.fillRect(xa, cy - rad, xb - xa, 2 * rad);
      // cross-wound helices: both families scroll sideways with the turn, opposite ways
      ctx.save(); ctx.beginPath(); ctx.rect(xa, cy - rad, xb - xa, 2 * rad); ctx.clip();
      const pitch = w / TURNS * 0.5, sh = ((ang / (2 * Math.PI)) * pitch) % pitch;
      for (let fam = -1; fam <= 1; fam += 2) {
        ctx.strokeStyle = fam > 0 === dirR ? "rgba(23,30,0,.32)" : "rgba(23,30,0,.16)"; ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = xa - 2 * rad - pitch; x < xb + 2 * rad + pitch; x += pitch * 0.5) { const xs = x + fam * sh; ctx.moveTo(xs, cy - rad); ctx.lineTo(xs + fam * rad * 0.9, cy + rad); }
        ctx.stroke();
      }
      ctx.restore();
    };
    body(rl, x0, x1);
    // current layer: covered from its start edge to the traverse point
    if (T < TT) { const ra = rl + d; dirR ? body(ra, x0, x0 + tf * w) : body(ra, x0 + tf * w, x1); }
    // thread from guide to the tangent point on the spool
    thread(() => { ctx.beginPath(); ctx.moveTo(guide.x, railY); ctx.lineTo(tp.x, tp.y + 0.5); });
    // flanges: oblique discs, the right one shows its face with three turning holes
    const fl = (x, face) => {
      const a = Rf * 0.3;
      ctx.fillStyle = "#5b4a33"; ctx.beginPath(); ctx.ellipse(x, cy, a, Rf, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = wood(0, 0, cy - Rf, cy + Rf); ctx.beginPath(); ctx.ellipse(x + (face ? 5 : -5), cy, a, Rf, 0, 0, Math.PI * 2); ctx.fill();
      if (face) {
        ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.beginPath(); ctx.ellipse(x + 5, cy, a * 0.8, Rf * 0.86, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#171714"; ctx.beginPath(); ctx.ellipse(x + 5, cy, a * 0.12, Rf * 0.12, 0, 0, Math.PI * 2); ctx.fill();
        for (let k = 0; k < 3; k++) {
          const t = ang + (k * 2 * Math.PI) / 3, hx = x + 5 + Math.cos(t) * a * 0.55, hy = cy + Math.sin(t) * Rf * 0.55;
          ctx.fillStyle = "rgba(23,23,20,.75)"; ctx.beginPath(); ctx.ellipse(hx, hy, a * 0.14 * (0.6 + 0.4 * Math.abs(Math.cos(t))) + 1, Rf * 0.12, 0, 0, Math.PI * 2); ctx.fill();
        }
        // a lime index notch on the rim
        const t = ang - 0.9; ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.arc(x + 5 + Math.cos(t) * a * 0.93, cy + Math.sin(t) * Rf * 0.93, 3, 0, Math.PI * 2); ctx.fill();
      }
    };
    fl(x0 - 2, false); fl(x1 + 2, true);
  };

  const syncUI = () => {
    const pct = Math.round((Math.min(T, TT) / TT) * 100), L = layerOf(T) + (T > 0 ? 1 : 0), rpm = Math.round(Math.abs(om) * 60 / (2 * Math.PI));
    pctEl.textContent = String(pct); layerEl.textContent = String(T > 0 ? L : 0); rpmEl.textContent = String(rpm);
    bar.setAttribute("aria-valuenow", String(pct)); bar.setAttribute("aria-valuetext", `${pct}%, layer ${T > 0 ? L : 0} of ${LAYERS}`);
    readout.textContent = cancelling ? "unwinding · cancel" : pct >= 100 ? "full spool · synced" : slack > 2 ? "slack · taking it up" : running ? `winding · layer ${L} / ${LAYERS}` : pct ? `paused · ${pct}%` : "idle · empty spool";
    const m = Math.floor(pct / 25);
    if (!cancelling && m > milestone && m < 4) { milestone = m; say(`${m * 25}% synced.`); }
    if (pct >= 100 && !doneSaid) { doneSaid = true; milestone = 4; say("Sync complete. Full spool."); syncButtons(); }
    if (pct < 100) doneSaid = false;
    if (pct < milestone * 25) milestone = m;
  };
  const syncButtons = () => {
    go.textContent = T >= TT ? "Sync again" : running ? "Pause" : target > 0 ? "Resume" : "Start sync";
    cancel.disabled = !(target > 0 || T > 0) || cancelling;
  };

  /* ---------- loop ---------- */
  const energy = () => {
    let e = Math.abs(om) * 3 + Math.abs(guide.v) + Math.abs(target * TT - T) * 5 + slack + (running || cancelling || hand ? 100 : 0);
    for (let i = 0; i <= ROPE; i++) e += Math.abs(rope.x[i] - rope.ox[i]) + Math.abs(rope.y[i] - rope.oy[i]);
    return e;
  };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (RM && !hand) {
      // calm: no flywheel, the spool simply holds the wound amount; slack is taken up at once
      if (running && !cancelling) step(dt);
      slack = 0; T = cancelling ? 0 : target * TT; om = 0; guide.x = tangent().x; guide.v = 0;
      if (cancelling) { cancelling = false; target = 0; syncButtons(); say("Sync cancelled. Spool empty."); }
      for (let i = 0; i <= ROPE; i++) { const k = i / ROPE; rope.x[i] = rope.ox[i] = pig.x + (guide.x - pig.x) * k; rope.y[i] = rope.oy[i] = pig.y + (railY - pig.y) * k; }
    } else { acc += dt; let n = 0; while (acc >= STEP && n < 8) { step(STEP); acc -= STEP; n++; } if (n === 8) acc = 0; }
    draw(); syncUI(); syncButtons();
    quiet = energy() > 0.3 ? 0 : quiet + 1;
    if (quiet < 10 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  /* ---------- input ---------- */
  on(go, "click", () => {
    if (T >= TT) { T = 0; target = 0; slack = 0; milestone = 0; }
    cancelling = false; running = !running;
    syncButtons(); kick(); say(running ? "Syncing." : "Paused.");
  });
  on(cancel, "click", () => { running = false; cancelling = true; syncButtons(); kick(); say("Cancelling: unwinding the spool."); });
  const flick = (sign) => { if (RM) return; om += sign * 14 / Math.sqrt(inertia(radius(T))); kick(); };
  on(spoolEl, "keydown", (e) => {
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") { e.preventDefault(); flick(-1); say("Flicked back. Slack out."); }
    else if (e.key === "ArrowUp") { e.preventDefault(); flick(1); }
  });
  let drag = null;
  on(spoolEl, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); spoolEl.focus({ preventScroll: true, focusVisible: false });
    drag = { id: e.pointerId, y: e.clientY, t: performance.now() }; hand = { v: 0 };
    try { spoolEl.setPointerCapture(e.pointerId); } catch {}
    spoolEl.classList.add("is-drag"); kick();
  });
  on(spoolEl, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now(), dts = Math.max(0.008, (now - drag.t) / 1000);
    // the finger on the top of the rim: moving up winds forward
    hand.v = hand.v * 0.4 + (-(e.clientY - drag.y) / dts) * 0.6; drag.y = e.clientY; drag.t = now;
    if (RM) { T = clamp(T + (-(e.clientY - drag.y)) / (2 * Math.PI * radius(T)), 0, TT); }
    kick();
  });
  const up = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    try { spoolEl.releasePointerCapture(drag.id); } catch {}
    drag = null; hand = null; spoolEl.classList.remove("is-drag"); kick();
  };
  on(spoolEl, "pointerup", up); on(spoolEl, "pointercancel", up); on(spoolEl, "lostpointercapture", up);
  // keep hand.v decaying when the finger rests
  const decay = setInterval(() => { if (hand && drag && performance.now() - drag.t > 60) hand.v *= 0.5; }, 50);
  // drive it from real work: root.dispatchEvent(new CustomEvent("ts:progress", { detail: 0.42 }))
  on(root, "ts:progress", (e) => { running = false; cancelling = false; target = clamp(+e.detail || 0, 0, 1); syncButtons(); kick(); });

  /* ---------- layout + lifecycle ---------- */
  const layout = () => {
    if (!stage.getBoundingClientRect().width) return;
    W = stage.clientWidth; H = stage.clientHeight; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.ceil(W * dpr); canvas.height = Math.ceil(H * dpr);
    const small = W < 520;
    Rf = small ? 78 : 96; r0 = small ? 22 : 26; d = (Rf - r0 - 8) / LAYERS;
    w = small ? Math.min(140, W * 0.38) : Math.min(230, W * 0.34);
    cx = small ? W * 0.63 : W * 0.56; cy = H * 0.5 + 6; railY = cy - Rf - 34;
    cone = { x: small ? 46 : W * 0.14, y: cy + Rf + 12 }; pig = { x: small ? 40 : W * 0.2, y: railY - 20 };
    guide.x = tangent().x; guide.v = 0;
    for (let i = 0; i <= ROPE; i++) { const k = i / ROPE; rope.x[i] = rope.ox[i] = pig.x + (guide.x - pig.x) * k; rope.y[i] = rope.oy[i] = pig.y + (railY - pig.y) * k; }
    Object.assign(spoolEl.style, { left: cx - w / 2 - 34 + "px", top: cy - Rf - 6 + "px", width: w + 68 + "px", height: 2 * Rf + 12 + "px" });
    for (let i = 0; i < 30; i++) step(STEP);
    draw(); syncUI(); syncButtons(); kick();
  };
  const ro = new ResizeObserver(layout); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  layout();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect(); clearInterval(decay);
    cancelAnimationFrame(raf); raf = 0; clearTimeout(liveT);
    if (drag) { try { spoolEl.releasePointerCapture(drag.id); } catch {} }
  };
}
