import { clamp, reduced } from "../../js/core.js";

// Dice Roll Picker — a rigid-body die in a felt tray, rendered as a CSS 3D cube.
// State: position p, velocity v, orientation quaternion q, angular velocity ω (world). A cube's inertia is isotropic
// (I = m·s²/6), so an impulse J at arm r changes ω by (r × J)/I. Every 1/600 s substep each of the eight corners is
// tested against the floor and the four rims: if it's inside and closing, a normal impulse
// j = −(1+e)(v_r·n) / (1/m + |r×n|²/I) and a Coulomb friction impulse (≤ μ·j) are applied, plus a positional push.
// When the die has slept for a moment, the face whose normal points most up is the pick; a cocked die gets nudged.

const FACES = [
  { label: "Ana", n: [0, 1, 0], pips: 1 }, { label: "you", n: [0, -1, 0], pips: 6 },
  { label: "Kenji", n: [0, 0, 1], pips: 2 }, { label: "Sam", n: [0, 0, -1], pips: 5 },
  { label: "Mo", n: [1, 0, 0], pips: 3 }, { label: "Ines", n: [-1, 0, 0], pips: 4 },
];
const G = 34, E = 0.34, MU = 0.5, SUB = 1 / 600, M = 1, I = 1 / 6, H = 0.5;
const CORNERS = []; for (const x of [-H, H]) for (const y of [-H, H]) for (const z of [-H, H]) CORNERS.push([x, y, z]);

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const rotOf = (q) => {
  const [w, x, y, z] = q;
  return [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]];
};
const mul = (R, v) => [R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2], R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2], R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2]];
const qmul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
const qnorm = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return q.map((c) => c / l); };
const qaxis = (ax, ang) => { const s = Math.sin(ang / 2), l = Math.hypot(...ax) || 1; return [Math.cos(ang / 2), (ax[0] / l) * s, (ax[1] / l) * s, (ax[2] / l) * s]; };
// shortest rotation taking unit vector a to unit vector b
const qFromTo = (a, b) => { const c = cross(a, b), d = dot(a, b); if (d < -0.9999) return qaxis(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]), Math.PI); return qnorm([1 + d, c[0], c[1], c[2]]); };

