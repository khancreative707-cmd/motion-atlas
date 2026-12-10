import { clamp, reduced } from "../../js/core.js";

// Drawstring Bag — a collapsible panel that is a linen pouch. The cord runs through a channel along the mouth and out
// of two eyelets to a sprung cord lock (the lime toggle). Pull the toggle away and you pull cord out of the channel:
// the mouth's perimeter is the cord left inside, so the neck closes by exactly what you pulled. The lock is one-way
// (you can always pull, never feed back) until you squeeze it; then the fabric's own spring draws the cord back in
// and the bag opens. The cinch reaches the fabric through an under-damped lag, the side seams are verlet chains
// inflated by the contents (so the pouch bulges and wobbles as the neck moves), the channel gathers into accordion
// ruffles whose depth comes from the fabric length, z = ½√(L² − d²), and the gathers run down into the body.
// The two cord strands, the toggle and the knotted tails are verlet ropes that swing from the eyelets.

const STEP = 1 / 120, SEAM = 11, CH = 26, ROPE = 10, TAIL = 4;

export default function mount(root) {
  const host = root.querySelector(".ma-drawstring-bag");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-db-stage]"), canvas = q("[data-db-canvas]"), list = q("[data-db-list]"), tag = q("[data-db-tag]");
  const btn = q("[data-db-toggle]"), readout = q("[data-db-readout]"), live = q("[data-db-live]");
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const uid = "db-" + Math.random().toString(36).slice(2, 8);
  list.id = uid + "-list"; btn.setAttribute("aria-controls", list.id);
  const nItems = list.children.length;

  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0;
  let W = 0, H = 0, dpr = 1, cx = 0, Wo = 0, Ho = 0, Y0 = 46, yn = 46, Lr0 = 80, maxPull = 150;
  let pulled = 0, pv = 0, cs = 0, csv = 0, locked = true, lockAt = 0, closedSaid = false;
  let hand = null;                 // {x,y} kinematic hold on the toggle (pointer or invisible auto hand)
  let auto = null;                 // {target} auto-pull for tap / keys
  let weave = null;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 80); };

  // seams: left + right chains (top = neck corner, bottom = bottom corner)
  const seams = [0, 1].map(() => ({ x: new Float32Array(SEAM), y: new Float32Array(SEAM), ox: new Float32Array(SEAM), oy: new Float32Array(SEAM) }));
  // two cord strands (eyelet → toggle), and two tails (toggle → knots)
  const mkRope = (n) => ({ x: new Float32Array(n + 1), y: new Float32Array(n + 1), ox: new Float32Array(n + 1), oy: new Float32Array(n + 1) });
  const strands = [mkRope(ROPE), mkRope(ROPE)], tails = [mkRope(TAIL), mkRope(TAIL)];
  const bead = { x: 0, y: 0, ox: 0, oy: 0 };

  /* ---------- geometry from the cinch ---------- */
  const geo = (c) => {
    const wn = Wo * (1 - 0.84 * c), Hb = Ho * (1 - 0.36 * c), wb = Wo * (1 - 0.34 * c);
    // the pouch sits on its base: the bottom stays put, the neck comes down as it collapses
    const top = Y0 + Ho - Hb;
    return { wn, Hb, wb, yn: top, yb: top + Hb, hf: 12 + 12 * c };
  };
  const eyelet = (c, k) => { const g = geo(c); return { x: cx + g.wn / 2 - 20 * (1 - c) - 6 + k * 9, y: g.yn + 9 }; };

  const placeRopes = () => {
    const e = eyelet(cs, 0.5), L = Lr0 + pulled;
    bead.x = bead.ox = e.x + 4; bead.y = bead.oy = e.y + L;
    strands.forEach((r, k) => { const ek = eyelet(cs, k); for (let i = 0; i <= ROPE; i++) { const t = i / ROPE; r.x[i] = r.ox[i] = ek.x + (bead.x - ek.x) * t; r.y[i] = r.oy[i] = ek.y + (bead.y - ek.y) * t; } });
    tails.forEach((r, k) => { for (let i = 0; i <= TAIL; i++) { r.x[i] = r.ox[i] = bead.x + (k ? 3 : -3); r.y[i] = r.oy[i] = bead.y + 10 + i * 7; } });
    seams.forEach((sm, k) => { const g = geo(cs), s = k ? 1 : -1; for (let i = 0; i < SEAM; i++) { const t = i / (SEAM - 1); sm.x[i] = sm.ox[i] = cx + s * (g.wn / 2 + (g.wb / 2 - g.wn / 2) * t); sm.y[i] = sm.oy[i] = g.yn + 6 + (g.Hb - 6) * t; } });
  };

  /* ---------- physics ---------- */
  const verlet = (r, n, g, damp) => { for (let i = 1; i <= n; i++) { const vx = (r.x[i] - r.ox[i]) * damp, vy = (r.y[i] - r.oy[i]) * damp; r.ox[i] = r.x[i]; r.oy[i] = r.y[i]; r.x[i] += vx; r.y[i] += vy + g * STEP * STEP; } };
  const link = (ax, ay, bx, by, L, wa) => { const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1e-4, k = (d - L) / d; return [dx * k * wa, dy * k * wa, dx * k * (1 - wa), dy * k * (1 - wa)]; };

  const step = () => {
    // cord: the auto hand pulls along the hanging direction; the lock only lets cord out
    if (auto) {
      const e = eyelet(cs, 0.5), want = auto.target;
      if (want > pulled) { const sp = 420 * Math.min(1, 0.25 + (want - pulled) / 60); hand = { x: e.x + 4, y: e.y + Lr0 + Math.min(want, pulled + sp * STEP) }; }
      else { auto = null; hand = null; }
    }
    if (hand) {
      const e = eyelet(cs, 0.5), d = Math.hypot(hand.x - e.x, hand.y - e.y);
      if (d > Lr0 + pulled) { pulled = Math.min(maxPull, d - Lr0); pv = 0; }
    }
    if (!locked) {
      pv += (-70 * pulled - 2 * 0.5 * Math.sqrt(70) * pv) * STEP; pulled += pv * STEP;
      if (pulled < 0) { pulled = 0; pv *= -0.3; }
      if (pulled <= lockAt + 0.5 && Math.abs(pv) < 40) { locked = true; pv = 0; }
    }
    const c = pulled / maxPull;
    csv += (150 * (c - cs) - 2 * 0.32 * Math.sqrt(150) * csv) * STEP; cs += csv * STEP;
    cs = clamp(cs, -0.04, 1.04);
    const g = geo(clamp(cs, 0, 1));

    // seams: inflated chains, pinned at neck corner and bottom corner
    seams.forEach((sm, k) => {
      const s = k ? 1 : -1;
      verlet(sm, SEAM - 1, 0, 0.95);
      const tx = cx + s * g.wn / 2, ty = g.yn + 6, bx = cx + s * g.wb / 2, by = g.yb;
      const chord = Math.hypot(bx - tx, by - ty), L = (chord / (SEAM - 1)) * (1.025 + 0.07 * clamp(cs, 0, 1));
      const press = 520 * (0.04 + 0.8 * clamp(cs, 0, 1));
      for (let i = 1; i < SEAM - 1; i++) { sm.x[i] += s * press * Math.sin(Math.PI * i / (SEAM - 1)) * STEP * STEP; }   // contents push hardest mid-height
      for (let it = 0; it < 6; it++) {
        sm.x[0] = tx; sm.y[0] = ty; sm.x[SEAM - 1] = bx; sm.y[SEAM - 1] = by;
        for (let i = 1; i < SEAM; i++) {
          const wa = i === 1 ? 0 : i === SEAM - 1 ? 1 : 0.5, r = link(sm.x[i - 1], sm.y[i - 1], sm.x[i], sm.y[i], L, wa);
          sm.x[i - 1] += r[0]; sm.y[i - 1] += r[1]; sm.x[i] -= r[2]; sm.y[i] -= r[3];
        }
        // linen has body: a Laplacian bending pass irons out zig-zags between neighbours
        for (let i = 1; i < SEAM - 1; i++) { sm.x[i] += ((sm.x[i - 1] + sm.x[i + 1]) / 2 - sm.x[i]) * 0.35; sm.y[i] += ((sm.y[i - 1] + sm.y[i + 1]) / 2 - sm.y[i]) * 0.35; }
      }
      sm.x[0] = tx; sm.y[0] = ty; sm.x[SEAM - 1] = bx; sm.y[SEAM - 1] = by;
    });

    // ropes
    const L = (Lr0 + pulled) / ROPE;
    strands.forEach((r) => verlet(r, ROPE, 1400, 0.982));
    tails.forEach((r) => verlet(r, TAIL, 1400, 0.975));
    const bvx = (bead.x - bead.ox) * 0.982, bvy = (bead.y - bead.oy) * 0.982;
    bead.ox = bead.x; bead.oy = bead.y; bead.x += bvx; bead.y += bvy + 1400 * STEP * STEP;
    for (let it = 0; it < 8; it++) {
      strands.forEach((r, k) => {
        const e = eyelet(clamp(cs, 0, 1), k); r.x[0] = e.x; r.y[0] = e.y;
        r.x[ROPE] = bead.x; r.y[ROPE] = bead.y;
        for (let i = 1; i <= ROPE; i++) {
          const wa = i === 1 ? 0 : 0.5, res = link(r.x[i - 1], r.y[i - 1], r.x[i], r.y[i], L, wa);
          // dist constraint only when taut (a cord can go slack)
          const d = Math.hypot(r.x[i] - r.x[i - 1], r.y[i] - r.y[i - 1]); if (d <= L) continue;
          r.x[i - 1] += res[0]; r.y[i - 1] += res[1];
          if (i === ROPE) { const wb = hand ? 0 : 0.75; bead.x -= res[2] * wb * 2; bead.y -= res[3] * wb * 2; r.x[i] = bead.x; r.y[i] = bead.y; }
          else { r.x[i] -= res[2]; r.y[i] -= res[3]; }
        }
      });
      if (hand) {
        // the hand holds the toggle, but can't take it further than the cord out of the channel
        const e = eyelet(clamp(cs, 0, 1), 0.5); let dx = hand.x - e.x, dy = hand.y - e.y; const d = Math.hypot(dx, dy) || 1, R = Lr0 + pulled + 2;
        if (d > R) { dx *= R / d; dy *= R / d; }
        bead.x = e.x + dx; bead.y = e.y + dy;
      }
      tails.forEach((r, k) => {
        r.x[0] = bead.x + (k ? 3 : -3); r.y[0] = bead.y + 9;
        for (let i = 1; i <= TAIL; i++) { const res = link(r.x[i - 1], r.y[i - 1], r.x[i], r.y[i], 7, i === 1 ? 0 : 0.5); r.x[i - 1] += res[0]; r.y[i - 1] += res[1]; r.x[i] -= res[2]; r.y[i] -= res[3]; }
      });
      // floor
      if (bead.y > H - 12) bead.y = H - 12;
    }
  };

  /* ---------- render ---------- */
  const mkWeave = () => {
    const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
    x.fillStyle = "#e8e2d2"; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 64; i += 2) { x.fillStyle = `rgba(90,80,60,${0.04 + 0.05 * Math.abs(Math.sin(i * 1.7))})`; x.fillRect(0, i, 64, 1); x.fillStyle = `rgba(255,255,255,${0.05 + 0.05 * Math.abs(Math.sin(i * 2.3))})`; x.fillRect(i, 0, 1, 64); }
    for (let k = 0; k < 90; k++) { x.fillStyle = `rgba(80,70,50,${0.08 + Math.random() * 0.1})`; x.fillRect(Math.random() * 64, Math.random() * 64, 1 + Math.random() * 3, 1); }
    return ctx.createPattern(c, "repeat");
  };
  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const c = clamp(cs, 0, 1), g = geo(c), [L, R] = seams, yn = g.yn;
    // floor shadow
    const sh = ctx.createRadialGradient(cx, g.yb + 4, 4, cx, g.yb + 4, g.wb * 0.52);
    sh.addColorStop(0, "rgba(0,0,0,.24)"); sh.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sh; ctx.save(); ctx.translate(cx, g.yb + 4); ctx.scale(1, 0.12); ctx.translate(-cx, -(g.yb + 4)); ctx.beginPath(); ctx.arc(cx, g.yb + 4, g.wb * 0.52, 0, Math.PI * 2); ctx.fill(); ctx.restore();

    // body
    ctx.beginPath(); ctx.moveTo(L.x[0], L.y[0]);
    for (let i = 1; i < SEAM; i++) ctx.lineTo(L.x[i], L.y[i]);
    ctx.quadraticCurveTo(cx, g.yb + 10 + 8 * c, R.x[SEAM - 1], R.y[SEAM - 1]);
    for (let i = SEAM - 2; i >= 0; i--) ctx.lineTo(R.x[i], R.y[i]);
    ctx.closePath();
    ctx.fillStyle = weave; ctx.fill();
    // round it: cylinder shading across, darker at the seams and toward the bottom
    let minx = Infinity, maxx = -Infinity; for (let i = 0; i < SEAM; i++) { minx = Math.min(minx, L.x[i]); maxx = Math.max(maxx, R.x[i]); }
    const cyl = ctx.createLinearGradient(minx, 0, maxx, 0);
    const e = 0.18 + 0.3 * c;
    cyl.addColorStop(0, `rgba(40,32,20,${e})`); cyl.addColorStop(0.3, "rgba(40,32,20,0)"); cyl.addColorStop(0.42, `rgba(255,255,255,${0.12 * c})`); cyl.addColorStop(0.7, "rgba(40,32,20,0)"); cyl.addColorStop(1, `rgba(40,32,20,${e + 0.06})`);
    ctx.fillStyle = cyl; ctx.fill();
    const vg = ctx.createLinearGradient(0, yn, 0, g.yb + 10); vg.addColorStop(0, "rgba(40,32,20,.10)"); vg.addColorStop(0.15, "rgba(40,32,20,0)"); vg.addColorStop(0.85, "rgba(40,32,20,0)"); vg.addColorStop(1, `rgba(40,32,20,${0.16 + 0.12 * c})`);
    ctx.fillStyle = vg; ctx.fill();
    ctx.strokeStyle = "rgba(60,50,32,.35)"; ctx.lineWidth = 1; ctx.stroke();
    // side seam stitching
    ctx.setLineDash([3, 3]); ctx.strokeStyle = "rgba(60,50,32,.3)";
    for (const sm of seams) { const s = sm === L ? 1 : -1; ctx.beginPath(); for (let i = 1; i < SEAM; i++) { const x = sm.x[i] + s * 7, y = sm.y[i]; i > 1 ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
    ctx.setLineDash([]);

    // channel gathers: accordion depth per panel from fabric length l0 vs gathered width d
    const l0 = Wo * 1.12 / (CH - 1), d = g.wn / (CH - 1), amp = 0.5 * Math.sqrt(Math.max(0, l0 * l0 - d * d)), kAmp = amp / (l0 * 0.5);
    const chx = (i) => cx - g.wn / 2 + i * d;
    // gathers running down into the body
    if (c > 0.02) {
      for (let i = 1; i < CH - 1; i += 2) {
        const x0 = chx(i), t = (x0 - cx) / (g.wn / 2 || 1), len = g.Hb * (0.25 + 0.4 * c) * (0.7 + 0.3 * Math.sin(i * 1.9));
        const x1 = cx + t * g.wb * 0.46, y1 = yn + 14 + len;
        const gr = ctx.createLinearGradient(x0, yn + 14, x1, y1); gr.addColorStop(0, `rgba(50,40,24,${0.28 * kAmp})`); gr.addColorStop(1, "rgba(50,40,24,0)");
        ctx.strokeStyle = gr; ctx.lineWidth = 1.2 + 2.6 * kAmp; ctx.beginPath(); ctx.moveTo(x0, yn + 14); ctx.quadraticCurveTo(x0 + (x1 - x0) * 0.2, (yn + y1) / 2, x1, y1); ctx.stroke();
        const hx = x0 + d * 0.9;
        const gl = ctx.createLinearGradient(hx, yn + 14, x1 + d, y1 * 0.9); gl.addColorStop(0, `rgba(255,255,255,${0.25 * kAmp})`); gl.addColorStop(1, "rgba(255,255,255,0)");
        ctx.strokeStyle = gl; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(hx, yn + 14); ctx.quadraticCurveTo(hx + (x1 - hx) * 0.2, (yn + y1) / 2, x1 + d * 0.6, y1 * 0.97); ctx.stroke();
      }
    }
    // frill head above the channel: fans out, facets alternate in and out
    const top = (i) => ({ x: cx + (chx(i) - cx) * (1 + 0.45 * c) + (i % 2 ? 1 : -1) * amp * 0.3, y: yn - g.hf + (i % 2 ? -1 : 1) * amp * 0.25 });
    for (let i = 0; i < CH - 1; i++) {
      const a = top(i), b = top(i + 1), k = (i % 2 ? 1 : -1) * kAmp;
      const base = 0.94 + 0.06 * k;
      ctx.fillStyle = `rgb(${(232 * base) | 0},${(226 * base) | 0},${(210 * base) | 0})`;
      ctx.beginPath(); ctx.moveTo(chx(i), yn + 1); ctx.lineTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(chx(i + 1), yn + 1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.7; ctx.stroke();
    }
    ctx.beginPath(); for (let i = 0; i < CH; i++) { const p = top(i); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }
    ctx.strokeStyle = "rgba(60,50,32,.4)"; ctx.lineWidth = 1; ctx.stroke();
    // channel band with stitching
    ctx.fillStyle = "rgba(60,50,32,.10)"; ctx.fillRect(cx - g.wn / 2, yn, g.wn, 16);
    for (let i = 0; i < CH - 1; i++) { const k = (i % 2 ? 1 : -1) * kAmp; ctx.fillStyle = k > 0 ? `rgba(255,255,255,${0.1 * k})` : `rgba(40,30,15,${-0.14 * k})`; ctx.fillRect(chx(i), yn, d + 0.5, 16); }
    ctx.setLineDash([3, 3]); ctx.strokeStyle = "rgba(60,50,32,.38)"; ctx.beginPath(); ctx.moveTo(cx - g.wn / 2 + 3, yn + 1.5); ctx.lineTo(cx + g.wn / 2 - 3, yn + 1.5); ctx.moveTo(cx - g.wn / 2 + 3, yn + 16); ctx.lineTo(cx + g.wn / 2 - 3, yn + 16); ctx.stroke(); ctx.setLineDash([]);
    // eyelets
    for (let k = 0; k < 2; k++) { const e = eyelet(c, k); ctx.fillStyle = "#3a3a33"; ctx.beginPath(); ctx.arc(e.x, e.y, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#11110f"; ctx.beginPath(); ctx.arc(e.x, e.y, 2, 0, Math.PI * 2); ctx.fill(); }

    // cords
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    const rope = (r, n) => { ctx.beginPath(); ctx.moveTo(r.x[0], r.y[0]); for (let i = 1; i < n; i++) { const mx = (r.x[i] + r.x[i + 1]) / 2, my = (r.y[i] + r.y[i + 1]) / 2; ctx.quadraticCurveTo(r.x[i], r.y[i], mx, my); } ctx.lineTo(r.x[n], r.y[n]); };
    for (const [r, n] of [[strands[0], ROPE], [strands[1], ROPE], [tails[0], TAIL], [tails[1], TAIL]]) {
      rope(r, n); ctx.strokeStyle = "#1d1d1a"; ctx.lineWidth = 3.2; ctx.stroke();
      rope(r, n); ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.lineWidth = 1; ctx.stroke();
    }
    for (const r of tails) { ctx.fillStyle = "#1d1d1a"; ctx.beginPath(); ctx.arc(r.x[TAIL], r.y[TAIL], 4, 0, Math.PI * 2); ctx.fill(); }
    // the cord lock: lime barrel, spring cap
    const sv = strands[0], ang = Math.atan2(bead.x - sv.x[ROPE - 2], -(bead.y - sv.y[ROPE - 2])) * -1;
    ctx.save(); ctx.translate(bead.x, bead.y); ctx.rotate(clamp(ang, -0.8, 0.8));
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.roundRect(-8, -9, 18, 26, 7); ctx.fill();
    ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.roundRect(-9, -12, 18, 24, 7); ctx.fill();
    ctx.fillStyle = "rgba(23,23,20,.22)"; ctx.fillRect(-9, -2, 18, 1.5);
    ctx.fillStyle = "#171714"; ctx.beginPath(); ctx.arc(0, 4.5, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = locked ? "#2a2a24" : "#6f6d64"; ctx.beginPath(); ctx.roundRect(-5, -16 + (locked ? 0 : 3), 10, 6, 2); ctx.fill();
    ctx.restore();

    // DOM: list rides on the bag face and is tucked away as it cinches; tag sits on the closed pouch
    const sx = (g.wn * 0.45 + g.wb * 0.55) / Wo; list.style.transformOrigin = `${(Wo / 2 - 30).toFixed(1)}px 0`; const _u = 0, sy = g.Hb / Ho;
    list.style.transform = `translate(${(cx - Wo / 2 + 30).toFixed(1)}px, ${(yn + 26).toFixed(1)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    list.style.width = Wo - 96 + "px";
    list.style.opacity = String(clamp(1 - c * 1.9, 0, 1));
    list.style.filter = c > 0.05 ? `blur(${(c * 4).toFixed(2)}px)` : "";
    list.style.visibility = c > 0.55 ? "hidden" : "";
    tag.style.transform = `translate(-50%, -50%) translate(${cx.toFixed(1)}px, ${(yn + g.Hb * 0.56).toFixed(1)}px) rotate(${(-3 + csv * 0.01).toFixed(2)}deg)`;
    tag.style.opacity = String(clamp((c - 0.62) / 0.3, 0, 1));
    btn.style.transform = `translate(${bead.x.toFixed(1)}px, ${bead.y.toFixed(1)}px)`;
  };

  const syncUI = () => {
    const c = pulled / maxPull, closed = c > 0.6;
    btn.setAttribute("aria-expanded", String(!closed));
    readout.textContent = c < 0.03 ? `open · ${nItems} items` : closed ? `cinched · ${nItems} packed` : `cinching · ${Math.round(c * 100)}%`;
    if (closed && !closedSaid) { closedSaid = true; say(`Bag cinched. ${nItems} items packed.`); }
    if (c < 0.1 && closedSaid) { closedSaid = false; say(`Bag open. ${nItems} items.`); }
    list.setAttribute("aria-hidden", String(closed));
  };

  /* ---------- loop ---------- */
  const energy = () => {
    let e = Math.abs(pv) + Math.abs(csv) * 40 + Math.abs(pulled / maxPull - cs) * 400 + (hand || auto || !locked ? 100 : 0);
    const add = (r, n) => { for (let i = 0; i <= n; i++) e += Math.abs(r.x[i] - r.ox[i]) + Math.abs(r.y[i] - r.oy[i]); };
    strands.forEach((r) => add(r, ROPE)); tails.forEach((r) => add(r, TAIL)); seams.forEach((r) => add(r, SEAM - 1));
    e += Math.abs(bead.x - bead.ox) + Math.abs(bead.y - bead.oy);
    return e;
  };
  const settle = (n) => { for (let i = 0; i < n; i++) step(); };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (RM) { if (auto) { pulled = Math.min(maxPull, auto.target); auto = null; hand = null; } if (!locked) { pulled = lockAt; locked = true; pv = 0; } cs = pulled / maxPull; csv = 0; settle(1); if (!hand) placeRopes(); }
    else { acc += dt; let n = 0; while (acc >= STEP && n < 8) { step(); acc -= STEP; n++; } if (n === 8) acc = 0; }
    draw(); syncUI();
    quiet = energy() > 0.3 ? 0 : quiet + 1;
    if (quiet < 12 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  const squeeze = (to = 0) => { locked = false; lockAt = Math.max(0, to); auto = null; hand = null; kick(); };
  const pullTo = (v) => { auto = { target: clamp(v, 0, maxPull) }; kick(); };
  const toggle = () => { if (pulled / maxPull > 0.5) squeeze(0); else pullTo(maxPull); };

  /* ---------- input ---------- */
  const local = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  let drag = null;
  on(btn, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); btn.focus({ preventScroll: true });
    const p = local(e);
    drag = { id: e.pointerId, sx: p.x, sy: p.y, ox: bead.x - p.x, oy: bead.y - p.y, moved: 0 };
    auto = null; hand = { x: bead.x, y: bead.y };
    try { btn.setPointerCapture(e.pointerId); } catch {}
    btn.classList.add("is-drag"); kick();
  });
  on(btn, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = local(e);
    drag.moved = Math.max(drag.moved, Math.hypot(p.x - drag.sx, p.y - drag.sy));
    hand = { x: clamp(p.x + drag.ox, 8, W - 8), y: clamp(p.y + drag.oy, 8, H - 12) };
    if (RM) { const e2 = eyelet(pulled / maxPull, 0.5), d = Math.hypot(hand.x - e2.x, hand.y - e2.y); if (d > Lr0 + pulled) pulled = Math.min(maxPull, d - Lr0); }
    kick();
  });
  const up = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const tap = drag.moved < 5;
    try { btn.releasePointerCapture(drag.id); } catch {}
    drag = null; hand = null; btn.classList.remove("is-drag");
    if (tap) toggle();
    kick();
  };
  on(btn, "pointerup", up); on(btn, "pointercancel", up); on(btn, "lostpointercapture", up);
  on(btn, "click", (e) => { if (e.detail === 0) toggle(); });   // keyboard / AT activation
  on(btn, "keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); pullTo(pulled + maxPull * 0.25); }
    else if (e.key === "ArrowUp") { e.preventDefault(); squeeze(pulled - maxPull * 0.25); }
    else if (e.key === "End") { e.preventDefault(); pullTo(maxPull); }
    else if (e.key === "Home") { e.preventDefault(); squeeze(0); }
  });

  /* ---------- layout + lifecycle ---------- */
  const layout = () => {
    if (!stage.getBoundingClientRect().width) return;
    const c = pulled / maxPull;
    W = stage.clientWidth; H = stage.clientHeight; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.ceil(W * dpr); canvas.height = Math.ceil(H * dpr);
    cx = W / 2; Wo = Math.min(W - 28, 520); Y0 = 40; Ho = Math.min(H - Y0 - 60, 290);
    Lr0 = 74; maxPull = Math.min(150, H - Y0 - Lr0 - 70);
    pulled = c * maxPull;
    if (!weave) weave = mkWeave();
    placeRopes(); settle(RM ? 1 : 60); draw(); syncUI(); kick();
  };
  const ro = new ResizeObserver(layout); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  layout();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    if (drag) { try { btn.releasePointerCapture(drag.id); } catch {} }
  };
}
