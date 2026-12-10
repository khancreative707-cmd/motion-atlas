import { clamp, reduced } from "../../js/core.js";

// Newton's Cradle Inbox — an unread badge on a Newton's cradle.
// Five pendulums θ'' = −(g/L)·sin θ − air·θ'. Collisions are resolved in x-space with sequential impulses between
// touching neighbours (equal masses, restitution e): v₁' = ((1−e)v₁ + (1+e)v₂)/2, v₂' = ((1+e)v₁ + (1−e)v₂)/2, swept
// left→right and back several times per 1/480 s substep — which is exactly what makes one ball in send one ball out,
// two in send two out. A held ball is kinematic (infinite mass) and shoves its neighbours. A ping is an invisible
// hand lifting the first ball and letting go; the count changes when the knock reaches the last ball.

const N = 5, R = 22, L = 170, GL = 32.6, AIR = 0.12, RESTITUTION = 0.965, SUB = 1 / 480;
const TOP = 40, CX = 210, LIFT = -0.62;
const ax = (i) => CX + (i - (N - 1) / 2) * 2 * R;
const NS = "http://www.w3.org/2000/svg";
const FEED = [
  { from: "Ana", text: "left a comment on Hero v3" },
  { from: "Deploy", text: "preview for #212 is ready" },
  { from: "Kenji", text: "“tiny tweak, promise”" },
  { from: "Billing", text: "invoice 0412 was paid" },
  { from: "Mo", text: "shared Tide Text with you" },
  { from: "Ines", text: "moved review to 4:30" },
  { from: "CI", text: "main is green again" },
];

