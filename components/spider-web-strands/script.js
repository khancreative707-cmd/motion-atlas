import { clamp, reduced } from "../../js/core.js";

// Spider-web Notifications — an orb web as a notification tray.
// Web: a pre-tensioned verlet spring network. Nodes sit where radial spokes cross the capture rings; spokes and anchor
// lines rest at 90% of their spun length and the stickier capture rings at 95%, so the whole web is taut and a
// displacement travels outward along the threads as a real transverse wave (position-based constraints, 2 substeps,
// 8 relaxation passes, light air damping). Spider: rides the moving web along graph edges, choosing the shortest path by
// Dijkstra over the strands; it accelerates, brakes into the target (v ≤ √(2·a·s)), wraps or cuts, then walks home.

const SPOKES = 13, RINGS = 7, MAX = 5;
const POOL = [
  { who: "Ada", what: "merged #482 into main" }, { who: "Noor", what: "commented on Moodboard 03" }, { who: "Billing", what: "invoice 0117 was paid" },
  { who: "Sami", what: "invited you to Atlas Review" }, { who: "Deploy", what: "production went green" }, { who: "Hafeez", what: "replied: “tuesday works”" },
  { who: "Lena", what: "shared 4 photos from the shoot" }, { who: "Calendar", what: "standup moved to 10:30" },
];

