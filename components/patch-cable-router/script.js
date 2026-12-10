import { clamp, reduced } from "../../js/core.js";

// Patch Cable Router — integrations on a modular patchbay.
// Each cord is a verlet rope: N points, position-based (x += (x − x_prev)·DAMP + g·dt²), ITER relaxation passes of
// fixed-length segment constraints, ends pinned to a jack or to the hand, a soft floor. Plugged cords keep the length
// they were given (SLACK × the jack distance, eased in), so they sag into catenary-like bellies and swing when
// touched. A free end (pulled or rejected plug) drops and dangles, then the cord fades out. Signals are a pulse that
// travels the polyline by arc length.

const N = 22, SLACK = 1.18, GRAV = 1500, ITER = 14, DAMP = 0.992, STEP = 1 / 120;
const W = 600, H = 470;
const SRC = [["gmail", "Gmail", "new mail"], ["calendar", "Calendar", "event soon"], ["stripe", "Stripe", "payment"], ["github", "GitHub", "pull request"]];
const DST = [["slack", "Slack", "#ops"], ["notion", "Notion", "inbox db"], ["sheets", "Sheets", "ledger"], ["webhook", "Webhook", "POST /hook"]];
const COLORS = ["#d0ff41", "#f2f1ea", "#9aa86a", "#c98b5b", "#7d8a96", "#d9c27a"];

