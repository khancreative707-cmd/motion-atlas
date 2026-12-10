import { clamp, reduced } from "../../js/core.js";

// Glue Gun Connector — link a source to a target by laying a bead of hot glue between them (top view).
// The gun extrudes at a constant volume rate Q, so the bead's cross-section is set by continuity: r = √(Q / (π·(v + v₀)))
// — drag slowly for a fat bead, fast for a thin one; hold still and the end swells into a blob. While hot the glue
// flows: radius diffuses along the bead (∂r/∂t = D(T)·∂²r/∂s², D falling as it cools), the path relaxes a little
// (surface tension smoothing the centre line), and T cools exponentially (τ ≈ 1.1 s) from amber and glossy to a milky,
// matte set. Lifting the gun pulls a string: a verlet chain anchored at the bead end and tied to the nozzle, which snaps
// past its stretch limit and recoils into a curl. A joint only counts once the bead touches both pads and has set.

const Q = 90, V0 = 14, TAU = 1.1, D0 = 9, SET = 0.18;

export default function mount(root) {
  const host = root.querySelector(".ma-glue-gun-connector");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const board = q("[data-gg-board]"), cv = q("[data-gg-canvas]"), g = cv.getContext("2d");
  const srcs = [...host.querySelectorAll("[data-gg-src]")], dsts = [...host.querySelectorAll("[data-gg-dst]")];
  const countEl = q("[data-gg-count]"), peelBtn = q("[data-gg-peel]"), readout = q("[data-gg-readout]"), live = q("[data-gg-live]");
  const RM = reduced();
  const uid = "gg" + Math.random().toString(36).slice(2, 8);
  live.id = uid + "-live"; [...srcs, ...dsts].forEach((b) => b.setAttribute("aria-describedby", live.id));
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const name = (b) => b.querySelector("b").textContent;

  let W = 600, H = 300, dpr = 1, light = false;
  const beads = [];   // { pts:[{x,y,r}], T, from, to, state: "hot"|"set"|"loose"|"peel", a }
  const strings = []; // { n:[{x,y,px,py}], tied, L }
  let cur = null, gun = null, pick = null, auto = null, t = 0;

  const padOf = (b) => { const r = b.querySelector(".gg-pad").getBoundingClientRect(), br = board.getBoundingClientRect(); return [r.left + r.width / 2 - br.left, r.top + r.height / 2 - br.top]; };
  const layout = () => {
    const r = board.getBoundingClientRect(); const ow = W, oh = H; W = Math.max(200, r.width); H = Math.max(160, r.height);
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    light = document.documentElement.dataset.theme === "light";
    // re-anchor joints: rebuild set beads between their pads (layout changed)
    if (ow !== W || oh !== H) for (const b of beads) if (b.from && b.to) b.pts = route(padOf(b.from), padOf(b.to), b.pts.length ? b.pts.reduce((a, p) => a + p.r, 0) / b.pts.length : 4);
    draw();
  };
  const route = (a, b, r) => { const pts = [], n = Math.max(8, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let i = 0; i <= n; i++) { const u = i / n, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u + Math.sin(u * Math.PI) * 10; pts.push({ x, y, r: r * (0.9 + 0.2 * Math.sin(i * 1.3)) }); } return pts; };

  /* ---------- simulation ---------- */
  const say = (m) => { live.textContent = m; };
  const extrude = (x, y, dt) => {
    const P = cur.pts, last = P[P.length - 1];
    const d = Math.hypot(x - last.x, y - last.y);
    if (d >= 3) {
      const n = Math.floor(d / 3);
      const v = d / Math.max(dt, 1e-3), r = clamp(Math.sqrt((Q * 60) / (Math.PI * (v + V0))), 1.4, 7.5);
      for (let i = 1; i <= n; i++) P.push({ x: last.x + ((x - last.x) * i) / n, y: last.y + ((y - last.y) * i) / n, r });
      cur.T = 1;
    } else { last.r = Math.min(10, Math.sqrt(last.r * last.r + (Q * dt) / Math.PI * 0.6)); }   // still: the end swells
  };
  const physics = (dt) => {
    t += dt;
    if (auto) {   // keyboard / tap: the gun travels the path itself at a steady hand speed
      auto.u = Math.min(1, auto.u + dt / auto.T);
      const e = auto.u < 0.5 ? 2 * auto.u * auto.u : 1 - (-2 * auto.u + 2) ** 2 / 2, [ax, ay] = auto.a, [bx, by] = auto.b;
      gun = [ax + (bx - ax) * e, ay + (by - ay) * e + Math.sin(e * Math.PI) * 12]; extrude(gun[0], gun[1], dt);
      if (auto.u >= 1) { const tgt = auto.to; auto = null; finish(tgt); }
    }
    for (const b of beads) {
      if (b.state === "peel") { b.a -= dt * 2.2; continue; }
      b.T *= Math.exp(-dt / TAU); if (b === cur) b.T = 1;
      const D = D0 * b.T * b.T, P = b.pts;
      if (D > 0.05 && P.length > 2) {
        const nr = P.map((p) => p.r), k = Math.min(0.45, D * dt);
        for (let i = 1; i < P.length - 1; i++) { P[i].r = nr[i] + k * (nr[i - 1] - 2 * nr[i] + nr[i + 1]); if (b !== cur) { P[i].x += k * 0.25 * (P[i - 1].x + P[i + 1].x - 2 * P[i].x); P[i].y += k * 0.25 * (P[i - 1].y + P[i + 1].y - 2 * P[i].y); } }
      }
      if (b.state === "hot" && b.T < SET && b !== cur) { b.state = b.to ? "set" : "loose"; if (b.to) { say(`Set: ${name(b.from)} → ${name(b.to)}.`); ui(); } else { say("That bead missed a pad. It peels off."); b.state = "peel"; b.a = 1; } }
    }
    for (let i = beads.length - 1; i >= 0; i--) if (beads[i].state === "peel" && beads[i].a <= 0) beads.splice(i, 1);
    for (let i = strings.length - 1; i >= 0; i--) {
      const s = strings[i], n = s.n;
      for (const p of n) { const vx = (p.x - p.px) * 0.86, vy = (p.y - p.py) * 0.86; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy; }
      if (s.tied && s.tied()) { const [gx, gy] = s.tied(); n[n.length - 1].x = gx; n[n.length - 1].y = gy; }
      n[0].x = s.ax; n[0].y = s.ay;
      const L = s.L; s.L = Math.max(1.2, s.L * (s.tied ? 1 : Math.exp(-dt * 3)));
      for (let it = 0; it < 6; it++) for (let k = 1; k < n.length; k++) {
        const a = n[k - 1], c = n[k], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || 1;
        if (s.tied && d < L) continue;
        const f = (d - L) / d / 2, fa = k === 1 ? 0 : f, fc = s.tied && k === n.length - 1 ? 0 : f;
        a.x += dx * fa; a.y += dy * fa; c.x -= dx * fc; c.y -= dy * fc;
      }
      if (s.tied) { const tot = Math.hypot(n[n.length - 1].x - s.ax, n[n.length - 1].y - s.ay); if (tot > 70) { s.tied = null; s.L = Math.min(L, 4); n.forEach((p) => { p.px = p.x - (p.x - s.ax) * 0.02; }); } }
      s.life += dt; if (!s.tied && s.life > 2.4) strings.splice(i, 1);
    }
    if (lift) { lift.u += dt * 3; gun = [lift.x + lift.u * 60, lift.y - lift.u * 30]; if (lift.u > 1) { lift = null; gun = null; } }
  };
  let lift = null;
  const moving = () => cur || auto || lift || strings.length || beads.some((b) => b.state === "peel" || (b.state === "hot"));

  /* ---------- drawing ---------- */
  const glue = (T) => {   // amber and translucent when hot → milky, set
    const h = clamp(T, 0, 1);
    return { body: `rgba(${Math.round(236 - 16 * h)},${Math.round(232 - 60 * h)},${Math.round(214 - 130 * h)},${0.78 - 0.18 * h})`, edge: `rgba(${light ? "120,110,90" : "40,36,28"},${0.35 + 0.2 * (1 - h)})`, spec: `rgba(255,255,255,${0.35 + 0.45 * h})` };
  };
  const drawBead = (b) => {
    const P = b.pts; if (P.length < 1) return; const c = glue(b.T);
    g.globalAlpha = b.state === "peel" ? Math.max(0, b.a) : 1;
    g.lineCap = "round"; g.lineJoin = "round";
    const pass = (dx, dy, wmul, col) => { g.strokeStyle = col; for (let i = 1; i < P.length; i++) { g.lineWidth = ((P[i - 1].r + P[i].r)) * wmul; g.beginPath(); g.moveTo(P[i - 1].x + dx, P[i - 1].y + dy); g.lineTo(P[i].x + dx, P[i].y + dy); g.stroke(); } };
    pass(1.2, 2, 1.06, light ? "rgba(60,50,20,.16)" : "rgba(0,0,0,.4)");
    pass(0, 0, 1.08, c.edge); pass(0, 0, 0.94, c.body);
    if (b.T > 0.3) pass(0, 0, 1.6, `rgba(255,190,90,${0.08 * b.T})`);
    g.strokeStyle = c.spec; for (let i = 1; i < P.length; i++) { const r = (P[i - 1].r + P[i].r) / 2; g.lineWidth = Math.max(0.6, r * 0.32); g.beginPath(); g.moveTo(P[i - 1].x - r * 0.3, P[i - 1].y - r * 0.35); g.lineTo(P[i].x - r * 0.3, P[i].y - r * 0.35); g.stroke(); }
    const e = P[P.length - 1], s0 = P[0];
    for (const p of [s0, e]) { g.fillStyle = c.body; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
  };
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    for (const b of beads) drawBead(b);
    for (const s of strings) { g.strokeStyle = `rgba(240,225,190,${s.tied ? 0.85 : clamp(1 - s.life / 2.4, 0, 0.85)})`; g.lineWidth = 0.8; g.beginPath(); s.n.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); }
    if (gun) drawGun(gun[0], gun[1]);
    const set = beads.filter((b) => b.state === "set").length, hot = beads.filter((b) => b.state === "hot").length;
    readout.textContent = `${hot ? `${hot} cooling · ` : ""}${set} joint${set === 1 ? "" : "s"}`;
  };
  const drawGun = (x, y) => {
    g.save(); g.translate(x, y); g.rotate(-0.6);
    g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.roundRect(8, 10, 62, 18, 9); g.fill();
    g.fillStyle = "#c9a24a"; g.beginPath(); g.moveTo(0, 0); g.lineTo(14, -4); g.lineTo(14, 4); g.closePath(); g.fill();
    const gr = g.createLinearGradient(0, -9, 0, 9); gr.addColorStop(0, "#3a3934"); gr.addColorStop(1, "#1b1a16");
    g.fillStyle = gr; g.beginPath(); g.roundRect(13, -9, 58, 18, 9); g.fill();
    g.fillStyle = "#d0ff41"; g.beginPath(); g.roundRect(46, -3, 16, 6, 3); g.fill();
    g.fillStyle = "rgba(240,225,190,.8)"; g.fillRect(70, -3, 16, 6);
    if (cur || auto) { g.fillStyle = "rgba(255,170,70,.5)"; g.beginPath(); g.arc(0, 0, 3.2, 0, Math.PI * 2); g.fill(); }
    g.restore();
  };

  /* ---------- ui ---------- */
  const ui = () => {
    const set = beads.filter((b) => b.state === "set"); countEl.textContent = `${set.length} set`;
    srcs.forEach((s) => { const links = set.filter((b) => b.from === s).map((b) => name(b.to)); s.setAttribute("aria-label", `${name(s)}, ${s.querySelector("span").textContent}${links.length ? `, glued to ${links.join(" and ")}` : ""}`); });
  };
  const existing = (from, to) => beads.find((b) => b.from === from && b.to === to && b.state !== "peel");
  const finish = (to) => {
    const b = cur; cur = null; if (!b) return;
    if (to && !existing(b.from, to)) {
      const [px, py] = padOf(to), e = b.pts[b.pts.length - 1];
      const n = 6; for (let i = 1; i <= n; i++) b.pts.push({ x: e.x + ((px - e.x) * i) / n, y: e.y + ((py - e.y) * i) / n, r: e.r });
      b.to = to; say(`Glued ${name(b.from)} to ${name(to)}. Hold still while it sets…`);
    } else if (to) { b.state = "peel"; b.a = 1; say(`${name(b.from)} and ${name(to)} are already joined.`); }
    else say("Missed the pad. The bead cools on the board and peels away.");
    if (RM) { b.T = 0; if (b.to) { b.state = "set"; say(`Set: ${name(b.from)} → ${name(b.to)}.`); } else beads.splice(beads.indexOf(b), 1); gun = null; ui(); draw(); return; }
    // lifting off pulls a string from the bead end
    const e = b.pts[b.pts.length - 1], g0 = gun || [e.x, e.y];
    const s = { ax: e.x, ay: e.y, L: 2, life: 0, n: Array.from({ length: 10 }, (_, k) => ({ x: e.x + ((g0[0] - e.x) * k) / 9, y: e.y + ((g0[1] - e.y) * k) / 9, px: 0, py: 0 })) };
    s.n.forEach((p) => { p.px = p.x; p.py = p.y; }); s.tied = () => gun; strings.push(s);
    lift = { x: g0[0], y: g0[1], u: 0 };
    srcs.forEach((x) => x.setAttribute("aria-pressed", "false")); dsts.forEach((d) => d.classList.remove("is-target"));
    kick();
  };
  const begin = (src, x, y) => {
    const [px, py] = padOf(src); cur = { pts: [{ x: px, y: py, r: 3.5 }], T: 1, from: src, to: null, state: "hot", a: 1 }; beads.push(cur);
    gun = [x ?? px, y ?? py]; if (x != null) extrude(x, y, 0.016);
  };
  const glueAuto = (src, dst) => {
    if (existing(src, dst)) { say(`${name(src)} and ${name(dst)} are already joined.`); return; }
    begin(src);
    if (RM) { cur.pts = route(padOf(src), padOf(dst), 3.6); cur.pts.pop(); finish(dst); return; }
    auto = { a: padOf(src), b: padOf(dst), u: 0, T: 0.9, to: dst }; kick();
  };

  /* ---------- input ---------- */
  const local = (e) => { const r = board.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  let down = null, lastTs = 0;
  const dstAt = (x, y) => dsts.find((d) => { const r = d.getBoundingClientRect(), br = board.getBoundingClientRect(); return x >= r.left - br.left - 18 && x <= r.right - br.left && y >= r.top - br.top - 6 && y <= r.bottom - br.top + 6; });
  on(board, "pointerdown", (e) => {
    if (auto || cur) return;
    const src = e.target.closest("[data-gg-src]");
    if (src) { down = { id: e.pointerId, src, x: e.clientX, y: e.clientY, started: false }; board.setPointerCapture?.(e.pointerId); e.preventDefault(); }
  });
  on(board, "pointermove", (e) => {
    if (!down || down.id !== e.pointerId) return;
    const [x, y] = local(e);
    if (!down.started && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { down.started = true; begin(down.src, x, y); lastTs = performance.now(); kick(); return; }
    if (down.started) { const now = performance.now(), dt = Math.max(0.004, (now - lastTs) / 1000); lastTs = now; gun = [x, y]; extrude(x, y, dt); dsts.forEach((d) => d.classList.toggle("is-target", d === dstAt(x, y))); if (RM) draw(); }
  });
  const up = (e) => {
    if (!down || down.id !== e.pointerId) return; const d = down; down = null;
    if (!d.started) { select(d.src); return; }
    const [x, y] = local(e); finish(dstAt(x, y) || null);
  };
  on(board, "pointerup", up); on(board, "pointercancel", (e) => { if (down && down.id === e.pointerId) { const d = down; down = null; if (d.started) finish(null); } });
  const select = (src) => { pick = pick === src ? null : src; srcs.forEach((s) => s.setAttribute("aria-pressed", String(s === pick))); say(pick ? `${name(pick)} picked up. Choose a target to glue it to.` : "Put the gun down."); };
  srcs.forEach((s) => on(s, "keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(s); } }));
  dsts.forEach((d) => on(d, "click", () => { if (cur || auto) return; if (!pick) { say("Pick a source first: a tool on the left."); return; } const s = pick; pick = null; glueAuto(s, d); }));
  on(peelBtn, "click", () => { let n = 0; for (const b of beads) if (b.state !== "peel") { b.state = "peel"; b.a = 1; n++; } if (RM) beads.length = 0; ui(); say(n ? "Peeled every joint off. Nothing is connected." : "Nothing to peel."); draw(); kick(); });

  let raf = 0, last = 0, visible = false, dead = false, everSeen = false;
  const frame = (ts) => {
    raf = 0; if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.04, (ts - (last || ts)) / 1000); last = ts;
    physics(dt / 2); physics(dt / 2); draw();
    if (moving()) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (dead || !visible || document.hidden) return; if (RM) { draw(); return; } if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  const ro = new ResizeObserver(layout); ro.observe(board);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { if (!everSeen) { everSeen = true; glueAuto(srcs[0], dsts[0]); } kick(); } else stop(); }); io.observe(board);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  const mo = new MutationObserver(() => { light = document.documentElement.dataset.theme === "light"; draw(); }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  layout(); ui();
  host.glueGun = { links: () => beads.filter((b) => b.state === "set").map((b) => [b.from.dataset.ggSrc, b.to.dataset.ggDst]), glue: (a, b) => { const s = srcs.find((x) => x.dataset.ggSrc === a), d = dsts.find((x) => x.dataset.ggDst === b); if (s && d) glueAuto(s, d); } };

  return () => { dead = true; stop(); offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); mo.disconnect(); srcs.forEach((s) => { s.setAttribute("aria-pressed", "false"); s.removeAttribute("aria-label"); }); dsts.forEach((d) => d.classList.remove("is-target")); delete host.glueGun; };
}