export default function mount(root) {
  const host = root.querySelector(".ma-spider-web-strands");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const web = q("[data-sw-web]"), cv = q("[data-sw-canvas]"), list = q("[data-sw-list]"), empty = q("[data-sw-empty]"), pingBtn = q("[data-sw-ping]");
  const readout = q("[data-sw-readout]"), unreadEl = q("[data-sw-unread]"), live = q("[data-sw-live]");
  const ctx = cv.getContext("2d");
  if (!ctx) return () => {};
  const RM = reduced();
  const offs = [], timers = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 0, H = 0, dpr = 1, k = 1, raf = 0, last = 0, visible = true, dead = false, fg = "#f2f1ea";
  let nodes = [], edges = [], adj = [], dew = [];
  let grab = null, brush = null, hi = -1, poolI = 0, uid = 0, clock = 0;
  const items = [];      // {id, who, what, node, state: 'fly'|'parcel', li, t}
  const falling = [];    // cut parcels
  const sp = { node: 0, path: null, i: 0, s: 0, v: 0, x: 0, y: 0, ang: -Math.PI / 2, gait: 0, mode: "idle", wait: 0, task: null };
  const queue = [];

  // ---------- web ----------
  const nid = (s, r) => 1 + s * RINGS + r;
  const build = () => {
    const cx = W / 2, cy = H * 0.48, R = Math.min(W, H) * 0.43;
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    nodes = [{ x: cx, y: cy, px: cx, py: cy, fixed: false }];
    const ang = []; for (let s = 0; s < SPOKES; s++) ang.push(s / SPOKES * Math.PI * 2 - Math.PI / 2 + (rnd() - 0.5) * 0.16);
    for (let s = 0; s < SPOKES; s++) for (let r = 0; r < RINGS; r++) {
      const rr = R * (0.14 + 0.86 * Math.pow(r / (RINGS - 1), 1.08)) * (1 + (rnd() - 0.5) * 0.06);
      const x = cx + Math.cos(ang[s]) * rr, y = cy + Math.sin(ang[s]) * rr; nodes.push({ x, y, px: x, py: y, fixed: false });
    }
    const anchor0 = nodes.length;
    for (let s = 0; s < SPOKES; s++) { // anchor where the spoke's ray meets the frame
      const dx = Math.cos(ang[s]), dy = Math.sin(ang[s]), m = 2;
      const t = Math.min(dx > 0 ? (W - m - cx) / dx : dx < 0 ? (m - cx) / dx : 1e9, dy > 0 ? (H - m - cy) / dy : dy < 0 ? (m - cy) / dy : 1e9);
      nodes.push({ x: cx + dx * t, y: cy + dy * t, px: cx + dx * t, py: cy + dy * t, fixed: true });
    }
    edges = [];
    const E = (a, b, f, type) => { const d = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y); edges.push({ a, b, rest: d * f, len: d, type }); };
    for (let s = 0; s < SPOKES; s++) {
      E(0, nid(s, 0), 0.9, 0);
      for (let r = 0; r < RINGS - 1; r++) E(nid(s, r), nid(s, r + 1), 0.9, 0);
      E(nid(s, RINGS - 1), anchor0 + s, 0.9, 2);
      for (let r = 0; r < RINGS; r++) E(nid(s, r), nid((s + 1) % SPOKES, r), 0.95, 1);
    }
    adj = nodes.map(() => []); edges.forEach((e, i) => { adj[e.a].push(i); adj[e.b].push(i); });
    for (let i = 0; i < 240; i++) relax(1); // settle into the tensioned shape
    nodes.forEach((n) => { n.px = n.x; n.py = n.y; n.rx = n.x; n.ry = n.y; });
    dew = []; for (let i = 1; i < anchor0; i++) if (rnd() < 0.18) dew.push(i);
    sp.node = 0; sp.path = null; sp.x = nodes[0].x; sp.y = nodes[0].y;
  };
  const relax = (passes) => {
    for (let p = 0; p < passes; p++) for (let i = 0; i < edges.length; i++) {
      const e = edges[i], A = nodes[e.a], B = nodes[e.b];
      const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1e-6, diff = (d - e.rest) / d * 0.5;
      const wa = A.fixed || A === grab?.n ? 0 : 1, wb = B.fixed || B === grab?.n ? 0 : 1, w = wa + wb; if (!w) continue;
      A.x += dx * diff * (wa / w) * 2 * 0.5; A.y += dy * diff * (wa / w) * 2 * 0.5; B.x -= dx * diff * (wb / w) * 2 * 0.5; B.y -= dy * diff * (wb / w) * 2 * 0.5;
    }
  };
  const integrate = (dt) => {
    const g = 60 * dt * dt;
    let e = 0;
    for (const n of nodes) {
      if (n.fixed) continue;
      if (grab && n === grab.n) { n.px = n.x; n.py = n.y; n.x += (grab.x - n.x) * 0.5; n.y += (grab.y - n.y) * 0.5; continue; }
      const vx = (n.x - n.px) * 0.988, vy = (n.y - n.py) * 0.988;
      n.px = n.x; n.py = n.y; n.x += vx; n.y += vy + g;
      if (brush) { const dx = n.x - brush.x, dy = n.y - brush.y, d = Math.hypot(dx, dy), R = 18 * k; if (d < R && d > 0.01) { const f = (R - d) / R * 0.9; n.x += dx / d * f; n.y += dy / d * f; } }
      e += Math.abs(vx) + Math.abs(vy);
    }
    return e;
  };
  const kickNode = (i, mag) => { const n = nodes[i]; if (!n || n.fixed) return; const a = Math.random() * 6.283; n.px = n.x - Math.cos(a) * mag; n.py = n.y - Math.sin(a) * mag; };

  // ---------- spider ----------
  const dijkstra = (from, to) => {
    const N = nodes.length, dist = new Float32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    dist[from] = 0;
    for (;;) {
      let u = -1, best = 1e9; for (let i = 0; i < N; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0 || u === to) break; done[u] = 1;
      for (const ei of adj[u]) { const e = edges[ei]; if (e.type === 2) continue; const v = e.a === u ? e.b : e.a; const nd = dist[u] + e.len * (e.type === 1 ? 1.15 : 1); if (nd < dist[v]) { dist[v] = nd; prev[v] = u; } }
    }
    const path = []; for (let v = to; v !== -1; v = prev[v]) path.unshift(v);
    return path[0] === from ? path : [from, to];
  };
  const go = (target) => {
    if (sp.path && sp.i < sp.path.length - 1) { const a = sp.path[sp.i], b = sp.path[sp.i + 1]; const tail = dijkstra(b, target); sp.path = [a, ...tail]; sp.i = 0; }
    else { sp.path = dijkstra(sp.node, target); sp.i = 0; sp.s = 0; }
    if (sp.path.length < 2) { sp.path = null; arrive(); }
  };
  const next = () => {
    const t = queue.shift();
    if (!t) { if (sp.node !== 0) { sp.mode = "home"; sp.task = null; go(0); } else { sp.mode = "idle"; } status(); return; }
    sp.task = t; sp.mode = "run";
    if (t.type === "cut" && !items.includes(t.item)) return next();
    if (RM) { const n = nodes[t.node]; sp.node = t.node; sp.x = n.x; sp.y = n.y; arrive(); return; }
    go(t.node); status();
  };
  function arrive() {
    const t = sp.task;
    if (sp.mode === "home") { sp.mode = "idle"; sp.node = 0; status(); if (queue.length) next(); return; }
    if (!t) { sp.mode = "idle"; status(); return; }
    sp.mode = t.type === "check" ? "check" : t.type === "cut" ? "cut" : "wrap"; sp.wait = RM ? 0 : t.type === "check" ? 0.55 : 0.8; status();
    if (RM) finishTask();
  }
  const finishTask = () => {
    const t = sp.task;
    if (t.type === "wrap" && items.includes(t.item)) { t.item.state = "parcel"; t.item.li.classList.remove("is-wrapping"); live.textContent = `Caught: ${t.item.who} ${t.item.what}.`; }
    if (t.type === "cut" && items.includes(t.item)) {
      const it = t.item, n = nodes[it.node];
      if (!RM) { falling.push({ x: n.x, y: n.y, vx: (Math.random() - 0.5) * 40, vy: -30, a: 0, va: (Math.random() - 0.5) * 6 }); kickNode(it.node, 3.5); }
      removeItem(it); live.textContent = `Marked read: ${it.who}. The spider cut it loose.`;
    }
    if (t.type === "check") live.textContent = "Plucked. Nothing there — false alarm.";
    sp.task = null; next();
    if (RM) drawStatic();
  };
  const stepSpider = (dt) => {
    if (sp.mode === "wrap" || sp.mode === "cut" || sp.mode === "check") { sp.wait -= dt; sp.gait += dt * (sp.mode === "check" ? 6 : 22); if (sp.wait <= 0) finishTask(); posAtNode(); return true; }
    if (!sp.path) { posAtNode(); return sp.mode !== "idle"; }
    const A = 1500 * k, VMAX = 320 * k;
    let remain = 0; for (let i = sp.i; i < sp.path.length - 1; i++) remain += edgeLen(sp.path[i], sp.path[i + 1]); remain -= sp.s;
    sp.v = Math.min(sp.v + A * dt, VMAX, Math.sqrt(2 * A * Math.max(0, remain)) + 20 * k);
    let move = sp.v * dt; sp.gait += move * 0.22 / k;
    while (move > 0 && sp.path) {
      const a = sp.path[sp.i], b = sp.path[sp.i + 1], L = edgeLen(a, b);
      if (sp.s + move < L) { sp.s += move; move = 0; }
      else { move -= L - sp.s; sp.s = 0; sp.i++; sp.node = b; if (sp.i >= sp.path.length - 1) { sp.path = null; sp.v = 0; arrive(); } }
    }
    if (sp.path) { const a = nodes[sp.path[sp.i]], b = nodes[sp.path[sp.i + 1]], L = Math.max(1e-3, edgeLen(sp.path[sp.i], sp.path[sp.i + 1])), t = sp.s / L;
      sp.x = a.x + (b.x - a.x) * t; sp.y = a.y + (b.y - a.y) * t; const want = Math.atan2(b.y - a.y, b.x - a.x); sp.ang += wrapA(want - sp.ang) * Math.min(1, dt * 16); }
    else posAtNode();
    return true;
  };
  const posAtNode = () => { const n = nodes[sp.node]; sp.x = n.x; sp.y = n.y; };
  const edgeLen = (a, b) => Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y);
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const status = () => {
    const m = { idle: "at the hub", run: "running", home: "walking home", wrap: "wrapping", cut: "cutting it loose", check: "checking" }[sp.mode] || sp.mode;
    readout.textContent = `spider · ${m}`;
  };

  // ---------- items ----------
  const freeNode = () => {
    const used = new Set(items.map((i) => i.node));
    for (let tries = 0; tries < 40; tries++) { const s = (Math.random() * SPOKES) | 0, r = 2 + ((Math.random() * (RINGS - 2)) | 0), n = nid(s, r); if (!used.has(n)) return n; }
    return nid(0, RINGS - 1);
  };
  const addItem = (data, wrapped, ago) => {
    const it = { id: ++uid, ...data, node: freeNode(), state: wrapped ? "parcel" : "fly", t: ago || "now" };
    const li = document.createElement("li");
    const b = document.createElement("button"); b.type = "button"; b.className = "sw-item" + (wrapped ? "" : " is-wrapping");
    b.innerHTML = `<span class="sw-b" aria-hidden="true"></span><span class="sw-txt"><b></b> <span></span></span><span class="sw-t"></span>`;
    b.querySelector("b").textContent = it.who; b.querySelector(".sw-txt > span").textContent = it.what; b.querySelector(".sw-t").textContent = it.t;
    b.setAttribute("aria-label", `${it.who} ${it.what}, ${it.t}. Press Enter to mark read.`);
    li.appendChild(b); list.prepend(li); it.li = b; it.liWrap = li;
    const pluck = () => { hi = it.node; if (!RM) { kickNode(it.node, 2.2); kick(); } else drawStatic(); };
    const unpluck = () => { if (hi === it.node) hi = -1; if (RM) drawStatic(); };
    it.offs = [["pointerenter", pluck], ["focus", pluck], ["pointerleave", unpluck], ["blur", unpluck], ["click", () => read(it)]];
    it.offs.forEach(([ev, fn]) => b.addEventListener(ev, fn));
    items.unshift(it);
    while (items.length > MAX) removeItem(items[items.length - 1]);
    counts();
    return it;
  };
  function removeItem(it) {
    const i = items.indexOf(it); if (i < 0) return;
    items.splice(i, 1); it.offs.forEach(([ev, fn]) => it.li.removeEventListener(ev, fn));
    const hadFocus = host.contains(document.activeElement) && document.activeElement === it.li;
    it.liWrap.remove(); if (hi === it.node) hi = -1; counts();
    if (hadFocus) (list.querySelector("button") || pingBtn).focus();
  }
  const counts = () => { unreadEl.textContent = String(items.length); empty.hidden = items.length > 0; };
  const read = (it) => {
    if (queue.some((t) => t.item === it) || sp.task?.item === it) return;
    queue.push({ type: "cut", node: it.node, item: it });
    if (sp.mode === "idle" || sp.mode === "home") next();
    kick();
  };
  const ping = () => {
    const it = addItem(POOL[poolI++ % POOL.length], false);
    if (!RM) kickNode(it.node, 12 * k);
    live.textContent = `New: ${it.who} ${it.what}.`;
    queue.push({ type: "wrap", node: it.node, item: it });
    if (sp.mode === "idle" || sp.mode === "home") next();
    kick(); if (RM) drawStatic();
  };

  // ---------- draw ----------
  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = fg; ctx.lineCap = "round";
    for (let type = 0; type < 3; type++) {
      ctx.globalAlpha = type === 0 ? 0.55 : type === 1 ? 0.34 : 0.42; ctx.lineWidth = type === 1 ? 0.9 : 1.1;
      ctx.beginPath();
      for (const e of edges) { if (e.type !== type) continue; const A = nodes[e.a], B = nodes[e.b]; ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); }
      ctx.stroke();
    }
    ctx.globalAlpha = 0.55; ctx.fillStyle = fg; ctx.beginPath(); for (const i of dew) { const n = nodes[i]; ctx.moveTo(n.x + 1.3, n.y); ctx.arc(n.x, n.y, 1.3, 0, 6.283); } ctx.fill();
    ctx.globalAlpha = 1;
    // highlight ring
    if (hi >= 0 && nodes[hi]) { const n = nodes[hi]; ctx.setLineDash([2, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(n.x, n.y, 14 * k, 0, 6.283); ctx.stroke(); ctx.setLineDash([]); }
    for (const it of items) {
      const n = nodes[it.node]; if (!n) continue;
      if (it.state === "fly") {
        const fl = Math.sin(clock * 40 + it.id) * 0.5 + 0.5;
        ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.ellipse(n.x - 4 * k, n.y - 3 * k, 4.5 * k, (1.6 + fl * 1.6) * k, -0.6, 0, 6.283); ctx.ellipse(n.x + 4 * k, n.y - 3 * k, 4.5 * k, (1.6 + fl * 1.6) * k, 0.6, 0, 6.283); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.arc(n.x, n.y, 4 * k, 0, 6.283); ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = "#171714"; ctx.stroke();
        ctx.fillStyle = fg; ctx.strokeStyle = fg;
      } else parcel(n.x, n.y, Math.atan2(n.y - nodes[0].y, n.x - nodes[0].x), true);
    }
    for (const f of falling) parcel(f.x, f.y, f.a, false);
    spider();
  };
  const parcel = (x, y, a, dot) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2);
    ctx.globalAlpha = 0.92; ctx.fillStyle = fg; ctx.beginPath(); ctx.ellipse(0, 0, 5.2 * k, 7.8 * k, 0, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 0.5; ctx.strokeStyle = getBg(); ctx.lineWidth = 0.8; ctx.beginPath();
    for (let i = -2; i <= 2; i++) { ctx.moveTo(-4 * k, i * 2.4 * k - 1); ctx.lineTo(4 * k, i * 2.4 * k + 1); } ctx.stroke();
    ctx.globalAlpha = 1;
    if (dot) { ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.arc(0, 0, 2.1 * k, 0, 6.283); ctx.fill(); }
    ctx.restore(); ctx.fillStyle = fg; ctx.strokeStyle = fg;
  };
  let bg = "#131311"; const getBg = () => bg;
  const spider = () => {
    ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.ang); ctx.scale(k * 1.3, k * 1.3);
    ctx.strokeStyle = fg; ctx.fillStyle = fg; ctx.lineWidth = 1.15; ctx.globalAlpha = 1;
    const base = [0.55, 1.05, 1.9, 2.45];
    ctx.beginPath();
    for (let side = -1; side <= 1; side += 2) for (let l = 0; l < 4; l++) {
      const sw = Math.sin(sp.gait + (l % 2) * Math.PI + (side > 0 ? Math.PI : 0)) * 0.22;
      const a = (base[l] + sw) * side, kneeA = a * 0.82, L1 = 6.2, L2 = 7.4;
      const kx = Math.cos(kneeA) * L1, ky = Math.sin(kneeA) * L1 + side * 2.6;
      ctx.moveTo(1, 0); ctx.quadraticCurveTo(kx * 0.6, ky * 1.25, kx, ky); ctx.lineTo(kx + Math.cos(a) * L2, ky + Math.sin(a) * L2 * 0.9);
    }
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-6.2, 0, 5.6, 4.3, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(1.4, 0, 3, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.arc(-6.6, 0, 1.5, 0, 6.283); ctx.fill();
    if (sp.mode === "wrap" || sp.mode === "cut") { ctx.strokeStyle = fg; ctx.globalAlpha = 0.5; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.arc(4, 0, 6 + Math.sin(clock * 30) * 1.5, 0, 6.283); ctx.stroke(); }
    ctx.restore(); ctx.globalAlpha = 1;
  };
  const drawStatic = () => { clock = 0; draw(); };

  // ---------- loop ----------
  const tick = (now) => {
    raf = 0;
    if (!visible || dead) return;
    const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now; clock += dt;
    let e = 0; for (let s = 0; s < 2; s++) { e += integrate(dt / 2); relax(8); }
    const moving = stepSpider(dt);
    for (let i = falling.length - 1; i >= 0; i--) { const f = falling[i]; f.vy += 900 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.va * dt; if (f.y > H + 30) falling.splice(i, 1); }
    draw();
    const flies = items.some((i) => i.state === "fly");
    if (e > 0.02 * nodes.length * 0.05 || moving || grab || falling.length || flies || brush) raf = requestAnimationFrame(tick);
    else { for (const n of nodes) { n.px = n.x; n.py = n.y; } draw(); }
  };
  function kick() { if (!raf && visible && !RM && !dead && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } }

  // ---------- input ----------
  const local = (e) => { const r = web.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const nearest = (p) => {
    let best = -1, bd = 26 * k;
    nodes.forEach((n, i) => { if (n.fixed) return; const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = i; } });
    if (best < 0) { // nearest strand → its closer end
      let ed = 14 * k;
      for (const e of edges) { const A = nodes[e.a], B = nodes[e.b], dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy || 1, t = clamp(((p.x - A.x) * dx + (p.y - A.y) * dy) / L2, 0, 1);
        const d = Math.hypot(A.x + dx * t - p.x, A.y + dy * t - p.y); if (d < ed) { ed = d; const c = t < 0.5 ? e.a : e.b; best = nodes[c].fixed ? (c === e.a ? e.b : e.a) : c; } }
    }
    return best;
  };
  on(web, "pointerdown", (e) => {
    const p = local(e), i = nearest(p);
    if (i < 0) return;
    if (RM) { queue.push({ type: "check", node: i }); if (sp.mode === "idle") next(); drawStatic(); return; }
    const n = nodes[i]; grab = { n, i, x: p.x, y: p.y, ox: n.x, oy: n.y, max: 0 };
    web.setPointerCapture?.(e.pointerId); web.classList.add("is-grab"); kick();
  });
  on(web, "pointermove", (e) => {
    const p = local(e);
    if (grab) { const dx = p.x - grab.ox, dy = p.y - grab.oy, d = Math.hypot(dx, dy), lim = 46 * k, s = d > lim ? lim / d : 1; grab.x = grab.ox + dx * s; grab.y = grab.oy + dy * s; grab.max = Math.max(grab.max, d * s); kick(); return; }
    if (!RM && e.pointerType === "mouse") { brush = p; kick(); }
  });
  const release = () => {
    if (!grab) return;
    const g = grab; grab = null; web.classList.remove("is-grab");
    if (g.max > 5 * k) {
      const it = items.find((t) => t.node === g.i);
      if (it) { hi = it.node; live.textContent = `Plucked near ${it.who}'s message.`; }
      else if (!queue.length && (sp.mode === "idle" || sp.mode === "home")) { queue.push({ type: "check", node: g.i }); next(); }
    }
    kick();
  };
  on(web, "pointerup", release); on(web, "pointercancel", release);
  on(web, "pointerleave", () => { brush = null; });
  on(pingBtn, "click", ping);
  on(list, "keydown", (e) => {
    const bs = [...list.querySelectorAll("button")], i = bs.indexOf(document.activeElement); if (i < 0) return;
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d === undefined) return; e.preventDefault(); bs[(i + d + bs.length) % bs.length].focus();
  });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(); });
  const resize = () => {
    const r = web.getBoundingClientRect(); if (r.width < 2) return;
    W = r.width; H = r.height; k = clamp(Math.min(W, H) / 420, 0.75, 1.15); dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const cs = getComputedStyle(web); fg = cs.color || fg; bg = getComputedStyle(host).getPropertyValue("--ma-canvas").trim() || bg;
    build(); sp.path = null; if (sp.mode !== "idle" && !RM) { const t = sp.task; sp.mode = "run"; if (t) { queue.unshift(t); sp.task = null; } next(); }
    draw(); kick();
  };
  let roT = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(roT); roT = requestAnimationFrame(resize); });
  ro.observe(web);

  resize();
  addItem(POOL[poolI++], true, "14m"); addItem(POOL[poolI++], true, "2m");
  draw();
  timers.push(setTimeout(() => { if (!dead) ping(); }, RM ? 0 : 900));

  return () => {
    dead = true; offs.forEach((f) => f()); timers.forEach(clearTimeout);
    items.slice().forEach((it) => it.offs.forEach(([ev, fn]) => it.li.removeEventListener(ev, fn)));
    io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(roT); raf = 0;
  };
}
