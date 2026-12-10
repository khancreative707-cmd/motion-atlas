import { clamp, reduced } from "../../js/core.js";

// Hammock Cart — the cart is a hammock and the items are dropped into it. The bed is a chain of N nodes between two
// spreader bars, solved with XPBD distance constraints that have real compliance (α), so it stretches under load:
// the sag depth is an honest function of the total weight. Items are rigid discs with mass in kg; they collide with
// the bed segments (contact pushes the disc out and the two nodes down, split by inverse mass) and with each other,
// roll with friction (angle += Δx / r) and settle into the low point together, so the heaviest thing ends up in
// the middle and the rest roll toward it. Drag an item out (or press × in the list) and the bed rebounds; tug the
// bed and it swings on its ropes. The sag readout comes from the simulated low point, in cm.

const STEP = 1 / 120, N = 26, SUB = 2, MAX = 9;

export default function mount(root) {
  const host = root.querySelector(".ma-hammock-cart");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-hc-stage]"), canvas = q("[data-hc-canvas]"), list = q("[data-hc-items]");
  const readout = q("[data-hc-readout]"), live = q("[data-hc-live]"), totalEl = q("[data-hc-total]"), sagEl = q("[data-hc-sag]"), checkout = q("[data-hc-checkout]");
  const adds = [...host.querySelectorAll("[data-hc-add]")];
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0, uidc = 0;
  let W = 0, H = 0, dpr = 1, ax = 0, bx = 0, ay = 0, seg = 10, rest0 = 0, weave = null;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 80); };

  const nx = new Float32Array(N), ny = new Float32Array(N), ox = new Float32Array(N), oy = new Float32Array(N);
  const NODE_M = 0.06, G = 980;              // px/s²
  let items = [];
  let grab = null;

  /* ---------- physics ---------- */
  const solveDist = (i, j, L, alpha, h) => {
    const wi = i === 0 || i === N - 1 ? 0 : 1 / NODE_M, wj = j === 0 || j === N - 1 ? 0 : 1 / NODE_M;
    const dx = nx[j] - nx[i], dy = ny[j] - ny[i], d = Math.hypot(dx, dy) || 1e-6, C = d - L;
    const at = alpha / (h * h), dl = -C / (wi + wj + at);
    nx[i] -= (dx / d) * dl * wi; ny[i] -= (dy / d) * dl * wi; nx[j] += (dx / d) * dl * wj; ny[j] += (dy / d) * dl * wj;
  };
  const step = (h) => {
    for (let i = 1; i < N - 1; i++) { const vx = (nx[i] - ox[i]) * 0.995, vy = (ny[i] - oy[i]) * 0.995; ox[i] = nx[i]; oy[i] = ny[i]; nx[i] += vx; ny[i] += vy + G * h * h; }
    for (const it of items) { if (it.out) { it.vy += G * h; it.x += it.vx * h; it.y += it.vy * h; it.a += it.va * h; continue; } const vx = (it.x - it.ox) * 0.998, vy = (it.y - it.oy) * 0.998; it.ox = it.x; it.oy = it.y; it.x += vx; it.y += vy + G * h * h; }
    nx[0] = ax; ny[0] = ay; nx[N - 1] = bx; ny[N - 1] = ay;
    for (let k = 0; k < 6; k++) {
      for (let i = 0; i < N - 1; i++) solveDist(i, i + 1, seg, 2.5e-3, h);
      // bending: soft link to the node two along keeps the bed from kinking around a small item
      for (let i = 0; i < N - 2; i++) { const dx = nx[i + 2] - nx[i], dy = ny[i + 2] - ny[i], d = Math.hypot(dx, dy); if (d < seg * 1.7) solveDist(i, i + 2, seg * 1.7, 4e-4, h); }
      // items vs bed
      for (const it of items) {
        if (it.out) continue;
        const wI = it === grab?.it ? 0 : 1 / it.m;
        for (let i = 0; i < N - 1; i++) {
          const x1 = nx[i], y1 = ny[i], x2 = nx[i + 1], y2 = ny[i + 1], ex = x2 - x1, ey = y2 - y1, l2 = ex * ex + ey * ey || 1;
          let t = ((it.x - x1) * ex + (it.y - y1) * ey) / l2; t = clamp(t, 0, 1);
          const px = x1 + ex * t, py = y1 + ey * t, dx = it.x - px, dy = it.y - py, d = Math.hypot(dx, dy) || 1e-6;
          // only from above the bed (the item is in the hammock, not under it)
          const side = ex * (it.y - y1) - ey * (it.x - x1);
          if (side < 0 ? d >= it.r + 2.5 : d > it.r) continue;   // near the segment only (a centre just under it is pushed back up)
          const nX = side < 0 ? dx / d : -dx / d, nY = side < 0 ? dy / d : -dy / d;
          const pen = side < 0 ? it.r + 2.5 - d : it.r + 2.5 + d;
          const wa = i === 0 ? 0 : (1 - t) / NODE_M, wb = i + 1 === N - 1 ? 0 : t / NODE_M, wsum = wI + wa * (1 - t) + wb * t || 1;
          const corr = pen / wsum;
          it.x += nX * corr * wI; it.y += nY * corr * wI;
          if (i > 0) { nx[i] -= nX * corr * wa * (1 - t); ny[i] -= nY * corr * wa * (1 - t); }
          if (i + 1 < N - 1) { nx[i + 1] -= nX * corr * wb * t; ny[i + 1] -= nY * corr * wb * t; }
          // rolling friction along the tangent: damp sliding relative to the bed
          const tl = Math.sqrt(l2), tx = ex / tl, ty = ey / tl, vt = (it.x - it.ox) * tx + (it.y - it.oy) * ty;
          it.ox += tx * vt * 0.012; it.oy += ty * vt * 0.012;
          it.a += (vt * 0.92) / it.r;
        }
      }
      // items vs items
      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
        const A = items[i], B = items[j]; if (A.out || B.out) continue;
        const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1e-6, pen = A.r + B.r - d; if (pen <= 0) continue;
        const wa = A === grab?.it ? 0 : 1 / A.m, wb = B === grab?.it ? 0 : 1 / B.m, s = pen / (wa + wb || 1);
        A.x -= (dx / d) * s * wa; A.y -= (dy / d) * s * wa; B.x += (dx / d) * s * wb; B.y += (dy / d) * s * wb;
      }
      if (grab) {
        if (grab.it) { const it = grab.it; it.x += (grab.x - it.x) * 0.5; it.y += (grab.y - it.y) * 0.5; }
        else if (grab.node) { const i = grab.node; nx[i] += (grab.x - nx[i]) * 0.3; ny[i] += (grab.y - ny[i]) * 0.3; }
      }
      nx[0] = ax; ny[0] = ay; nx[N - 1] = bx; ny[N - 1] = ay;
    }
    // items that leave the stage are out of the cart
    for (const it of items) if (!it.out && (it.y > H + it.r || it.x < -it.r * 2 || it.x > W + it.r * 2)) removeItem(it, "dropped");
    items = items.filter((it) => !(it.out && it.y > H + 80));
  };

  /* ---------- cart ---------- */
  const live_ = () => items.filter((it) => !it.out);
  const addItem = (btn) => {
    if (live_().length >= MAX) { say("The hammock is full."); return; }
    const r = +btn.dataset.r * (W < 520 ? 0.74 : 1), sb = stage.getBoundingClientRect(), bb = btn.getBoundingClientRect();
    const x = clamp(bb.left + bb.width / 2 - sb.left, ax + 30, bx - 30), y = -r - 4;
    const it = { id: ++uidc, name: btn.dataset.name, price: +btn.dataset.price, m: +btn.dataset.kg, r, x, y, ox: x - (Math.random() - 0.5) * 2, oy: y - 3, a: 0, out: false, vx: 0, vy: 0, va: 0 };
    items.push(it);
    const li = document.createElement("li"); li.dataset.id = String(it.id);
    li.innerHTML = `<span></span><button type="button" aria-label="Remove ${it.name}">×</button>`; li.firstChild.textContent = `${it.name} · €${it.price}`;
    li.lastChild.addEventListener("click", () => removeItem(it, "removed"));
    list.appendChild(li); it.li = li;
    if (RM) { settleNow(); }
    sync(); say(`${it.name} added. ${summary()}`); kick();
  };
  const removeItem = (it, how) => {
    if (it.out) return;
    it.out = true;
    if (how === "removed") { it.vx = (it.x < W / 2 ? -1 : 1) * 160; it.vy = -420; it.va = (it.x < W / 2 ? -6 : 6); }
    else { it.vx = (it.x - it.ox) / STEP; it.vy = (it.y - it.oy) / STEP; it.va = 0; }
    if (it.li) { const nxt = it.li.nextElementSibling || it.li.previousElementSibling; const had = it.li.contains(document.activeElement); it.li.remove(); if (had) (nxt?.querySelector("button") || adds[0]).focus({ preventScroll: true }); }
    if (grab?.it === it) grab = null;
    if (RM) { items = items.filter((x) => x !== it); settleNow(); }
    sync(); say(`${it.name} ${how === "removed" ? "removed" : "dropped out of the cart"}. ${summary()}`); kick();
  };
  const summary = () => { const L = live_(); return L.length ? `${L.length} item${L.length > 1 ? "s" : ""}, €${L.reduce((s, x) => s + x.price, 0)}, ${L.reduce((s, x) => s + x.m, 0).toFixed(1)} kg.` : "Cart is empty."; };
  const sync = () => {
    const L = live_(), tot = L.reduce((s, x) => s + x.price, 0), kg = L.reduce((s, x) => s + x.m, 0);
    totalEl.textContent = `€${tot}`; checkout.disabled = !L.length;
    readout.textContent = L.length ? `${L.length} item${L.length > 1 ? "s" : ""} · ${kg.toFixed(1)} kg` : "empty · 0.0 kg";
  };
  const settleNow = () => { for (let i = 0; i < 360; i++) step(STEP); for (let i = 1; i < N - 1; i++) { ox[i] = nx[i]; oy[i] = ny[i]; } for (const it of items) { it.ox = it.x; it.oy = it.y; } };

  /* ---------- render ---------- */
  const rope = (x1, y1, x2, y2, sag) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + sag, x2, y2); };
  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const fy = H - 18;
    // posts + floor shadow under the low point
    let low = 0, li = 0; for (let i = 0; i < N; i++) if (ny[i] > low) { low = ny[i]; li = i; }
    ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(nx[li], fy + 4, (bx - ax) * 0.36, 6, 0, 0, Math.PI * 2); ctx.fill();
    const post = (x) => { const g = ctx.createLinearGradient(x - 7, 0, x + 7, 0); g.addColorStop(0, "#5c4a33"); g.addColorStop(0.5, "#8b7353"); g.addColorStop(1, "#4a3b28"); ctx.fillStyle = g; ctx.fillRect(x - 7, 26, 14, fy - 22); ctx.fillStyle = "#2a2219"; ctx.fillRect(x - 10, fy, 20, 6); };
    const pm = W < 520 ? 22 : 46, pl = ax - pm, pr = bx + pm; post(pl); post(pr);
    ctx.strokeStyle = "#9a8f74"; ctx.lineWidth = 1.6;
    for (const [p, e] of [[pl, ax], [pr, bx]]) { rope(p, 40, e, ay - 12, 6); ctx.stroke(); rope(p, 40, e, ay + 12, 8); ctx.stroke(); }
    // spreader bars
    ctx.lineCap = "round"; ctx.strokeStyle = "#7a6345"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(ax, ay - 14); ctx.lineTo(ax, ay + 14); ctx.moveTo(bx, ay - 14); ctx.lineTo(bx, ay + 14); ctx.stroke();
    // bed: a band of canvas; thicker where it stretches less (seen edge-on), striped
    const top = [], bot = [];
    for (let i = 0; i < N; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(N - 1, i + 1), tx = nx[i1] - nx[i0], ty = ny[i1] - ny[i0], tl = Math.hypot(tx, ty) || 1;
      const k = Math.sin((Math.PI * i) / (N - 1)), half = 6 + 22 * k;   // fabric opens out toward the middle (we see into it)
      top.push([nx[i] + (ty / tl) * half * 0.15, ny[i] - half * 0.8]); bot.push([nx[i] - (ty / tl) * half * 0.15, ny[i] + half * 0.25]);
    }
    // inside (back panel), then items, then front lip
    ctx.beginPath(); top.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); for (let i = N - 1; i >= 0; i--) ctx.lineTo(nx[i], ny[i]); ctx.closePath();
    ctx.fillStyle = "#cfc6ad"; ctx.fill(); ctx.fillStyle = weave; ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(60,48,28,.16)"; ctx.fill();
    // items
    for (const it of items) {
      const al = it.out ? clamp(1 - (it.y - H * 0.6) / 200, 0, 1) : 1; if (al <= 0) continue;
      ctx.globalAlpha = al;
      ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.a);
      const heavy = it.m > 1.5;
      ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.arc(2, 3, it.r, 0, Math.PI * 2); ctx.fill();
      const g = ctx.createRadialGradient(-it.r * 0.4, -it.r * 0.4, it.r * 0.1, 0, 0, it.r);
      if (heavy) { g.addColorStop(0, "#4a4a44"); g.addColorStop(1, "#151513"); } else { g.addColorStop(0, "#fbfaf6"); g.addColorStop(1, "#d9d5c8"); }
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, it.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = heavy ? "rgba(255,255,255,.12)" : "rgba(23,23,20,.18)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, it.r * 0.78, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = heavy ? "#f2f1ea" : "#171714"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = `italic 500 ${Math.round(clamp(it.r * 0.42, 9, 14))}px Fraunces, Georgia, serif`;
      ctx.fillText(it.name.split(" ").slice(-1)[0].toLowerCase(), 0, -it.r * 0.12);
      ctx.font = `600 ${Math.round(clamp(it.r * 0.3, 7, 10))}px "Geist Mono", ui-monospace, monospace`;
      ctx.fillStyle = "#d0ff41"; const tw = ctx.measureText(`${it.m}kg`).width + 8; ctx.beginPath(); ctx.roundRect(-tw / 2, it.r * 0.18, tw, it.r * 0.36 + 2, 4); ctx.fill();
      ctx.fillStyle = "#171714"; ctx.fillText(`${it.m}kg`, 0, it.r * 0.37 + 1);
      ctx.restore(); ctx.globalAlpha = 1;
    }
    // front lip of the hammock covering the lower part of the items
    ctx.beginPath(); bot.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    for (let i = N - 1; i >= 0; i--) { const k = Math.sin((Math.PI * i) / (N - 1)); ctx.lineTo(nx[i], ny[i] - (6 + 18 * k) * 0.45); }
    ctx.closePath();
    const fg = ctx.createLinearGradient(0, ay - 20, 0, low + 20); fg.addColorStop(0, "#e9e2cf"); fg.addColorStop(1, "#bdb398");
    ctx.fillStyle = fg; ctx.fill(); ctx.fillStyle = weave; ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1;
    // lime stripe along the lip + hem stitch
    ctx.beginPath(); for (let i = 0; i < N; i++) { const k = Math.sin((Math.PI * i) / (N - 1)), y = ny[i] - (6 + 18 * k) * 0.2; i ? ctx.lineTo(nx[i], y) : ctx.moveTo(nx[i], y); }
    ctx.strokeStyle = "#d0ff41"; ctx.lineWidth = 3; ctx.stroke();
    ctx.setLineDash([3, 3]); ctx.beginPath(); bot.forEach(([x, y], i) => (i ? ctx.lineTo(x, y - 2) : ctx.moveTo(x, y - 2))); ctx.strokeStyle = "rgba(60,48,28,.4)"; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
    sagEl.textContent = Math.max(0, (low - rest0) / 4).toFixed(1);   // 1 px ≈ 2.5 mm at this scale
  };

  /* ---------- loop ---------- */
  const energy = () => { let e = grab ? 100 : 0; for (let i = 0; i < N; i++) e += Math.abs(nx[i] - ox[i]) + Math.abs(ny[i] - oy[i]); for (const it of items) e += it.out ? 100 : Math.abs(it.x - it.ox) + Math.abs(it.y - it.oy); return e; };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt; let n = 0; while (acc >= STEP && n < 8) { for (let s = 0; s < SUB; s++) step(STEP / SUB); acc -= STEP; n++; } if (n === 8) acc = 0;
    draw();
    quiet = energy() > 0.15 ? 0 : quiet + 1;
    if (quiet < 10 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) { if (RM) draw(); return; } last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  /* ---------- input ---------- */
  adds.forEach((b) => on(b, "click", () => addItem(b)));
  on(checkout, "click", () => say(`Checking out: ${summary()}`));
  const local = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const pick = (p) => {
    for (let k = items.length - 1; k >= 0; k--) { const it = items[k]; if (!it.out && Math.hypot(p.x - it.x, p.y - it.y) < it.r + 6) return { it }; }
    let best = null, bd = 26 * 26; for (let i = 1; i < N - 1; i++) { const d = (nx[i] - p.x) ** 2 + (ny[i] - p.y) ** 2; if (d < bd) { bd = d; best = { node: i }; } }
    return best;
  };
  let pid = null;
  on(stage, "pointerdown", (e) => {
    if (e.button > 0) return;
    const p = local(e), g = pick(p); if (!g) return;
    e.preventDefault(); grab = { ...g, x: p.x, y: p.y }; pid = e.pointerId;
    try { stage.setPointerCapture(pid); } catch {}
    stage.classList.add("is-drag"); kick();
  });
  on(stage, "pointermove", (e) => {
    const p = local(e);
    if (grab && e.pointerId === pid) { grab.x = p.x; grab.y = p.y; if (RM && grab.it) { grab.it.x = grab.it.ox = p.x; grab.it.y = grab.it.oy = p.y; draw(); } kick(); return; }
    if (e.pointerType === "mouse") stage.classList.toggle("is-grab", !!pick(p));
  });
  const up = (e) => {
    if (!grab || (e && e.pointerId !== pid)) return;
    try { stage.releasePointerCapture(pid); } catch {}
    const it = grab.it; grab = null; pid = null; stage.classList.remove("is-drag");
    // dragged above the posts and let go outside the bed span = taken out of the cart
    if (it && !it.out && (it.x < ax - 10 || it.x > bx + 10)) removeItem(it, "dropped");
    if (RM) settleNow();
    kick();
  };
  on(stage, "pointerup", up); on(stage, "pointercancel", up); on(stage, "lostpointercapture", up);

  /* ---------- layout + lifecycle ---------- */
  const layout = () => {
    if (!stage.getBoundingClientRect().width) return;
    const pw = W;
    W = stage.clientWidth; H = stage.clientHeight; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.ceil(W * dpr); canvas.height = Math.ceil(H * dpr);
    const small = W < 520, span = Math.min(W - (small ? 64 : 120), 620);
    ax = W / 2 - span / 2; bx = W / 2 + span / 2; ay = 92;
    seg = (span * 1.0) / (N - 1);
    for (let i = 0; i < N; i++) { const t = i / (N - 1); nx[i] = ox[i] = ax + span * t; ny[i] = oy[i] = ay + Math.sin(Math.PI * t) * span * 0.2; }
    if (pw) for (const it of items) { it.x = it.ox = clamp((it.x / pw) * W, ax + 30, bx - 30); it.y = it.oy = ay; }
    if (!weave) { const c = document.createElement("canvas"); c.width = c.height = 16; const x = c.getContext("2d"); x.fillStyle = "rgba(255,255,255,0)"; x.fillRect(0, 0, 16, 16);
      for (let i = 0; i < 16; i += 2) { x.fillStyle = "rgba(80,64,36,.18)"; x.fillRect(i, 0, 1, 16); x.fillStyle = "rgba(255,255,255,.2)"; x.fillRect(0, i, 16, 1); } weave = ctx.createPattern(c, "repeat"); }
    const keep = items; items = []; settleNow(); rest0 = Math.max(...ny); items = keep; if (RM || keep.length) settleNow();
    draw(); sync(); kick();
  };
  const ro = new ResizeObserver(layout); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  layout();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0; clearTimeout(liveT);
    list.textContent = "";
    if (pid !== null) { try { stage.releasePointerCapture(pid); } catch {} }
  };
}
