import { clamp, reduced } from "../../js/core.js";

// Pebble Balance To-do — a cairn of Housner rocking blocks.
// Each contact i (between stone i−1, or the ledge, and stone i) treats everything above it as one rigid body that can
// pivot on either edge of its seat (half-width a). Its static lean L (COM of the sub-stack above, minus the seat centre)
// and COM height h give the two critical angles α± = atan((a ∓ L) / h). Housner's equation θ'' = −p²·sin(α±·sgnθ − θ),
// p² = 3g / 4R, makes it rock: restoring while |θ| < α, accelerating over once past it; each time it re-seats (θ crosses 0)
// angular velocity is multiplied by r = 1 − 1.5·sin²α. If L > a the stack has no seat left on that side and starts to
// tip by itself. A contact that overturns sheds the top stone into "Later". Done stones get a flatter seat (larger a)
// and slide to centre, so finishing tasks literally widens every α above them.

const TASKS = [
  { t: "reply to Hafeez", done: true }, { t: "ship 2.0 notes", done: true }, { t: "fix mobile nav", done: false },
  { t: "invoice March", done: false }, { t: "call the printer", done: false },
];
const G = 2600;
const SHAPES = ["47% 53% 44% 56% / 62% 58% 42% 38%", "55% 45% 52% 48% / 58% 64% 36% 42%", "50% 50% 46% 54% / 66% 56% 44% 34%", "44% 56% 50% 50% / 60% 62% 38% 40%"];
let UID = 0;

