// Camera Iris Toggle — a lens diaphragm as a privacy switch.
// State is one number, the openness a ∈ [0, 1] of the aperture ring (inradius r = a·Rmax, f = 1.4 / a). The ring is a
// damped spring with hard stops at both ends: when the blades meet (a = 0) or the ring hits the open stop (a = 1)
// the velocity reflects with a small coefficient of restitution, so a shut iris snaps and settles instead of easing.
// Geometry: N blades leave a regular N-gon; the polygon turns as it closes (as real irises do); each blade is the
// region between two curved seams that leave the polygon's vertices along its edges and curl toward the housing.
import { clamp, reduced } from "../../js/core.js";

const STOPS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];
const STIFF = 260, DAMP = 17;
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const PHOTO = new URL("../../assets/img/hall-sm.webp", import.meta.url).href;

export default function mount(root) {
  const host = root.querySelector(".ma-camera-iris-toggle");
  if (!host) return () => {};
  const lens = host.querySelector(".ci-lens"), canvas = lens.querySelector("canvas"), photo = host.querySelector("[data-ci-photo]");
  const sw = host.querySelector("[data-ci-switch]"), swl = host.querySelector("[data-ci-swl]"), dot = host.querySelector("[data-ci-dot]");
  const out = { f: host.querySelector("[data-ci-f]"), ev: host.querySelector("[data-ci-ev]"), n: host.querySelector("[data-ci-n]"), live: host.querySelector("[data-ci-live]"), hint: host.querySelector("[data-ci-hint]") };
  const ctx = canvas.getContext("2d");
  const N = clamp(parseInt(host.dataset.blades, 10) || 9, 5, 12);
  const calm = reduced();
  const listeners = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); listeners.push(() => el.removeEventListener(ev, fn, o)); };
  if (photo && !photo.getAttribute("src")) photo.src = PHOTO;
  if (!ctx) return () => {};
  out.n.textContent = String(N);

  const startOpen = host.dataset.open !== "false";
  const st = { a: startOpen ? 1 : 0, v: 0, t: startOpen ? 1 : 0, held: false };
  let lastOpen = 1, isOpen = startOpen;

  // f-stop bookkeeping: s is a continuous stop index (0 = f/1.4 … 8 = f/22, 9 = closed)
  const sOf = (a) => (a < 0.05 ? 9 : clamp(2 * Math.log2(1 / a), 0, 8.6));
  const aOfStop = (i) => (i >= 9 ? 0 : 1.4 / STOPS[i]);
  const fText = (a) => (a < 0.05 ? "closed" : `f/${(1.4 / a) < 9.5 ? (1.4 / a).toFixed(1).replace(/\.0$/, "") : Math.round(1.4 / a)}`);
  const nearestStop = (a) => { if (a < 0.05) return 9; let b = 0, e = Infinity; STOPS.forEach((f, i) => { const d = Math.abs(Math.log(1.4 / f) - Math.log(a)); if (d < e) { e = d; b = i; } }); return b; };

  // ---- sizes
  let S = 0, dpr = 1, C = 0, Rp = 0, Rh = 0, barrel = null;
  const layout = () => {
    const r = lens.getBoundingClientRect();
    if (!r.width) return false;
    S = r.width; dpr = Math.min(1.5, window.devicePixelRatio || 1); C = S / 2; Rp = S * 0.36; Rh = S * 0.375;
    canvas.width = Math.round(S * dpr); canvas.height = Math.round(S * dpr);
    barrel = paintBarrel(); return true;
  };
  // static outer barrel: knurled grip, engraved lip (painted once per size)
  const paintBarrel = () => {
    const b = document.createElement("canvas"); b.width = canvas.width; b.height = canvas.height;
    const g = b.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ring = (r0, r1, fill) => { g.beginPath(); g.arc(C, C, r1, 0, TAU); g.arc(C, C, r0, 0, TAU, true); g.fillStyle = fill; g.fill(); };
    const lg = g.createLinearGradient(0, 0, S, S); lg.addColorStop(0, "#3a3a35"); lg.addColorStop(0.45, "#151514"); lg.addColorStop(1, "#2b2b27");
    ring(S * 0.455, S * 0.5, lg);
    const ag = g.createLinearGradient(0, 0, S, S); ag.addColorStop(0, "#232320"); ag.addColorStop(1, "#0f0f0e");
    ring(Rh, S * 0.455, ag);                                       // aperture-ring band (stops are engraved on it)
    // knurl: fine radial ridges, lit from the top-left
    for (let i = 0; i < 160; i++) {
      const t = (i / 160) * TAU, lit = 0.5 + 0.5 * Math.cos(t + 2.35);
      g.strokeStyle = `rgba(255,255,255,${0.03 + 0.09 * lit})`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(C + Math.cos(t) * S * 0.462, C + Math.sin(t) * S * 0.462); g.lineTo(C + Math.cos(t) * S * 0.496, C + Math.sin(t) * S * 0.496); g.stroke();
    }
    ring(S * 0.448, S * 0.455, "#0d0d0c");
    const ig = g.createLinearGradient(0, 0, S, S); ig.addColorStop(0, "#2c2c28"); ig.addColorStop(1, "#121211");
    ring(Rh, Rh + S * 0.012, ig);
    g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 1; g.beginPath(); g.arc(C, C, Rh + S * 0.012, 0, TAU); g.stroke();
    return b;
  };

  // ---- blades
  const seam = (vx, vy, psi, out) => {
    // march from a vertex along the edge direction, curling (blades are curved), until the housing
    out.length = 0; out.push(vx, vy);
    let x = vx, y = vy; const ds = Rh / 16, k = 1.15 / Rh;
    for (let i = 0; i < 60; i++) {
      x += Math.cos(psi) * ds; y += Math.sin(psi) * ds; psi -= k * ds;
      const d = Math.hypot(x, y);
      if (d >= Rh) { out.push((x / d) * Rh, (y / d) * Rh); return Math.atan2(y, x); }
      out.push(x, y);
    }
    return Math.atan2(y, x);
  };
  const seams = Array.from({ length: N }, () => []), ends = new Float32Array(N), verts = new Float32Array(N * 2);

  const draw = () => {
    if (!S) return;
    const a = clamp(st.a, 0, 1), r = a * Rp * 1.005, rc = r / Math.cos(Math.PI / N), th0 = -Math.PI / 2 + (1 - a) * 1.15;
    for (let k = 0; k < N; k++) { const t = th0 + (k * TAU) / N; verts[k * 2] = Math.cos(t) * rc; verts[k * 2 + 1] = Math.sin(t) * rc; }
    for (let k = 0; k < N; k++) {
      const k1 = (k + 1) % N, phi = th0 + ((k + 0.5) * TAU) / N;
      ends[k] = seam(verts[k1 * 2], verts[k1 * 2 + 1], phi + Math.PI / 2, seams[k]);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, S, S);
    ctx.save(); ctx.translate(C, C);
    // inside the aperture: lens depth (vignette + faint coating tint)
    const vg = ctx.createRadialGradient(0, 0, Rp * 0.35, 0, 0, Rp);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = vg; ctx.beginPath(); ctx.arc(0, 0, Rp + 1, 0, TAU); ctx.fill();

    const bladePath = (k) => {
      const km = (k - 1 + N) % N, s = seams[k], sp = seams[km];
      ctx.beginPath(); ctx.moveTo(verts[k * 2], verts[k * 2 + 1]);
      for (let i = 0; i < s.length; i += 2) ctx.lineTo(s[i], s[i + 1]);
      ctx.arc(0, 0, Rh + 0.5, ends[k], ends[km], true);
      for (let i = sp.length - 2; i >= 0; i -= 2) ctx.lineTo(sp[i], sp[i + 1]);
      ctx.closePath();
    };
    for (let k = 0; k < N; k++) {
      const phi = th0 + ((k + 0.5) * TAU) / N, lit = 0.5 + 0.5 * Math.cos(phi + 2.35);   // light from the top-left
      const ex = Math.cos(phi) * r, ey = Math.sin(phi) * r;
      const g = ctx.createLinearGradient(ex, ey, Math.cos(phi) * Rh, Math.sin(phi) * Rh);
      const l0 = 26 + 30 * lit, l1 = 16 + 14 * lit;
      g.addColorStop(0, `rgb(${l0},${l0},${l0 - 3})`); g.addColorStop(1, `rgb(${l1},${l1},${l1 - 2})`);
      bladePath(k); ctx.fillStyle = g; ctx.fill();
      // the next blade's edge casts a soft shadow onto this one
      ctx.save(); ctx.clip();
      const sp = seams[(k - 1 + N) % N];
      ctx.strokeStyle = "rgba(0,0,0,0.38)"; ctx.lineWidth = 7; ctx.beginPath();
      for (let i = 0; i < sp.length; i += 2) (i ? ctx.lineTo(sp[i], sp[i + 1]) : ctx.moveTo(sp[i], sp[i + 1])); ctx.stroke();
      ctx.restore();
    }
    // seams: a hairline catch-light on each blade edge
    for (let k = 0; k < N; k++) {
      const s = seams[k], phi = th0 + ((k + 0.5) * TAU) / N, lit = 0.5 + 0.5 * Math.cos(phi + 2.35);
      ctx.strokeStyle = `rgba(255,255,250,${0.07 + 0.16 * lit})`; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i < s.length; i += 2) (i ? ctx.lineTo(s[i], s[i + 1]) : ctx.moveTo(s[i], s[i + 1])); ctx.stroke();
    }
    // aperture edge: polished bevel
    if (r > 0.5) {
      ctx.strokeStyle = "rgba(255,255,248,0.2)"; ctx.lineWidth = 1; ctx.beginPath();
      for (let k = 0; k <= N; k++) { const j = k % N; k ? ctx.lineTo(verts[j * 2], verts[j * 2 + 1]) : ctx.moveTo(verts[j * 2], verts[j * 2 + 1]); }
      ctx.stroke();
    }
    ctx.restore();

    if (barrel) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(barrel, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    // aperture ring: engraved stops turn with the ring, the index stays at 12 o'clock
    const s = sOf(a), rho = -s * 17 * DEG, fs = Math.max(8, S * 0.026);
    ctx.save(); ctx.translate(C, C);
    ctx.font = `500 ${fs}px ${getComputedStyle(host).getPropertyValue("--ma-font-mono") || "monospace"}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const labels = [...STOPS.map(String), "●"];
    labels.forEach((t, i) => {
      const ang = -Math.PI / 2 + rho + i * 17 * DEG, near = Math.abs(i - s) < 0.5;
      ctx.save(); ctx.rotate(ang + Math.PI / 2); ctx.translate(0, -S * 0.418);
      ctx.fillStyle = near ? "#d0ff41" : "rgba(242,241,234,0.5)"; ctx.fillText(t, 0, 0); ctx.restore();
      ctx.strokeStyle = "rgba(242,241,234,0.25)"; ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * S * 0.392, Math.sin(ang) * S * 0.392); ctx.lineTo(Math.cos(ang) * S * 0.4, Math.sin(ang) * S * 0.4); ctx.stroke();
    });
    // fixed index mark
    ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.arc(0, -S * 0.476, S * 0.009, 0, TAU); ctx.fill();
    // front-element reflection
    const rg = ctx.createLinearGradient(-Rp, -Rp, Rp * 0.2, Rp * 0.2);
    rg.addColorStop(0, "rgba(255,255,255,0.10)"); rg.addColorStop(0.5, "rgba(255,255,255,0.0)");
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, Rh, Math.PI * 0.95, Math.PI * 1.55); ctx.arc(-Rh * 0.1, -Rh * 0.1, Rh * 0.86, Math.PI * 1.55, Math.PI * 0.95, true); ctx.fill();
    ctx.restore();

    // exposure follows open area; readouts
    photo.style.setProperty("--ci-exp", (0.28 + 0.72 * a * a).toFixed(3));
    const ft = fText(a); if (out.f.textContent !== ft) out.f.textContent = ft;
    const ev = `${Math.round(a * a * 100)}%`; if (out.ev.textContent !== ev) out.ev.textContent = ev;
  };

  // ---- state + announcements
  let liveT = 0;
  const say = (m) => { clearTimeout(liveT); liveT = setTimeout(() => { out.live.textContent = m; }, 250); };
  const syncState = (announce) => {
    const open = st.t > 0.05;
    const si = nearestStop(st.t);
    lens.setAttribute("aria-valuenow", String(si)); lens.setAttribute("aria-valuetext", fText(st.t));
    if (open !== isOpen || announce) {
      isOpen = open; sw.setAttribute("aria-checked", String(open)); swl.textContent = open ? "Camera on" : "Camera off"; dot.classList.toggle("off", !open);
      host.dispatchEvent(new CustomEvent("ci:change", { detail: { open, f: open ? 1.4 / st.t : null } }));
      say(open ? `Camera on, ${fText(st.t)}` : "Camera off. The iris is closed.");
    }
  };
  const setTarget = (t, announce) => { st.t = clamp(t, 0, 1); if (st.t > 0.05) lastOpen = st.t; syncState(announce); kick(); };
  const toggle = () => setTarget(isOpen ? 0 : Math.max(lastOpen, 0.25), true);

  // ---- loop (runs only while the ring moves)
  let raf = 0, last = 0, visible = false;
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.033, (t - (last || t)) / 1000) || 1 / 60; last = t;
    let moving = false;
    if (calm) { st.a = st.t; st.v = 0; }
    else {
      const k = st.held ? 900 : STIFF, c = st.held ? 60 : DAMP;
      for (let i = 0; i < 4; i++) {
        const h = dt / 4;
        st.v += (-k * (st.a - st.t) - c * st.v) * h; st.a += st.v * h;
        if (st.a < 0) { st.a = 0; st.v = Math.abs(st.v) > 0.4 ? -st.v * 0.22 : 0; }       // blades meet
        if (st.a > 1) { st.a = 1; st.v = Math.abs(st.v) > 0.4 ? -st.v * 0.3 : 0; }        // open stop
      }
      moving = Math.abs(st.a - st.t) > 5e-4 || Math.abs(st.v) > 5e-3;
      if (!moving) { st.a = st.t; st.v = 0; }
    }
    draw();
    if (moving || st.held) kick();
  };
  const kick = () => { if (!raf && visible && !document.hidden) { if (performance.now() - last > 100) last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // ---- input: drag around the ring to stop down/open; a tap toggles
  let drag = null;
  const angAt = (e) => { const r = lens.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
  on(lens, "pointerdown", (e) => {
    if (e.button > 0) return;
    drag = { id: e.pointerId, a0: angAt(e), x: e.clientX, y: e.clientY, s0: sOf(st.t), moved: false };
    lens.setPointerCapture(e.pointerId); e.preventDefault();
  });
  on(lens, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    drag.moved = true; st.held = true;
    let da = angAt(e) - drag.a0; da = Math.atan2(Math.sin(da), Math.cos(da));
    const s = clamp(drag.s0 + da / (17 * DEG), 0, 9);
    st.t = s >= 8.6 ? 0 : clamp(1.4 / (1.4 * Math.pow(2, s / 2)), 0, 1);
    if (st.t > 0.05) lastOpen = st.t; syncState(false); kick();
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const moved = drag.moved; drag = null; st.held = false;
    if (!moved) toggle(); else { setTarget(st.t < 0.06 ? 0 : st.t, true); }
  };
  on(lens, "pointerup", end); on(lens, "pointercancel", end);
  on(lens, "keydown", (e) => {
    const cur = nearestStop(st.t);
    if (["ArrowRight", "ArrowUp"].includes(e.key)) { setTarget(aOfStop(Math.min(9, cur + 1)), true); e.preventDefault(); }
    else if (["ArrowLeft", "ArrowDown"].includes(e.key)) { setTarget(aOfStop(Math.max(0, cur - 1)), true); e.preventDefault(); }
    else if (e.key === "Home") { setTarget(1, true); e.preventDefault(); }
    else if (e.key === "End") { setTarget(0, true); e.preventDefault(); }
    else if (e.key === "Enter" || e.key === " ") { toggle(); e.preventDefault(); }
  });
  on(sw, "click", toggle);
  if (!matchMedia("(pointer: fine)").matches) out.hint.textContent = "Tap to shut";

  const ro = new ResizeObserver(() => { if (layout()) draw(); });
  ro.observe(lens);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? kick() : stop(); });
  io.observe(lens);
  const onVis = () => (document.hidden ? stop() : kick());
  document.addEventListener("visibilitychange", onVis);
  let alive = true;
  document.fonts?.ready?.then(() => { if (alive && S) draw(); });
  if (layout()) draw();
  syncState(false);

  return () => {
    alive = false; stop(); clearTimeout(liveT); io.disconnect(); ro.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    listeners.forEach((u) => u());
    canvas.width = canvas.height = 0; barrel = null;
  };
}