export default function mount(root) {
  const host = root.querySelector(".ma-dice-roll-picker");
  if (!host) return () => {};
  const q$ = (s) => host.querySelector(s);
  const tray = q$("[data-dr-tray]"), dieEl = q$("[data-dr-die]"), shadow = q$("[data-dr-shadow]"), rollBtn = q$("[data-dr-roll]");
  const pickEl = q$("[data-dr-pick]"), kicker = q$("[data-dr-kicker]"), resultEl = q$("[data-dr-result]"), histEl = q$("[data-dr-history]"), countEl = q$("[data-dr-count]"), metaEl = q$("[data-dr-meta]"), live = q$("[data-dr-live]");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };

  /* ---------- build the cube ---------- */
  const faceEls = FACES.map((f) => {
    const el = document.createElement("div"); el.className = "dr-face";
    const b = document.createElement("b"); b.textContent = f.label;
    const pips = document.createElement("i"); for (let k = 0; k < f.pips; k++) pips.append(document.createElement("span"));
    el.append(b, pips);
    const [x, y, z] = f.n;
    const rot = y === 1 ? "rotateX(90deg)" : y === -1 ? "rotateX(-90deg)" : x === 1 ? "rotateY(90deg)" : x === -1 ? "rotateY(-90deg)" : z === -1 ? "rotateY(180deg)" : "";
    el.style.transform = `${rot} translateZ(calc(var(--dr-s) / 2))`;
    dieEl.append(el); return el;
  });

  /* ---------- state ---------- */
  let S = 76, HX = 2.5, HZ = 1.45;
  const st = { p: [0, H, 0], v: [0, 0, 0], q: qnorm(qmul(qaxis([0, 1, 0], 0.5), qaxis([1, 0, 0], 0))), w: [0, 0, 0] };
  let raf = 0, last = 0, acc = 0, visible = true, sleepT = 0, rolling = false, held = null, rolls = 0, nudges = 0, upIdx = 0;
  const history = [];

  const measure = () => {
    const r = tray.getBoundingClientRect(); if (!r.width) return;
    S = parseFloat(getComputedStyle(host).getPropertyValue("--dr-s")) || 76;
    HX = Math.max(1.6, (r.width * 0.86) / S / 2); HZ = Math.max(1.1, Math.min(1.6, (r.height * 0.62) / S / 2));
    host.style.setProperty("--dr-fw", `${(HX * 2 + 0.3) * S}px`); host.style.setProperty("--dr-fd", `${(HZ * 2 + 0.3) * S}px`);
    st.p[0] = clamp(st.p[0], -HX + H, HX - H); st.p[2] = clamp(st.p[2], -HZ + H, HZ - H);
  };

  const render = () => {
    const R = rotOf(st.q);
    // physics y-up → CSS y-down: M = B·R·B with B = diag(1, −1, 1)
    const m = [[R[0][0], -R[0][1], R[0][2]], [-R[1][0], R[1][1], -R[1][2]], [R[2][0], -R[2][1], R[2][2]]];
    const tx = st.p[0] * S, ty = -st.p[1] * S, tz = st.p[2] * S;
    dieEl.style.transform = `matrix3d(${m[0][0]},${m[1][0]},${m[2][0]},0,${m[0][1]},${m[1][1]},${m[2][1]},0,${m[0][2]},${m[1][2]},${m[2][2]},0,${tx.toFixed(2)},${ty.toFixed(2)},${tz.toFixed(2)},1)`;
    const hgt = Math.max(0, st.p[1] - H), sc = 1 + hgt * 0.35;
    shadow.style.transform = `translate3d(${(tx + hgt * 6).toFixed(2)}px, -0.5px, ${tz.toFixed(2)}px) rotateX(90deg) scale(${sc.toFixed(3)})`;
    shadow.style.opacity = (0.75 / (1 + hgt * 0.9)).toFixed(3);
  };
  const upFace = () => {
    const R = rotOf(st.q); let best = 0, bv = -2;
    FACES.forEach((f, i) => { const n = mul(R, f.n); if (n[1] > bv) { bv = n[1]; best = i; } });
    return { i: best, cos: bv };
  };
  const markUp = (i) => faceEls.forEach((el, k) => el.classList.toggle("is-up", k === i));

  /* ---------- physics ---------- */
  const impulseAt = (r, n, e, pen) => {
    const vr = [st.v[0] + (st.w[1] * r[2] - st.w[2] * r[1]), st.v[1] + (st.w[2] * r[0] - st.w[0] * r[2]), st.v[2] + (st.w[0] * r[1] - st.w[1] * r[0])];
    const vn = dot(vr, n);
    st.p[0] += n[0] * pen * 0.6; st.p[1] += n[1] * pen * 0.6; st.p[2] += n[2] * pen * 0.6;
    if (vn >= 0) return 0;
    const rn = cross(r, n), kN = 1 / M + dot(rn, rn) / I;
    const ee = vn > -0.6 ? 0 : e;
    const j = (-(1 + ee) * vn) / kN;
    let J = [n[0] * j, n[1] * j, n[2] * j];
    const vt = [vr[0] - vn * n[0], vr[1] - vn * n[1], vr[2] - vn * n[2]], vtl = Math.hypot(...vt);
    if (vtl > 1e-5) {
      const t = vt.map((c) => c / vtl), rt = cross(r, t), kT = 1 / M + dot(rt, rt) / I;
      const jt = Math.min(vtl / kT, MU * j);
      J = [J[0] - t[0] * jt, J[1] - t[1] * jt, J[2] - t[2] * jt];
    }
    st.v[0] += J[0] / M; st.v[1] += J[1] / M; st.v[2] += J[2] / M;
    const dw = cross(r, J); st.w[0] += dw[0] / I; st.w[1] += dw[1] / I; st.w[2] += dw[2] / I;
    return -vn;
  };
  const step = (h) => {
    if (held) {
      const k = 60;
      const nv = [(held.tx - st.p[0]) * k * 0.2, (1.4 - st.p[1]) * 12, (held.tz - st.p[2]) * k * 0.2];
      st.v = nv; st.p = [st.p[0] + nv[0] * h, st.p[1] + nv[1] * h, st.p[2] + nv[2] * h];
      st.w = [st.w[0] * (1 - 3 * h) + nv[2] * 0.4 * h, st.w[1] * (1 - 3 * h), st.w[2] * (1 - 3 * h) - nv[0] * 0.4 * h];
    } else {
      st.v[1] -= G * h;
      st.v = st.v.map((c) => c * (1 - 0.05 * h)); st.w = st.w.map((c) => c * (1 - 0.25 * h));
      st.p = [st.p[0] + st.v[0] * h, st.p[1] + st.v[1] * h, st.p[2] + st.v[2] * h];
    }
    const wl = Math.hypot(...st.w);
    if (wl > 1e-6) st.q = qnorm(qmul(qaxis(st.w, wl * h), st.q));
    if (held) return;
    const R = rotOf(st.q);
    // deepest-first contacts for each plane
    const planes = [[[0, 1, 0], 0], [[1, 0, 0], -HX], [[-1, 0, 0], -HX], [[0, 0, 1], -HZ], [[0, 0, -1], -HZ]];
    for (const [n, d] of planes) {
      const hits = [];
      for (const c of CORNERS) { const r = mul(R, c); const x = [st.p[0] + r[0], st.p[1] + r[1], st.p[2] + r[2]]; const pen = d - dot(n, x); if (pen > 0) hits.push({ r, pen }); }
      hits.sort((a, b) => b.pen - a.pen);
      for (const hh of hits) impulseAt(hh.r, n, n[1] ? E : 0.5, hh.pen / hits.length);
    }
  };
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.034, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= SUB) { step(SUB); acc -= SUB; }
    render();
    const calm = !held && Math.hypot(...st.v) < 0.06 && Math.hypot(...st.w) < 0.12 && st.p[1] < H + 0.05;
    sleepT = calm ? sleepT + dt : 0;
    if (rolling && !held) { const u = upFace(); if (u.i !== upIdx) { upIdx = u.i; markUp(-1); } }
    if (sleepT > 0.28) { settle(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => { sleepT = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(tick); };

  const settle = () => {
    st.v = [0, 0, 0]; st.w = [0, 0, 0];
    const u = upFace();
    if (u.cos < 0.94 && nudges < 3) {
      nudges++; metaEl.textContent = "cocked · nudging"; say("Cocked against the rim, nudging it flat.");
      st.v = [-st.p[0] * 0.8, 3.2, -st.p[2] * 0.8]; st.w = [(Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 6]; kick(); return;
    }
    // ease the last hair onto the face so the readout and the picture agree
    const R = rotOf(st.q), n = mul(R, FACES[u.i].n); st.q = qnorm(qmul(qFromTo(n, [0, 1, 0]), st.q)); st.p[1] = H; render();
    if (rolling) finish(u.i);
  };
  const finish = (i) => {
    rolling = false; nudges = 0; upIdx = i; markUp(i);
    const f = FACES[i]; rolls++;
    pickEl.replaceChildren(); const sp = document.createElement("span"); sp.textContent = f.label === "you" ? "You" : f.label; pickEl.append(sp, document.createTextNode(f.label === "you" ? " present." : " presents."));
    kicker.textContent = `rolled ${f.pips} · ${rolls === 1 ? "first throw" : "throw " + rolls}`;
    host.classList.add("is-picked");
    if (!RM) { resultEl.classList.remove("is-in"); void resultEl.offsetWidth; resultEl.classList.add("is-in"); }
    history.unshift(f); if (history.length > 5) history.pop();
    histEl.replaceChildren(...history.map((h) => { const li = document.createElement("li"); const b = document.createElement("b"); b.textContent = String(h.pips); li.append(b, document.createTextNode(h.label)); return li; }));
    countEl.textContent = `${rolls} roll${rolls === 1 ? "" : "s"}`; metaEl.textContent = `at rest · ${f.pips} up`;
    say(`Rolled ${f.pips}: ${f.label === "you" ? "you present" : f.label + " presents"}.`);
    host.dispatchEvent(new CustomEvent("dr:result", { bubbles: true, detail: { index: i, label: f.label } }));
  };

  const roll = (vx, vz) => {
    if (RM) {
      const i = Math.floor(Math.random() * 6); st.q = qnorm(qmul(qaxis([0, 1, 0], Math.random() * 6.28), qFromTo(FACES[i].n, [0, 1, 0]))); st.p = [0, H, 0]; render(); rolling = true; finish(i); return;
    }
    rolling = true; nudges = 0; host.classList.remove("is-picked"); markUp(-1); kicker.textContent = "tumbling…"; metaEl.textContent = "rolling";
    const side = Math.random() < 0.5 ? -1 : 1;
    if (vx === undefined) { st.p = [side * (HX - 0.8), 1.6, HZ - 0.7]; vx = -side * (5 + Math.random() * 3); vz = -(2 + Math.random() * 2.5); }
    st.v = [vx, 2.5 + Math.random() * 2, vz];
    st.w = [(Math.random() - 0.5) * 34 - vz * 3.5, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 34 + vx * 3.5];
    st.q = qnorm(qmul(qaxis([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5], Math.random() * 6), st.q));
    kick();
  };
  on(rollBtn, "click", () => roll());
  host.__dr = { roll: () => roll(), state: () => ({ p: st.p.slice(), up: upFace(), rolling, rolls }) };

  /* ---------- flick ---------- */
  const toWorld = (e) => { const r = tray.getBoundingClientRect(); return { x: (e.clientX - r.left - r.width / 2) / S, z: (e.clientY - r.top - r.height * 0.52) / (S * 0.74) }; };
  on(tray, "pointerdown", (e) => {
    if (e.button > 0) return;
    if (RM) { roll(); return; }
    e.preventDefault(); try { tray.setPointerCapture(e.pointerId); } catch {}
    const w = toWorld(e); held = { id: e.pointerId, tx: clamp(w.x, -HX + H, HX - H), tz: clamp(w.z, -HZ + H, HZ - H), hist: [{ x: w.x, z: w.z, t: performance.now() }], moved: 0 };
    tray.classList.add("is-drag"); rolling = true; markUp(-1); host.classList.remove("is-picked"); kicker.textContent = "in hand"; metaEl.textContent = "in hand";
    kick();
  });
  on(tray, "pointermove", (e) => {
    if (!held || e.pointerId !== held.id) return;
    const w = toWorld(e), now = performance.now();
    held.moved += Math.hypot(w.x - held.hist[held.hist.length - 1].x, w.z - held.hist[held.hist.length - 1].z);
    held.tx = clamp(w.x, -HX + H, HX - H); held.tz = clamp(w.z, -HZ + H, HZ - H);
    held.hist.push({ x: w.x, z: w.z, t: now }); while (held.hist.length > 2 && now - held.hist[0].t > 90) held.hist.shift();
    kick();
  });
  const release = (e) => {
    if (!held || (e && e.pointerId !== held.id)) return;
    const hs = held.hist, a = hs[0], b = hs[hs.length - 1], dt = Math.max(16, b.t - a.t) / 1000, moved = held.moved;
    held = null; tray.classList.remove("is-drag");
    if (moved < 0.15) { roll(); return; }
    roll(clamp((b.x - a.x) / dt, -14, 14), clamp((b.z - a.z) / dt, -10, 10));
  };
  on(tray, "pointerup", release); on(tray, "pointercancel", release);
  on(tray, "keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); roll(); } });
  on(host, "keydown", (e) => { if ((e.key === "r" || e.key === "R") && !e.metaKey && !e.ctrlKey && e.target.tagName !== "INPUT") { e.preventDefault(); roll(); } });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(() => { measure(); render(); }); ro.observe(tray);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && (rolling || held)) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && (rolling || held)) kick(); });
  measure();
  // rest showing a corner of the die rather than a flat face: a little yaw, face 0 up
  st.q = qnorm(qmul(qaxis([0, 1, 0], 0.6), [1, 0, 0, 0]));
  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    dieEl.replaceChildren(); histEl.replaceChildren();
    host.classList.remove("is-picked");
    host.style.removeProperty("--dr-fw"); host.style.removeProperty("--dr-fd");
    delete host.__dr;
  };
}