export default function mount(root) {
  const host = root.querySelector(".ma-pebble-balance");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-pb-stage]"), list = q("[data-pb-stones]"), form = q("[data-pb-form]"), input = q("[data-pb-input]"), label = q("[data-pb-label]");
  const clearBtn = q("[data-pb-clear]"), laterEl = q("[data-pb-later]"), laterN = q("[data-pb-later-n]"), laterEmpty = q("[data-pb-later-empty]");
  const readout = q("[data-pb-readout]"), stateEl = q("[data-pb-state]"), dot = q("[data-pb-dot]"), countEl = q("[data-pb-count]"), live = q("[data-pb-live]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const uid = `pb-${++UID}`; input.id = `${uid}-in`; label.setAttribute("for", input.id);

  let W = 0, H = 0, S = 1, ledgeY = 0, raf = 0, last = 0, visible = true, dead = false, lastState = "";
  const stones = [];   // bottom → top
  const falling = [];
  let later = [];

  // ---------- stones ----------
  const make = (t, done, dropFrom) => {
    const li = document.createElement("li");
    const b = document.createElement("button"); b.type = "button"; b.className = "pb-stone";
    const sp = document.createElement("span"); sp.textContent = t; b.appendChild(sp);
    b.style.borderRadius = SHAPES[(Math.random() * SHAPES.length) | 0];
    li.appendChild(b);
    const s = { t, done, li, el: b, w0: 0, w: 0, h: 0, off: 0, offT: 0, bias: (Math.random() < 0.5 ? -1 : 1) * (0.08 + Math.random() * 0.08), th: 0, om: 0, y: dropFrom || 0, vy: 0 };
    s.click = () => toggle(s); b.addEventListener("click", s.click);
    measure(s); s.off = s.offT;
    return s;
  };
  const measure = (s) => {
    s.w0 = clamp(s.t.length * 7.4 + 48, 112, 220);
    s.w = s.w0 * Math.max(S, 0.9) + (s.done ? 14 : 0); s.h = (s.done ? 36 : 42) * S;
    s.offT = s.done ? 0 : s.bias * s.w;
    s.el.style.width = `${s.w.toFixed(1)}px`; s.el.style.height = `${s.h.toFixed(1)}px`;
    s.el.setAttribute("aria-pressed", String(s.done));
    s.el.setAttribute("aria-label", `${s.t}${s.done ? ", done" : ""}`);
  };
  const seat = (s) => s.w * (s.done ? 0.3 : 0.09);
  const order = () => { [...stones].reverse().forEach((s) => list.appendChild(s.li)); }; // DOM: top first

  // ---------- statics: leans and critical angles ----------
  const statics = () => {
    const n = stones.length, res = [];
    // centre x (relative) and bottom y (height above ledge) of each stone with all θ = 0
    const cx = [], by = []; let x = 0, y = 0;
    for (let i = 0; i < n; i++) { const s = stones[i]; x += s.off; cx.push(x); by.push(y); y += s.h; }
    for (let i = 0; i < n; i++) {
      let M = 0, mx = 0, my = 0;
      for (let j = i; j < n; j++) { const m = stones[j].w * stones[j].h; M += m; mx += m * cx[j]; my += m * (by[j] + stones[j].h / 2 - by[i]); }
      const L = mx / M - cx[i], h = Math.max(8, my / M);
      const a = i === 0 ? seat(stones[0]) : Math.min(seat(stones[i]), stones[i - 1].w * (stones[i - 1].done ? 0.34 : 0.16));
      const ap = Math.atan2(a - L, h), am = Math.atan2(a + L, h), R = Math.hypot(a, h);
      res.push({ ap, am, p2: (3 * G) / (4 * R), a, L, h });
    }
    return res;
  };
  let ST = [], clockS = 0, calmUntil = 0;

  // ---------- dynamics ----------
  const shed = (side) => {
    const s = stones.pop(); if (!s) return;
    const m = s.mat;
    s.el.classList.add("is-falling");
    falling.push({ s, x: m ? m.e : W / 2, y: m ? m.f : ledgeY, a: m ? Math.atan2(m.b, m.a) : 0, vx: side * (140 + Math.random() * 80), vy: -60, va: side * (2 + Math.random() * 2), t: 0 });
    live.textContent = `Too much on the stack — “${s.t}” slid off to Later.`;
    ST = statics();
  };
  const step = (dt) => {
    let moving = false; clockS += dt;
    // stones sliding into place + dropping
    for (let i = 0; i < stones.length; i++) {
      const s = stones[i];
      const d = s.offT - s.off; if (Math.abs(d) > 0.05) { s.off += d * (1 - Math.exp(-dt * 7)); moving = true; ST = statics(); } else s.off = s.offT;
      if (s.y < 0 || s.vy) {
        s.vy += G * dt; s.y += s.vy * dt; moving = true;
        if (s.y >= 0) { s.y = 0; const v = s.vy; s.vy = v > 160 ? -v * 0.22 : 0;
          const kick = clamp(v / 9000, 0, 0.12); for (let k = 0; k <= i; k++) stones[k].om += (Math.random() < 0.5 ? -1 : 1) * kick * (0.5 + 0.5 * (k / (i + 1))); }
      }
    }
    // rocking
    for (let i = 0; i < stones.length; i++) {
      const s = stones[i], c = ST[i]; if (!c) continue;
      // a near-critical contact never quite rests: ambient tremor (footsteps, wind) keeps it teetering
      const mn = Math.min(c.ap, c.am);
      if (mn < 0.09 && clockS > calmUntil) { s.om += (Math.random() - 0.5) * dt * 9 + (c.ap < c.am ? 1 : -1) * dt * 0.6; moving = true; }
      if (s.th === 0 && s.om === 0) { if (c.ap < 0) s.om = 0.02; else if (c.am < 0) s.om = -0.02; else continue; }
      const sg = s.th > 0 || (s.th === 0 && s.om > 0) ? 1 : -1, al = sg > 0 ? c.ap : c.am;
      const acc = -c.p2 * Math.sin(al * sg - s.th);
      const prev = s.th;
      s.om += acc * dt; s.om *= Math.exp(-dt * 0.35); s.th += s.om * dt;
      if (prev !== 0 && Math.sign(prev) !== Math.sign(s.th)) { // impact: re-seat on the other edge
        const r = clamp(1 - 1.5 * Math.sin(Math.abs(al)) ** 2, 0.25, 0.92); s.om *= r; s.th = 0;
        if (Math.abs(s.om) < 0.05 && c.ap > 0 && c.am > 0) s.om = 0;
      }
      if ((s.th > c.ap + 0.12 || s.th < -c.am - 0.12) && clockS > calmUntil) {
        shed(s.th > 0 ? 1 : -1);
        // losing the top stone takes the energy with it: everything re-seats with a thunk
        stones.forEach((o) => { o.th *= 0.25; o.om = -o.th * 2; }); calmUntil = clockS + 1.4; return true; }
      if (s.th > c.ap + 0.12) s.th = c.ap + 0.12; else if (s.th < -c.am - 0.12) s.th = -c.am - 0.12;
      if (s.th !== 0 || s.om !== 0) moving = true;
    }
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i]; f.t += dt; f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.va * dt; moving = true;
      if (f.y > H + 80 || f.t > 1.6) { falling.splice(i, 1); toLater(f.s); }
    }
    return moving;
  };

  // ---------- layout ----------
  const mul = (A, B) => ({ a: A.a * B.a + A.c * B.b, b: A.b * B.a + A.d * B.b, c: A.a * B.c + A.c * B.d, d: A.b * B.c + A.d * B.d, e: A.a * B.e + A.c * B.f + A.e, f: A.b * B.e + A.d * B.f + A.f });
  const T = (x, y) => ({ a: 1, b: 0, c: 0, d: 1, e: x, f: y });
  const Rm = (t) => ({ a: Math.cos(t), b: Math.sin(t), c: -Math.sin(t), d: Math.cos(t), e: 0, f: 0 });
  const draw = () => {
    let M = T(W / 2, ledgeY), prevH = 0;
    for (let i = 0; i < stones.length; i++) {
      const s = stones[i], c = ST[i];
      M = mul(M, T(s.off, -prevH + s.y));
      if (s.th && c) { const px = s.th > 0 ? c.a : -c.a; M = mul(mul(mul(M, T(px, 0)), Rm(s.th)), T(-px, 0)); }
      s.mat = M;
      s.el.style.transform = `matrix(${M.a.toFixed(4)},${M.b.toFixed(4)},${M.c.toFixed(4)},${M.d.toFixed(4)},${M.e.toFixed(2)},${M.f.toFixed(2)}) translate(-50%,-100%)`;
      prevH = s.h;
    }
    for (const f of falling) f.s.el.style.transform = `translate(${f.x.toFixed(1)}px,${f.y.toFixed(1)}px) rotate(${f.a.toFixed(3)}rad) translate(-50%,-100%)`;
  };

  const status = () => {
    let m = 1;
    ST.forEach((c) => { m = Math.min(m, Math.min(c.ap, c.am) / 0.4); });
    const rocking = stones.some((s) => Math.abs(s.th) > 0.01);
    const st = m < 0.12 || (rocking && m < 0.3) ? "teetering" : m < 0.45 || rocking ? "wobbly" : "steady";
    stateEl.textContent = st; dot.className = "pb-dot" + (st === "teetering" ? " is-teeter" : st === "wobbly" ? " is-wobbly" : "");
    readout.textContent = stones.length ? `margin ${Math.max(0, Math.round(m * 100))}%` : "margin —";
    const done = stones.filter((s) => s.done).length;
    countEl.textContent = `${stones.length} stone${stones.length === 1 ? "" : "s"} · ${done} done`;
    if (st !== lastState && lastState && st === "teetering") live.textContent = "The cairn is teetering. Finish something or it will shed a stone.";
    lastState = st;
  };

  const tick = (now) => {
    raf = 0;
    if (!visible || dead) return;
    const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now;
    let mv = false; const sub = 3; for (let k = 0; k < sub; k++) mv = step(dt / sub) || mv;
    draw(); status();
    if (mv) raf = requestAnimationFrame(tick);
  };
  function kick() { if (!raf && visible && !RM && !dead && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } }

  // reduced motion: resolve statics instantly (shed until every contact has a seat)
  const settleNow = () => {
    stones.forEach((s) => { s.off = s.offT; s.th = 0; s.om = 0; s.y = 0; s.vy = 0; });
    ST = statics();
    while (ST.some((c) => c.ap < 0.03 || c.am < 0.03) && stones.length > 1) { const s = stones.pop(); live.textContent = `Too much on the stack — “${s.t}” moved to Later.`; toLater(s); ST = statics(); }
    draw(); status();
  };

  // ---------- actions ----------
  function toggle(s) {
    s.done = !s.done; measure(s); ST = statics();
    live.textContent = s.done ? `Done: ${s.t}. It settles.` : `Reopened: ${s.t}.`;
    if (RM) settleNow(); else { const i = stones.indexOf(s); for (let k = 0; k <= i; k++) stones[k].om += (Math.random() - 0.5) * 0.04; kick(); }
  }
  const add = (t, fromLater) => {
    const s = make(t, false, -(H * 0.55)); stones.push(s); order(); ST = statics();
    live.textContent = `Stacked: ${t}.`;
    if (RM) settleNow(); else { draw(); kick(); }
    void fromLater;
  };
  function toLater(s) {
    s.el.removeEventListener("click", s.click); s.li.remove();
    later.push(s.t); renderLater(); ST = statics(); status();
  }
  const renderLater = () => {
    laterEl.textContent = "";
    later.forEach((t, i) => {
      const li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.className = "pb-chip"; b.textContent = t; b.setAttribute("aria-label", `${t}: put it back on the stack`);
      b.addEventListener("click", () => { later.splice(i, 1); renderLater(); add(t, true); }, { once: true });
      li.appendChild(b); laterEl.appendChild(li);
    });
    laterN.textContent = String(later.length); laterEmpty.hidden = later.length > 0;
  };
  const clearDone = () => {
    const keep = stones.filter((s) => !s.done), gone = stones.filter((s) => s.done);
    if (!gone.length) { live.textContent = "Nothing done yet to clear."; return; }
    // stones above a removed one fall by the removed heights
    let drop = 0; const nst = [];
    stones.forEach((s) => { if (s.done) { drop += s.h; } else { if (drop && !RM) { s.y = -drop; } drop = 0; nst.push(s); } });
    gone.forEach((s) => { s.el.removeEventListener("click", s.click); s.li.remove(); });
    stones.length = 0; stones.push(...keep); ST = statics(); order();
    live.textContent = `Cleared ${gone.length} done stone${gone.length > 1 ? "s" : ""}.`;
    if (RM) settleNow(); else { draw(); kick(); }
  };

  on(form, "submit", (e) => { e.preventDefault(); const t = input.value.trim(); if (!t) { input.focus(); return; } input.value = ""; add(t); });
  on(clearBtn, "click", clearDone);
  on(stage, "click", (e) => {
    if (e.target.closest(".pb-stone") || RM) return;
    const r = stage.getBoundingClientRect(), side = e.clientX - r.left < W / 2 ? 1 : -1;
    stones.forEach((s, i) => { s.om += side * (0.18 + 0.05 * i) * (0.7 + Math.random() * 0.3); });
    live.textContent = "Knocked the rock."; kick();
  });
  on(list, "keydown", (e) => {
    const bs = [...list.querySelectorAll(".pb-stone:not(.is-falling)")], i = bs.indexOf(document.activeElement); if (i < 0) return;
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d === undefined) return; e.preventDefault(); bs[clamp(i + d, 0, bs.length - 1)].focus();
  });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(); });
  const resize = () => {
    const r = stage.getBoundingClientRect(); if (r.width < 2) return;
    W = r.width; H = r.height; S = clamp(W / 440, 0.74, 1); ledgeY = H - 44;
    stones.forEach(measure); stones.forEach((s) => (s.off = s.offT)); ST = statics(); draw(); status(); kick();
  };
  let roT = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(roT); roT = requestAnimationFrame(resize); });
  ro.observe(stage);

  const r0 = stage.getBoundingClientRect(); W = r0.width; H = r0.height; S = clamp(W / 440, 0.74, 1); ledgeY = H - 44;
  TASKS.forEach((d, i) => { const s = make(d.t, d.done, 0); s.bias = [0.05, -0.04, 0.07, -0.06, 0.05][i % 5]; measure(s); s.off = s.offT; stones.push(s); });
  order(); ST = statics(); renderLater();
  if (RM) settleNow(); else { draw(); status(); stones.forEach((s, i) => (s.om = (i % 2 ? 1 : -1) * 0.015 * i)); kick(); }

  return () => {
    dead = true; offs.forEach((f) => f()); stones.forEach((s) => s.el.removeEventListener("click", s.click)); falling.forEach((f) => f.s.el.removeEventListener("click", f.s.click));
    io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(roT); raf = 0;
  };
}