function makeClack() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const out = ctx.createGain(); out.gain.value = 0.3; out.connect(ctx.destination);
  return {
    ctx,
    hit(v) {
      const t = ctx.currentTime + 0.002, a = Math.min(1, v / 260);
      for (const [f, d] of [[3150, 0.05], [5230, 0.03], [7480, 0.018]]) {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * (0.98 + Math.random() * 0.04);
        g.gain.setValueAtTime(0.45 * a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.02);
      }
    },
    close() { ctx.close().catch(() => {}); },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-newtons-cradle");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const svg = q("[data-nc-svg]"), defs = q("[data-nc-defs]"), frameG = q("[data-nc-frame]"), shadG = q("[data-nc-shadows]"), strG = q("[data-nc-strings]"), ballG = q("[data-nc-balls]");
  const countEl = q("[data-nc-count]"), wordEl = q("[data-nc-word]"), listEl = q("[data-nc-list]"), readout = q("[data-nc-readout]"), live = q("[data-nc-live]");
  const pingBtn = q("[data-nc-ping]"), clearBtn = q("[data-nc-clear]"), soundBtn = q("[data-nc-sound]"), soundLabel = q("[data-nc-sound-label]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const mk = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };

  /* ---------- build the rig once ---------- */
  const uid = "nc" + Math.random().toString(36).slice(2, 8);
  const steel = mk("radialGradient", { id: uid + "-steel", cx: "38%", cy: "32%", r: "75%" }, defs);
  mk("stop", { offset: "0", "stop-color": "#f4f3ee" }, steel); mk("stop", { offset: ".28", "stop-color": "#b7b5ab" }, steel); mk("stop", { offset: ".7", "stop-color": "#4a4943" }, steel); mk("stop", { offset: "1", "stop-color": "#1d1d1a" }, steel);
  mk("rect", { x: 34, y: 262, width: 352, height: 22, rx: 6, class: "nc-base" }, frameG);
  mk("rect", { x: 34, y: 262, width: 352, height: 3, rx: 1.5, class: "nc-base-top" }, frameG);
  mk("rect", { x: 56, y: 30, width: 8, height: 234, rx: 4, class: "nc-post" }, frameG);
  mk("rect", { x: 356, y: 30, width: 8, height: 234, rx: 4, class: "nc-post" }, frameG);
  mk("rect", { x: 52, y: TOP - 8, width: 316, height: 10, rx: 5, class: "nc-bar" }, frameG);
  const balls = [], hls = [], shadows = [], strs = [];
  for (let i = 0; i < N; i++) {
    shadows.push(mk("ellipse", { cx: ax(i), cy: 266, rx: R * 0.9, ry: 3.2, class: "nc-shadow" }, shadG));
    strs.push([mk("line", { x1: ax(i) - 16, y1: TOP, x2: ax(i), y2: TOP + L - R }, strG), mk("line", { x1: ax(i) + 16, y1: TOP, x2: ax(i), y2: TOP + L - R }, strG)]);
    balls.push(mk("circle", { cx: ax(i), cy: TOP + L, r: R, fill: `url(#${uid}-steel)` }, ballG));
    hls.push(mk("ellipse", { cx: ax(i) - 7, cy: TOP + L - 9, rx: 5, ry: 3, class: "nc-hl" }, ballG));
  }
  const badge = mk("g", { "aria-hidden": "true" }, ballG);
  mk("circle", { r: 13, class: "nc-count-bg" }, badge);
  const badgeTxt = mk("text", { y: 5, "text-anchor": "middle", class: "nc-count-txt" }, badge);

  /* ---------- state ---------- */
  const th = new Float64Array(N), om = new Float64Array(N);
  const held = new Array(N).fill(null);                // target angle while held
  let unread = clamp(parseInt(host.dataset.unread, 10) || 0, 0, 99), feedI = 0;
  let pending = [], drag = null, raf = 0, last = 0, acc = 0, visible = true, quiet = 0;
  let hand = null, synth = null, soundOn = false, lastClack = 0, pendingTimer = 0, autoLeft = host.dataset.auto === "false" ? 0 : 3;

  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const word = (n) => (n === 0 ? "inbox zero, briefly" : n === 1 ? "unread, just the one" : n < 5 ? "unread, and counting" : "unread — it's a pile");
  const setCount = (n, bump) => {
    unread = n; countEl.textContent = String(n); wordEl.textContent = word(n); badgeTxt.textContent = n > 9 ? "9+" : String(n);
    badge.style.display = n ? "" : "none";
    if (readout) readout.textContent = `${n} unread`;
    svg.setAttribute("aria-label", `Newton's cradle, ${n} unread. Press to ping`);
    if (bump && !RM) { countEl.classList.remove("is-bump"); void countEl.offsetWidth; countEl.classList.add("is-bump"); }
    host.dispatchEvent(new CustomEvent("nc:count", { bubbles: true, detail: { count: n } }));
  };
  const addRow = (m, fresh) => {
    const li = document.createElement("li"); if (fresh) li.className = "is-new";
    const av = document.createElement("span"); av.className = "nc-av"; av.textContent = m.from[0];
    const msg = document.createElement("span"); msg.className = "nc-msg"; const b = document.createElement("b"); b.textContent = m.from; const s = document.createElement("span"); s.textContent = " · " + m.text; msg.append(b, s);
    const t = document.createElement("span"); t.className = "nc-t"; t.textContent = fresh ? "now" : "2m";
    li.append(av, msg, t);
    listEl.prepend(li);
    while (listEl.children.length > 4) listEl.lastElementChild.remove();
  };
  const deliver = () => {
    const m = pending.shift(); if (!m) return;
    clearTimeout(pendingTimer);
    addRow(m, true); setCount(unread + 1, true);
    say(`New from ${m.from}: ${m.text.replace(/[“”]/g, "")}. ${unread} unread.`);
  };

  /* ---------- physics ---------- */
  const xOf = (i) => ax(i) + L * Math.sin(th[i]);
  const collide = () => {
    let hit = 0, lastHit = -1;
    for (let pass = 0; pass < 6; pass++) {
      const fwd = pass % 2 === 0;
      for (let k = 0; k < N - 1; k++) {
        const i = fwd ? k : N - 2 - k, j = i + 1;
        const gap = xOf(j) - xOf(i) - 2 * R;
        if (gap >= 0) continue;
        const ci = L * Math.cos(th[i]), cj = L * Math.cos(th[j]);
        const vi = ci * om[i], vj = cj * om[j];
        const wi = held[i] !== null ? 0 : 1, wj = held[j] !== null ? 0 : 1;
        if (vi > vj) {
          if (wi && wj) {
            const e = RESTITUTION;
            const ni = ((1 - e) * vi + (1 + e) * vj) / 2, nj = ((1 + e) * vi + (1 - e) * vj) / 2;
            om[i] = ni / ci; om[j] = nj / cj;
          } else if (wj) { om[j] = clamp((vi * (1 + RESTITUTION) - vj * RESTITUTION) / cj, -7, 7); }
          else if (wi) { om[i] = clamp((vj * (1 + RESTITUTION) - vi * RESTITUTION) / ci, -7, 7); }
          const imp = vi - vj; if (imp > hit) hit = imp; if (j === N - 1 && imp > 25) lastHit = j; if (i === 0 && imp > 25 && j === 1 && !fwd) {}
        }
        // positional fix: push apart by the overlap, shared by the free ones
        const tw = wi + wj; if (!tw) continue;
        const o = -gap;
        if (wi) th[i] = Math.asin(clamp((xOf(i) - (o * wi) / tw - ax(i)) / L, -0.99, 0.99));
        if (wj) th[j] = Math.asin(clamp((xOf(j) + (o * wj) / tw - ax(j)) / L, -0.99, 0.99));
      }
    }
    return { hit, lastHit };
  };
  const step = (h) => {
    if (hand) {
      // the invisible hand: lift ball 0 smoothly, hold a beat, let go
      hand.t += h;
      if (hand.t < 0.55) { const p = hand.t / 0.55, e = p * p * (3 - 2 * p); held[0] = hand.from + (LIFT - hand.from) * e; }
      else if (hand.t < 0.8) held[0] = LIFT;
      else { held[0] = null; th[0] = LIFT; om[0] = 0; hand = null; }
    }
    for (let i = 0; i < N; i++) {
      if (held[i] !== null) {
        // the hand is a stiff follower, not a teleport, so the velocity it hands on stays physical
        const prev = th[i]; th[i] += (held[i] - th[i]) * Math.min(1, h * 26);
        om[i] = clamp((th[i] - prev) / h, -7, 7); continue;
      }
      om[i] += (-GL * Math.sin(th[i]) - AIR * om[i]) * h;
      th[i] += om[i] * h;
    }
    const { hit, lastHit } = collide();
    if (hit > 12) {
      const now = performance.now();
      if (soundOn && synth && now - lastClack > 30) { lastClack = now; synth.hit(hit); }
      if (lastHit === N - 1 && pending.length && !hand) deliver();
    }
  };
  const settled = () => !hand && !drag && held.every((x) => x === null) && th.every((t) => Math.abs(t) < 0.0015) && om.every((w) => Math.abs(w) < 0.01);

  const render = () => {
    for (let i = 0; i < N; i++) {
      const x = xOf(i), y = TOP + L * Math.cos(th[i]);
      balls[i].setAttribute("cx", x.toFixed(2)); balls[i].setAttribute("cy", y.toFixed(2));
      hls[i].setAttribute("cx", (x - 7).toFixed(2)); hls[i].setAttribute("cy", (y - 9).toFixed(2));
      const lift = (TOP + L) - y;
      shadows[i].setAttribute("cx", x.toFixed(2)); shadows[i].setAttribute("rx", (R * 0.9 + lift * 0.12).toFixed(2)); shadows[i].setAttribute("opacity", (1 - Math.min(0.7, lift / 90)).toFixed(2));
      const sx = x - Math.sin(th[i]) * R, sy = y - Math.cos(th[i]) * R;
      strs[i][0].setAttribute("x2", sx.toFixed(2)); strs[i][0].setAttribute("y2", sy.toFixed(2));
      strs[i][1].setAttribute("x2", sx.toFixed(2)); strs[i][1].setAttribute("y2", sy.toFixed(2));
      if (i === N - 1) badge.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
    }
  };

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.04, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= SUB) { step(SUB); acc -= SUB; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 4) { th.fill(0); om.fill(0); render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  /* ---------- arrivals ---------- */
  const ping = (m) => {
    pending.push(m || FEED[feedI++ % FEED.length]);
    if (RM) { deliver(); return; }
    if (!hand && held[0] === null) hand = { t: 0, from: th[0] };
    // fallback: if the knock never reaches the end (someone is holding a ball), deliver anyway
    clearTimeout(pendingTimer); timers.delete(pendingTimer);
    pendingTimer = later(() => { while (pending.length) deliver(); }, 2600);
    kick();
  };
  const clearAll = () => {
    pending = [];
    [...listEl.children].forEach((li) => li.classList.add("is-read"));
    if (unread) { setCount(0, true); say("All caught up."); }
    if (!RM) { om[N - 1] += 0.9; kick(); }
  };

  /* ---------- pointer: grab a ball ---------- */
  const toSvg = (e) => { const r = svg.getBoundingClientRect(), s = r.width / 420; return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s }; };
  on(svg, "pointerdown", (e) => {
    if (e.button > 0) return;
    host.classList.remove("is-kbd");
    const p = toSvg(e);
    let best = -1, bd = 1e9;
    for (let i = 0; i < N; i++) { const d = Math.hypot(p.x - xOf(i), p.y - (TOP + L * Math.cos(th[i]))); if (d < bd) { bd = d; best = i; } }
    if (bd > R * 2.4) return;
    e.preventDefault();
    hand = null;
    drag = { id: e.pointerId, i: best };
    try { svg.setPointerCapture(e.pointerId); } catch {}
    svg.classList.add("is-drag");
    held[best] = th[best];
    kick();
  });
  on(svg, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = toSvg(e), i = drag.i;
    const a = Math.atan2(p.x - ax(i), Math.max(20, p.y - TOP));
    held[i] = clamp(a, -1.05, 1.05);
    if (RM) { th[i] = held[i]; render(); }
    kick();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    try { svg.releasePointerCapture(drag.id); } catch {}
    held[drag.i] = null; om[drag.i] *= 0.3;
    if (RM) { th.fill(0); render(); }
    drag = null; svg.classList.remove("is-drag");
    kick();
  };
  on(svg, "pointerup", release); on(svg, "pointercancel", release); on(svg, "lostpointercapture", release);

  on(svg, "keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); host.classList.add("is-kbd"); ping(); }
    else if (e.key === "ArrowLeft" && !RM) { e.preventDefault(); host.classList.add("is-kbd"); if (!hand) hand = { t: 0, from: th[0] }; kick(); }
    else if (e.key === "ArrowRight" && !RM) { e.preventDefault(); host.classList.add("is-kbd"); om[N - 1] += 3.2; kick(); }
  });
  on(pingBtn, "click", () => ping());
  on(clearBtn, "click", clearAll);
  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn && !synth) { synth = makeClack(); if (!synth) { soundOn = false; soundLabel.textContent = "No audio"; return; } }
    if (soundOn) synth.ctx.resume().catch(() => {});
    soundBtn.setAttribute("aria-pressed", String(soundOn));
    soundLabel.textContent = soundOn ? "Clack on" : "Clack off";
  });

  host.__nc = { push: (m) => ping(m && m.from ? m : undefined), clear: clearAll };

  /* ---------- demo arrivals, only while on screen ---------- */
  const auto = () => {
    if (autoLeft <= 0) return;
    if (visible && !document.hidden && !drag) { autoLeft--; ping(); }
    if (autoLeft > 0) later(auto, 6500);
  };

  /* ---------- lifecycle ---------- */
  let booted = false;
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible && !booted) { booted = true; if (autoLeft) later(auto, 1800); }
    if (visible && !settled()) kick();
  });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });

  for (let k = 0; k < unread; k++) addRow(FEED[FEED.length - 1 - k], false);
  setCount(unread, false);
  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    if (synth) { synth.close(); synth = null; }
    defs.replaceChildren(); frameG.replaceChildren(); shadG.replaceChildren(); strG.replaceChildren(); ballG.replaceChildren(); listEl.replaceChildren();
    host.classList.remove("is-kbd");
    delete host.__nc;
  };
}