export default function mount(root) {
  const host = root.querySelector(".ma-patch-cable-router");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const bay = q("[data-pc-bay]"), canvas = q("[data-pc-canvas]"), jacksEl = q("[data-pc-jacks]"), routesEl = q("[data-pc-routes]"), metaEl = q("[data-pc-meta]");
  const testBtn = q("[data-pc-test]"), clearBtn = q("[data-pc-clear]"), live = q("[data-pc-live]");
  const g = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  /* ---------- jacks ---------- */
  const jacks = {};
  const mkJack = ([id, name, sub], i, side) => {
    const x = side === "src" ? 64 : W - 64, y = 118 + i * 92;
    const b = document.createElement("button"); b.type = "button"; b.className = "pc-jack"; b.dataset.id = id;
    b.style.left = `${(x / W) * 100}%`; b.style.top = `${(y / H) * 100}%`;
    const lab = document.createElement("span"); lab.className = `pc-jack-label is-${side}`; lab.setAttribute("aria-hidden", "true");
    lab.innerHTML = "<b></b><small></small>"; lab.querySelector("b").textContent = name; lab.querySelector("small").textContent = sub;
    lab.style.top = `${(y / H) * 100}%`;
    if (side === "src") lab.style.left = `calc(${(x / W) * 100}% + 24px)`; else lab.style.right = `calc(${((W - x) / W) * 100}% + 24px)`;
    const led = document.createElement("span"); led.className = "pc-led"; led.style.left = `${(x / W) * 100}%`; led.style.top = `${((y - 26) / H) * 100}%`;
    jacksEl.append(b, lab, led);
    jacks[id] = { id, name, side, x, y, el: b, led, cable: null };
  };
  SRC.forEach((d, i) => mkJack(d, i, "src")); DST.forEach((d, i) => mkJack(d, i, "dst"));

  /* ---------- cables ---------- */
  let cables = [], colorI = 0, raf = 0, last = 0, acc = 0, visible = true, alive = true;
  const hand = { x: 0, y: 0 };
  function makeCable(ax, ay, bx, by) {
    const pts = []; for (let i = 0; i < N; i++) { const t = i / (N - 1), x = ax + (bx - ax) * t, y = ay + (by - ay) * t; pts.push({ x, y, px: x, py: y }); }
    const c = { pts, a: null, b: null, len: Math.max(60, Math.hypot(bx - ax, by - ay)), lenT: 0, color: COLORS[colorI++ % COLORS.length], fade: 1, dying: 0, pulse: -1 };
    c.lenT = c.len; cables.push(c); return c;
  }
  const endPos = (c, end) => { const j = c[end]; if (j === "hand") return hand; if (j) return jacks[j]; return null; };
  const otherEnd = (end) => (end === "a" ? "b" : "a");
  function plug(c, end, jid) { const j = jacks[jid]; if (j.cable && j.cable !== c) eject(j.cable, j.cable.a === jid ? "a" : "b"); c[end] = jid; j.cable = c; const o = endPos(c, otherEnd(end)); if (o && o !== hand) c.lenT = Math.max(70, Math.hypot(o.x - j.x, o.y - j.y) * SLACK); }
  function eject(c, end) { const jid = c[end]; if (jid && jid !== "hand") jacks[jid].cable = null; c[end] = null; c.dying = 0.0001; }
  const isLive = (c) => c.a && c.b && c.a !== "hand" && c.b !== "hand";
  const routeOf = (c) => { const s = jacks[c.a].side === "src" ? c.a : c.b; return [s, s === c.a ? c.b : c.a]; };

  function step(dt) {
    const g2 = GRAV * dt * dt;
    for (let k = cables.length - 1; k >= 0; k--) {
      const c = cables[k];
      if (c.dying > 0) { c.dying += dt; if (c.dying > 0.7) c.fade = Math.max(0, c.fade - dt * 3); if (c.fade <= 0) { [c.a, c.b].forEach((j) => { if (j && j !== "hand" && jacks[j].cable === c) jacks[j].cable = null; }); cables.splice(k, 1); continue; } }
      // length: plugged cords ease to their slack length; a cord in hand pays out as needed
      const A = endPos(c, "a"), B = endPos(c, "b");
      if (A && B) { const d = Math.hypot(B.x - A.x, B.y - A.y); if (c.a === "hand" || c.b === "hand") c.lenT = Math.max(c.lenT, d * 1.2, 90); }
      c.len += (c.lenT - c.len) * Math.min(1, dt * 6);
      const rest = c.len / (N - 1), P = c.pts;
      for (let i = 0; i < N; i++) {
        const p = P[i];
        const vx = (p.x - p.px) * DAMP, vy = (p.y - p.py) * DAMP;
        p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + g2;
        if (p.y > H - 10) { p.y = H - 10; p.px = p.x - vx * 0.6; }
      }
      for (let it = 0; it < ITER; it++) {
        if (A) { P[0].x = A.x; P[0].y = A.y; }
        if (B) { P[N - 1].x = B.x; P[N - 1].y = B.y; }
        for (let i = 0; i < N - 1; i++) {
          const p = P[i], q2 = P[i + 1], dx = q2.x - p.x, dy = q2.y - p.y, d = Math.hypot(dx, dy) || 1e-6, diff = (d - rest) / d;
          const pinP = (i === 0 && A), pinQ = (i + 1 === N - 1 && B);
          const wp = pinP ? 0 : pinQ ? 1 : 0.5, wq = pinQ ? 0 : pinP ? 1 : 0.5;
          p.x += dx * diff * wp; p.y += dy * diff * wp; q2.x -= dx * diff * wq; q2.y -= dy * diff * wq;
        }
      }
      if (A) { P[0].x = A.x; P[0].y = A.y; }
      if (B) { P[N - 1].x = B.x; P[N - 1].y = B.y; }
      if (c.pulse >= 0) { c.pulse += dt * 0.9; if (c.pulse > 1.25) c.pulse = c.pulses-- > 1 ? 0 : -1; }
    }
  }

  /* ---------- draw ---------- */
  let S = 1;
  function resize() { const w = bay.clientWidth; if (!w) return; const dpr = Math.min(1.5, window.devicePixelRatio || 1); canvas.width = Math.round(w * dpr); canvas.height = Math.round((w * H / W) * dpr); S = canvas.width / W; draw(); }
  function path(P, ox = 0, oy = 0) {
    g.beginPath(); g.moveTo(P[0].x + ox, P[0].y + oy);
    for (let i = 1; i < N - 1; i++) { const mx = (P[i].x + P[i + 1].x) / 2, my = (P[i].y + P[i + 1].y) / 2; g.quadraticCurveTo(P[i].x + ox, P[i].y + oy, mx + ox, my + oy); }
    g.lineTo(P[N - 1].x + ox, P[N - 1].y + oy);
  }
  function plugAt(p, q2, color, seated) {
    const ang = Math.atan2(p.y - q2.y, p.x - q2.x);
    g.save(); g.translate(p.x, p.y); g.rotate(ang);
    if (!seated) { g.fillStyle = "#cfccc1"; g.fillRect(-2, -2.5, 12, 5); }
    g.fillStyle = "#1b1b18"; g.beginPath(); g.roundRect ? g.roundRect(-22, -7, 22, 14, 4) : g.rect(-22, -7, 22, 14); g.fill();
    g.fillStyle = color; g.fillRect(-20, -5, 5, 10);
    g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(-22, -7, 22, 2.5);
    g.restore();
  }
  function pointAt(P, u) { // by arc length
    let L = 0; const seg = []; for (let i = 0; i < N - 1; i++) { const d = Math.hypot(P[i + 1].x - P[i].x, P[i + 1].y - P[i].y); seg.push(d); L += d; }
    let t = clamp(u, 0, 1) * L; for (let i = 0; i < N - 1; i++) { if (t <= seg[i]) { const f = t / (seg[i] || 1); return { x: P[i].x + (P[i + 1].x - P[i].x) * f, y: P[i].y + (P[i + 1].y - P[i].y) * f }; } t -= seg[i]; }
    return P[N - 1];
  }
  function draw() {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
    g.setTransform(S, 0, 0, S, 0, 0); g.lineCap = "round"; g.lineJoin = "round";
    for (const c of cables) {
      g.globalAlpha = c.fade;
      path(c.pts, 5, 8); g.strokeStyle = "rgba(0,0,0,.32)"; g.lineWidth = 7; g.stroke();
      path(c.pts); g.strokeStyle = "rgba(0,0,0,.55)"; g.lineWidth = 7.5; g.stroke();
      path(c.pts); g.strokeStyle = c.color; g.lineWidth = 5.5; g.stroke();
      path(c.pts, -0.8, -1.4); g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1.2; g.stroke();
      if (c.pulse >= 0 && c.pulse <= 1 && isLive(c)) {
        const [s] = routeOf(c), fromA = s === c.a, pp = pointAt(c.pts, fromA ? c.pulse : 1 - c.pulse);
        const gr = g.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, 16); gr.addColorStop(0, "rgba(240,255,190,.95)"); gr.addColorStop(0.35, "rgba(208,255,65,.55)"); gr.addColorStop(1, "rgba(208,255,65,0)");
        g.fillStyle = gr; g.beginPath(); g.arc(pp.x, pp.y, 16, 0, Math.PI * 2); g.fill();
      }
      plugAt(c.pts[0], c.pts[2], c.color, c.a && c.a !== "hand");
      plugAt(c.pts[N - 1], c.pts[N - 3], c.color, c.b && c.b !== "hand");
      g.globalAlpha = 1;
    }
  }

  /* ---------- state readout ---------- */
  let sayT = 0, shownKey = "";
  const say = (m) => { clearTimeout(sayT); sayT = setTimeout(() => { if (alive) live.textContent = m; }, 200); };
  function sync(emit = true) {
    const routes = cables.filter((c) => isLive(c) && c.dying === 0).map((c) => ({ r: routeOf(c), color: c.color }));
    const key = routes.map((x) => x.r.join(">")).sort().join(",");
    Object.values(jacks).forEach((j) => {
      const c = j.cable && isLive(j.cable) && j.cable.dying === 0 ? j.cable : null;
      j.led.classList.toggle("is-on", !!c);
      const other = c ? jacks[c.a === j.id ? c.b : c.a].name : null;
      j.el.setAttribute("aria-label", `${j.name} ${j.side === "src" ? "output" : "input"}${other ? `, patched to ${other}` : ", empty"}${armed === j.id ? ", selected" : ""}`);
    });
    if (key === shownKey) return; shownKey = key;
    routesEl.textContent = "";
    if (!routes.length) { const li = document.createElement("li"); li.className = "is-empty"; li.textContent = "nothing wired, nothing flows"; routesEl.append(li); }
    routes.forEach(({ r, color }) => {
      const li = document.createElement("li");
      li.innerHTML = `<i aria-hidden="true"></i><span class="pc-from"></span><span class="pc-lead" aria-hidden="true"></span><span class="pc-to"></span>`;
      li.querySelector("i").style.background = color; li.querySelector(".pc-from").textContent = jacks[r[0]].name; li.querySelector(".pc-to").textContent = `→ ${jacks[r[1]].name}`;
      routesEl.append(li);
    });
    metaEl.textContent = `${routes.length} route${routes.length === 1 ? "" : "s"} live`;
    if (emit) host.dispatchEvent(new CustomEvent("patch:change", { detail: { routes: routes.map((x) => x.r) } }));
  }

  /* ---------- loop ---------- */
  const moving = () => cables.some((c) => c.dying > 0 || c.pulse >= 0 || c.a === "hand" || c.b === "hand" || Math.abs(c.lenT - c.len) > 0.3 || c.pts.some((p) => Math.abs(p.x - p.px) > 0.015 || Math.abs(p.y - p.py) > 0.015));
  function settleNow() { for (let k = 0; k < 400; k++) step(STEP); cables.forEach((c) => c.pts.forEach((p) => { p.px = p.x; p.py = p.y; })); draw(); }
  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    acc += dt; let n = 0; while (acc >= STEP && n < 6) { step(STEP); acc -= STEP; n++; } if (n === 6) acc = 0;
    draw(); sync();
    if (moving()) kick(); else last = 0;
  }
  function kick() {
    if (RM) { const hasHand = cables.some((c) => c.a === "hand" || c.b === "hand"); if (!hasHand) { cables.forEach((c) => { if (c.dying > 0) c.fade = 0; c.pulse = -1; }); for (let k = cables.length - 1; k >= 0; k--) if (cables[k].fade <= 0) { const c = cables[k]; [c.a, c.b].forEach((j) => { if (j && j !== "hand" && jacks[j].cable === c) jacks[j].cable = null; }); cables.splice(k, 1); } settleNow(); sync(); return; } }
    if (!raf && visible && !document.hidden && alive) raf = requestAnimationFrame(tick);
  }
  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };

  /* ---------- connect / disconnect ---------- */
  function connect(s, d, announce = true) {
    if (!jacks[s] || !jacks[d] || jacks[s].side === jacks[d].side) return false;
    [s, d].forEach((j) => { if (jacks[j].cable) eject(jacks[j].cable, jacks[j].cable.a === j ? "a" : "b"); });
    const A = jacks[s], B = jacks[d], c = makeCable(A.x, A.y, B.x, B.y);
    plug(c, "a", s); plug(c, "b", d); c.len = Math.hypot(B.x - A.x, B.y - A.y);
    c.pulse = 0; c.pulses = 1;
    if (announce) say(`Patched ${A.name} to ${B.name}.`);
    sync(); kick(); return true;
  }
  function unplug(jid) {
    const c = jacks[jid].cable; if (!c) return;
    const [s, d] = isLive(c) ? routeOf(c) : [c.a, c.b];
    eject(c, c.a === jid ? "a" : "b");
    say(isLive(c) || !s || !d ? "Unplugged." : `Unplugged ${jacks[s].name} from ${jacks[d].name}.`);
    sync(); kick();
  }

  /* ---------- pointer ---------- */
  let drag = null, armed = null, target = null;
  const toL = (e) => { const r = bay.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  const findTarget = (p, side) => { let best = null, bd = 44; Object.values(jacks).forEach((j) => { if (j.side === side) return; const d = Math.hypot(j.x - p.x, j.y - p.y); if (d < bd) { bd = d; best = j.id; } }); return best; };
  Object.values(jacks).forEach((j) => {
    on(j.el, "pointerdown", (e) => {
      if (e.button > 0 || drag) return;
      e.preventDefault(); j.el.setPointerCapture(e.pointerId);
      const p = toL(e); hand.x = p.x; hand.y = p.y;
      let c = j.cable, end;
      if (c) { end = c.a === j.id ? "a" : "b"; j.cable = null; c[end] = "hand"; c.dying = 0; }
      else { c = makeCable(j.x, j.y, p.x, p.y); c.a = j.id; j.cable = c; end = "b"; c.b = "hand"; }
      const fixed = c[otherEnd(end)];
      drag = { c, end, pid: e.pointerId, from: j.id, side: fixed && fixed !== "hand" ? jacks[fixed].side : j.side, moved: false, x0: p.x, y0: p.y };
      if (RM) { /* stays responsive: we still simulate while held */ }
      if (!raf && visible) raf = requestAnimationFrame(tick);
    });
    on(j.el, "pointermove", (e) => {
      if (!drag || e.pointerId !== drag.pid) return;
      const p = toL(e); hand.x = clamp(p.x, 6, W - 6); hand.y = clamp(p.y, 6, H - 6);
      if (Math.hypot(p.x - drag.x0, p.y - drag.y0) > 6) drag.moved = true;
      const t = findTarget(hand, drag.side);
      if (t !== target) { if (target) jacks[target].el.classList.remove("is-target"); target = t; if (t) jacks[t].el.classList.add("is-target"); }
      if (!raf && visible) raf = requestAnimationFrame(tick);
    });
    const up = (e) => {
      if (!drag || e.pointerId !== drag.pid) return;
      const { c, end, moved, from } = drag; drag = null;
      if (target) jacks[target].el.classList.remove("is-target");
      const fixed = c[otherEnd(end)];
      if (!moved) {
        // a tap: put the cord back where it was (or drop the stub) and treat it as keyboard-style select
        if (fixed && fixed !== "hand" && fixed !== from) { plug(c, end, from); } else { c[end] = null; c.dying = 0.0001; jacks[from].cable = null; }
        target = null; tapSelect(from); sync(); kick(); return;
      }
      if (target && fixed && fixed !== "hand" && target !== fixed) {
        plug(c, end, target); c.pulse = 0; c.pulses = 1;
        const [s, d] = routeOf(c); say(`Patched ${jacks[s].name} to ${jacks[d].name}.`);
      } else {
        c[end] = null; c.dying = 0.0001;
        if (fixed && fixed !== "hand") say(`Unplugged ${jacks[fixed].name}.`);
      }
      target = null; sync(); kick();
    };
    on(j.el, "pointerup", up); on(j.el, "pointercancel", up);
    on(j.el, "keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tapSelect(j.id); }
      else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); unplug(j.id); }
      else if (e.key === "Escape") { setArmed(null); }
    });
  });
  function setArmed(id) { if (armed) jacks[armed].el.classList.remove("is-armed"); armed = id; if (id) jacks[id].el.classList.add("is-armed"); sync(false); }
  function tapSelect(id) {
    if (!armed) { setArmed(id); say(`${jacks[id].name} selected. Choose a ${jacks[id].side === "src" ? "destination" : "source"}.`); return; }
    if (armed === id) { setArmed(null); say("Selection cleared."); return; }
    if (jacks[armed].side === jacks[id].side) { setArmed(id); say(`${jacks[id].name} selected.`); return; }
    const s = jacks[armed].side === "src" ? armed : id, d = s === armed ? id : armed;
    setArmed(null); connect(s, d);
  }
  on(testBtn, "click", () => {
    const liveC = cables.filter((c) => isLive(c) && c.dying === 0);
    if (!liveC.length) { say("Nothing is wired yet."); return; }
    liveC.forEach((c, i) => { c.pulse = -0.25 * i; c.pulses = 2; });
    if (RM) { Object.values(jacks).forEach((j) => j.led.classList.toggle("is-on", !!j.cable)); }
    say(`Sent a test event down ${liveC.length} route${liveC.length === 1 ? "" : "s"}. All delivered.`);
    if (!RM && !raf && visible) raf = requestAnimationFrame(tick);
  });
  on(clearBtn, "click", () => { cables.forEach((c) => { if (c.dying === 0) { if (c.a && c.a !== "hand") jacks[c.a].cable = null; if (c.b && c.b !== "hand") jacks[c.b].cable = null; c.b = null; c.dying = 0.0001; } }); say("Unplugged everything."); sync(); kick(); });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(resize); ro.observe(bay);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(host);
  const onVis = () => { if (document.hidden) stop(); else kick(); };
  document.addEventListener("visibilitychange", onVis);
  (host.dataset.routes || "").split(",").map((x) => x.split(":")).forEach(([s, d]) => { if (s && d) connect(s.trim(), d.trim(), false); });
  cables.forEach((c) => { c.pulse = -1; });
  resize(); sync(false); kick();

  host.__patch = { connect, unplug, get routes() { return cables.filter((c) => isLive(c) && c.dying === 0).map(routeOf); } };
  return () => {
    alive = false; stop(); clearTimeout(sayT); ro.disconnect(); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    offs.forEach((u) => u()); jacksEl.textContent = ""; routesEl.textContent = ""; cables = []; delete host.__patch;
  };
}
