import { clamp, reduced } from "../../js/core.js";

// Hanging Mobile Nav — a tree of rods. A rod is a rigid body pivoted above its centre of mass: its angle chases
// θ* = atan((wR·aR − wL·aL) / (W·H)) through a damped spring, where w are the subtree weights (selected leaves weigh
// 2.6) and a the arm lengths set from the *base* weights so the mobile hangs level at rest. Pendants hang on strings
// and lag the rod's swing as a second small pendulum.

const ROOMS = [
  { id: "studio", label: "Studio", blurb: "Where the work gets made, mostly in the afternoon, mostly with the door open." },
  { id: "work", label: "Work", blurb: "Eleven projects, three of which were actually finished on time." },
  { id: "notes", label: "Notes", blurb: "Half-thoughts, kept the way they came: slightly crooked." },
  { id: "shop", label: "Shop", blurb: "Small prints and zines. Ships in a day, arrives in a week." },
  { id: "hello", label: "Hello", blurb: "Write to us. A person answers, and she is a little slow but kind." },
];
// tree: leaf = index, rod = [left, right, length]
const TREE = [[[0, 1, 150], [2, [3, 4, 110], 220], 300]];
const K = 26, C = 3.2, H = 120, SEL_W = 2.6;

export default function mount(root) {
  const host = root.querySelector(".ma-hanging-mobile");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-hm-stage]"), svg = q("[data-hm-svg]"), leavesEl = q("[data-hm-leaves]");
  const eyebrow = q("[data-hm-eyebrow]"), title = q("[data-hm-title]"), blurb = q("[data-hm-blurb]"), readout = q("[data-hm-readout]"), live = q("[data-hm-live]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const NS = "http://www.w3.org/2000/svg";

  let sel = 0, raf = 0, last = 0, visible = true, lastPx = null, awake = 0;
  const weight = new Array(ROOMS.length).fill(1);
  const wt = new Array(ROOMS.length).fill(1);          // smoothed weights so re-weighing eases in

  // build nodes
  const rods = [], leaves = [];
  const build = (n, depth) => {
    if (typeof n === "number") { const l = { i: n, x: 0, y: 0, phi: 0, vphi: 0, el: null, w: 1 }; leaves.push(l); return l; }
    const [a, b, len] = n;
    const r = { a: build(a, depth + 1), b: build(b, depth + 1), len, th: 0, om: 0, cx: 0, cy: 0, depth, drop: 56 + 4 };
    r.wa0 = baseW(r.a); r.wb0 = baseW(r.b);
    r.aL = len * r.wb0 / (r.wa0 + r.wb0); r.aR = len * r.wa0 / (r.wa0 + r.wb0);   // pivot nearer the heavy side
    r.line = document.createElementNS(NS, "line"); r.line.setAttribute("class", "hm-rod");
    r.pin = document.createElementNS(NS, "circle"); r.pin.setAttribute("r", "3.2"); r.pin.setAttribute("class", "hm-pin");
    rods.push(r); return r;
  };
  function baseW(n) { return n.i !== undefined ? 1 : baseW(n.a) + baseW(n.b); }
  function curW(n) { return n.i !== undefined ? wt[n.i] : curW(n.a) + curW(n.b); }
  const root0 = build(TREE[0], 0);

    const wipe = () => { svg.textContent = ""; };
  wipe();
  const hang = document.createElementNS(NS, "line"); hang.setAttribute("class", "hm-string"); svg.appendChild(hang);
  rods.forEach((r) => { r.sa = document.createElementNS(NS, "line"); r.sb = document.createElementNS(NS, "line"); r.sa.setAttribute("class", "hm-string"); r.sb.setAttribute("class", "hm-string"); svg.append(r.sa, r.sb, r.line, r.pin); });
  leaves.forEach((l) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "hm-leaf"; b.setAttribute("aria-label", ROOMS[l.i].label); b.innerHTML = `<span class="hm-i">${ROOMS[l.i].label[0]}</span><span class="hm-rest">${ROOMS[l.i].label.slice(1)}</span>`; b.dataset.i = String(l.i);
    b.addEventListener("click", () => select(l.i)); l.el = b; l.clk = () => select(l.i);
  });
  // DOM (reading) order = room order
  [...leaves].sort((a, b) => a.i - b.i).forEach((l) => leavesEl.appendChild(l.el));
  leaves.forEach((l) => offs.push(() => l.el.removeEventListener("click", l.clk)));

  const layout = () => {
    const place = (n, px, py, str) => {   // hang n from point (px,py)
      if (n.i !== undefined) { n.x = px; n.y = py + str; return; }
      const cx = px, cy = py + str;          // the rod's pivot hangs a string-length below its hook
      n.cx = cx; n.cy = cy;
      const c = Math.cos(n.th), s = Math.sin(n.th);
      const ax = cx - n.aL * c, ay = cy - n.aL * s, bx = cx + n.aR * c, by = cy + n.aR * s;
      n.ax = ax; n.ay = ay; n.bx = bx; n.by = by;
      place(n.a, ax, ay, n.a.i !== undefined ? 80 : 50);
      place(n.b, bx, by, n.b.i !== undefined ? 80 : 50);
    };
    place(root0, 300, 30, 0);
  };

  const physics = (dt) => {
    let energy = 0;
    wt.forEach((w, i) => { wt[i] += (weight[i] - w) * (1 - Math.exp(-dt * 6)); });
    rods.forEach((r) => {
      const wa = curW(r.a), wb = curW(r.b), W = wa + wb;
      const tgt = Math.atan2(wb * r.aR - wa * r.aL, W * H * (r.depth === 0 ? 2.4 : 1));
      const acc = -K * (r.th - tgt) - C * r.om;
      r.om += acc * dt; r.th += r.om * dt;
      r.th = clamp(r.th, -0.9, 0.9);
      energy += Math.abs(r.om) + Math.abs(r.th - tgt);
    });
    leaves.forEach((l) => {
      const prev = l.px === undefined ? l.x : l.px; const vx = (l.x - prev) / Math.max(dt, 1e-3); l.px = l.x;
      const acc = -(30) * l.phi - 2.2 * l.vphi - vx * 0.012;
      l.vphi += acc * dt; l.phi += l.vphi * dt; l.phi = clamp(l.phi, -0.7, 0.7);
      energy += Math.abs(l.vphi) + Math.abs(l.phi) * 0.5;
    });
    return energy;
  };

  const scale = () => stage.getBoundingClientRect().width / 600;
  const draw = () => {
    layout();
    const k = scale();
    hang.setAttribute("x1", 300); hang.setAttribute("y1", 0); hang.setAttribute("x2", 300); hang.setAttribute("y2", 30);
    rods.forEach((r) => {
      r.line.setAttribute("x1", r.ax); r.line.setAttribute("y1", r.ay); r.line.setAttribute("x2", r.bx); r.line.setAttribute("y2", r.by);
      r.pin.setAttribute("cx", r.cx); r.pin.setAttribute("cy", r.cy);
      [["sa", "a", "ax", "ay"], ["sb", "b", "bx", "by"]].forEach(([sk, ck, X, Y]) => { const c = r[ck]; r[sk].setAttribute("x1", r[X]); r[sk].setAttribute("y1", r[Y]); r[sk].setAttribute("x2", c.i !== undefined ? c.x : c.cx); r[sk].setAttribute("y2", c.i !== undefined ? c.y : c.cy); });
    });
    leaves.forEach((l) => { l.el.style.transform = `translate(${(l.x * k).toFixed(1)}px, ${(l.y * k).toFixed(1)}px) translate(-50%, 0) rotate(${l.phi.toFixed(3)}rad)`; });
  };

  const say = () => {
    const r = ROOMS[sel];
    eyebrow.textContent = `Room ${sel + 1}`; title.textContent = r.label; blurb.textContent = r.blurb; readout.textContent = `room ${sel + 1} / ${ROOMS.length}`;
    leaves.forEach((l) => { if (l.i === sel) l.el.setAttribute("aria-current", "true"); else l.el.removeAttribute("aria-current"); });
    live.textContent = `${r.label}. ${r.blurb}`;
  };
  function select(i, focus) {
    if (i === sel) { kick(); return; }
    sel = i; weight.fill(1); weight[i] = SEL_W; say();
    host.classList.remove("is-swap"); void host.offsetWidth; host.classList.add("is-swap");
    if (RM) { snap(); } else { awake = 1.6; kick(); }
  }
  const snap = () => { wt.forEach((_, i) => (wt[i] = weight[i])); rods.forEach((r) => { const wa = curW(r.a), wb = curW(r.b); r.th = Math.atan2(wb * r.aR - wa * r.aL, (wa + wb) * H * (r.depth === 0 ? 2.4 : 1)); r.om = 0; }); leaves.forEach((l) => (l.phi = l.vphi = 0)); draw(); };

  const tick = (now) => {
    raf = 0;
    if (!visible) return;
    const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now;
    const e = physics(dt); draw();
    awake = Math.max(0, awake - dt);
    if (e > 0.01 || awake > 0) raf = requestAnimationFrame(tick);
  };
  function kick() { if (!raf && visible && !RM) { last = 0; raf = requestAnimationFrame(tick); } }

  // pointer sweep: moving across a rod or pendant gives it angular momentum
  on(stage, "pointermove", (e) => {
    if (RM) return;
    const rect = stage.getBoundingClientRect(), k = rect.width / 600;
    const px = (e.clientX - rect.left) / k, py = (e.clientY - rect.top) / k;
    if (lastPx) {
      const vx = px - lastPx.x, vy = py - lastPx.y;
      rods.forEach((r) => { const d = Math.hypot(px - r.cx, py - r.cy); if (d < 120) r.om += clamp(vx * 0.02, -0.3, 0.3) * (1 - d / 120) * (py < r.cy ? 1 : -1) * 1.2; });
      leaves.forEach((l) => { const d = Math.hypot(px - l.x, py - (l.y + 14)); if (d < 60) l.vphi += clamp(vx * 0.03, -0.4, 0.4) * (1 - d / 60); });
      void vy;
    }
    lastPx = { x: px, y: py }; kick();
  });
  on(stage, "pointerleave", () => { lastPx = null; });
  on(leavesEl, "keydown", (e) => {
    const bs = [...leavesEl.querySelectorAll("button")], i = bs.indexOf(document.activeElement);
    if (i < 0) return;
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d !== undefined) { e.preventDefault(); const n = bs[(i + d + bs.length) % bs.length]; n.focus(); leaves.find((l) => l.el === n).vphi += d * 0.25; kick(); }
  });
  // hovering/focus: a light touch of extra weight to feel the rod lean toward it
  leaves.forEach((l) => {
    const lean = () => { if (RM) return; weight[l.i] = l.i === sel ? SEL_W : 1.35; kick(); };
    const rest = () => { weight[l.i] = l.i === sel ? SEL_W : 1; kick(); };
    on(l.el, "pointerenter", lean); on(l.el, "pointerleave", rest); on(l.el, "focus", lean); on(l.el, "blur", rest);
  });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  const ro = new ResizeObserver(() => draw()); ro.observe(stage);

  weight[0] = SEL_W; say(); live.textContent = "";
  for (let i = 0; i < 90; i++) physics(1 / 60);
  draw();
  // a gentle opening swing so it reads as hanging
  if (!RM) { rods.forEach((r, i) => (r.om += 0.5 * (i % 2 ? -1 : 1))); kick(); }
  return () => { offs.forEach((f) => f()); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); raf = 0; };
}
