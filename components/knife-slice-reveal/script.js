import { clamp, reduced } from "../../js/core.js";

// Knife Slice Reveal — a stepper you advance by sawing a slice off a loaf (oblique view, depth drawn up-right).
// The loaf and each slice are convex prisms (a domed cross-section extruded along x) drawn face by face with a
// visibility test against the projection direction, so the freshly cut crumb face shows as the loaf gets shorter.
// A bread knife cuts on the stroke, not the push: cut depth grows with stroke length along the blade, slower through
// the top crust. When the blade reaches the board the slice is free and topples as a rigid body about its bottom
// edge (θ'' = g·(z_c·sin θ − ½w·cos θ)/k², with a small wedge push from the blade), lands on its crumb face with a
// damped bounce, and shoves the plated slices along the board (Coulomb friction). The course is printed on the crumb.

const DW = 540, DH = 300, YB = 236, DEP = 104, KX = 0.36, KY = 0.42, HC = 120, HS = 74, W = 44, HEEL = 30, XL = 46;
const G = 5200;

export default function mount(root) {
  const host = root.querySelector(".ma-knife-slice-reveal");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-ks-stage]"), cv = q("[data-ks-canvas]"), g = cv.getContext("2d");
  const panel = q("[data-ks-panel]"), pnum = q("[data-ks-pnum]"), pname = q("[data-ks-pname]"), pdesc = q("[data-ks-pdesc]"), pmeta = q("[data-ks-pmeta]");
  const autoBtn = q("[data-ks-auto]"), readout = q("[data-ks-readout]"), live = q("[data-ks-live]");
  const items = [...host.querySelectorAll("[data-ks-list] li")];
  const N = items.length;
  const RM = reduced();
  const uid = "ks" + Math.random().toString(36).slice(2, 8);
  live.id = uid + "-live"; cv.setAttribute("aria-describedby", live.id); panel.removeAttribute("aria-live");
  const initPanel = { num: pnum.textContent, name: pname.textContent, desc: pdesc.textContent, meta: pmeta.textContent };
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const rng = (() => { let s = 31337; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

  // domed cross-section in (d, z), counter-clockwise
  const SEC = [[0, 0], [DEP, 0]];
  for (let k = 0; k <= 14; k++) { const t = k / 14, d = DEP - t * DEP; const z = HS + (HC - HS) * Math.pow(Math.sin(Math.PI * t), 0.75); SEC.push([d + (k === 0 ? 0 : 0), k === 0 || k === 14 ? HS : z]); }
  const ztop = (d) => (d <= 0 || d >= DEP ? HS : HS + (HC - HS) * Math.pow(Math.sin(Math.PI * (d / DEP)), 0.75));
  const holes = Array.from({ length: 34 }, () => { const d = 6 + rng() * (DEP - 12), z = 6 + rng() * (ztop(d) - 14); return { d, z, r: 0.8 + rng() * 2.4 }; });

  const S = { cut: 0, depth: 0, saw: 0, sawV: 0, hand: null, lastP: null, auto: false, autoT: 0, falling: null, plated: [], crumbs: [], knifeX: 0, knifeXV: 0, lift: 1, t: 0 };
  const cutX = (k) => XL + HEEL + (N - 1 - k) * W;       // the k-th cut frees the slice to its right
  const rightEnd = () => XL + HEEL + (N - S.cut) * W;

  let Wc = 600, Hc = 300, dpr = 1, sc = 1, ox = 0, oy = 0, light = false;
  const layout = () => {
    const r = stage.getBoundingClientRect(); Wc = Math.max(240, r.width); Hc = Math.max(160, r.height);
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(Wc * dpr); cv.height = Math.round(Hc * dpr);
    sc = Math.min(Wc / DW, Hc / DH); ox = (Wc - DW * sc) / 2; oy = (Hc - DH * sc) / 2;
    light = document.documentElement.dataset.theme === "light"; draw();
  };

  /* ---------- projection + prisms ---------- */
  const P = (x, d, z) => [x + KX * d, YB - z - KY * d];
  const vis = (nx, nd, nz) => -KX * nx + nd - KY * nz < 0;   // dot with the projection direction (−KX, 1, −KY)
  // prism x∈[xa,xb], rotated by φ about the pivot line (x = xp, z = 0), shifted by dx along the board, lifted by lz
  const prism = (xa, xb, xp, phi, dx, lz, capL, capR, label) => {
    const c = Math.cos(phi), s = Math.sin(phi);
    const T = (x, d, z) => { const u = x - xp; return P(xp + u * c + z * s + dx, d, -u * s + z * c + lz); };
    const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
    const crust = (shade) => { const l = clamp(shade, 0, 1); return `rgb(${Math.round(118 + 92 * l)},${Math.round(66 + 70 * l)},${Math.round(28 + 40 * l)})`; };
    // side strips (crust)
    for (let i = 0; i < SEC.length; i++) {
      const [d0, z0] = SEC[i], [d1, z1] = SEC[(i + 1) % SEC.length];
      const ed = d1 - d0, ez = z1 - z0, L = Math.hypot(ed, ez) || 1, nd = ez / L, nz0 = -ed / L;
      const nx = nz0 * s, nz = nz0 * c;
      if (!vis(nx, nd, nz)) continue;
      poly([T(xa, d0, z0), T(xb, d0, z0), T(xb, d1, z1), T(xa, d1, z1)]);
      const sh = 0.35 + 0.55 * Math.max(0, nz) - 0.25 * Math.max(0, -nd) + 0.15 * nx;
      g.fillStyle = crust(sh); g.fill(); g.strokeStyle = crust(sh); g.lineWidth = 0.6; g.stroke();
    }
    // caps (crumb if cut, crust if the end of the loaf)
    const cap = (x, nsign, kind) => {
      const nx = nsign * c, nz = -nsign * s;
      if (!vis(nx, 0, nz)) return;
      poly(SEC.map(([d, z]) => T(x, d, z)));
      if (kind === "crumb") {
        const lit = clamp(0.75 + 0.25 * nz, 0, 1);
        g.fillStyle = `rgb(${Math.round(236 * lit)},${Math.round(216 * lit)},${Math.round(176 * lit)})`; g.fill();
        g.strokeStyle = crust(0.45); g.lineWidth = 2.6; g.stroke();
        g.fillStyle = `rgba(150,112,60,${0.35 * lit})`;
        for (const h of holes) { const [hx, hy] = T(x, h.d, h.z); g.beginPath(); g.ellipse(hx, hy, h.r * (0.5 + 0.5 * Math.abs(nz)), h.r * 0.7, 0, 0, Math.PI * 2); g.fill(); }
        if (label && nz > 0.92) {   // printed on the crumb, lying on the board
          const [ox0, oy0] = T(x, 0, 0); const a = clamp((nz - 0.92) / 0.08, 0, 1);
          g.save(); g.setTransform(dpr * sc, 0, -dpr * sc * KX, dpr * sc * KY, dpr * (ox + ox0 * sc), dpr * (oy + oy0 * sc));
          // local: tx along the slice's length (was z), ty toward the viewer (−d)
          g.globalAlpha = a; g.fillStyle = "rgba(60,36,14,.85)"; g.textBaseline = "alphabetic";
          g.font = `500 11px ui-monospace, "Geist Mono", monospace`; g.fillText(label.num, 12, -DEP + 30);
          g.font = `italic 600 15px Fraunces, Georgia, serif`; g.fillText(label.name, 12, -DEP + 56, HC * 0.62);
          g.fillStyle = "#d0ff41"; g.fillRect(12, -DEP + 66, 26, 4);
          g.restore();
        }
      } else { poly(SEC.map(([d, z]) => T(x, d, z))); g.fillStyle = crust(0.5); g.fill(); }
    };
    cap(xa, -1, capL); cap(xb, 1, capR);
  };

  /* ---------- simulation ---------- */
  const say = (m) => { live.textContent = m; };
  const comK2 = () => { const zc = HC * 0.46; return { zc, k2: (W * W + (2 * zc) ** 2) / 3 }; };
  const release = () => {
    const k = S.cut, xa = cutX(k), xb = xa + W, { zc, k2 } = comK2();
    const r = Math.hypot(W / 2, zc), w0 = 1.3 * Math.sqrt((2 * G * (r - zc)) / k2);
    S.falling = { k, xa, xb, phi: 0, w: w0, bounces: 0, dx: 0 };
    S.cut += 1; S.depth = 0; S.auto = false;
    say(`Slice ${k + 1} is through.`);
  };
  const land = (f) => {
    // shove the plated slices along so the new one has room; each then slides on friction to its place
    for (const p of S.plated) p.target = DW + 60 - p.xb;   // the previous course is served: slid off the board's end
    S.plated.push({ k: f.k, xa: f.xa, xb: f.xb, dx: 0, v: 0, target: 0 });
    reveal(f.k);
  };
  const physics = (dt) => {
    S.t += dt;
    const xc = S.cut < N ? cutX(S.cut) : cutX(N - 1);
    S.knifeXV += (220 * (xc - S.knifeX) - 26 * S.knifeXV) * dt; S.knifeX += S.knifeXV * dt;
    const liftT = S.cut >= N ? 1 : S.hand !== null || S.auto || S.depth > 0 ? 0 : 0.35;
    S.lift += (liftT - S.lift) * (1 - Math.exp(-dt * 7));
    // sawing: auto strokes or the hand's motion along the blade
    let stroke = 0;
    if (S.auto && S.cut < N) { S.autoT += dt; const s = Math.sin(S.autoT * 9) * 34; stroke = Math.abs(s - S.saw); S.saw = s; }
    else if (S.hand !== null) { const s = clamp(S.hand, -46, 46); stroke = Math.abs(s - S.saw); S.saw += (s - S.saw); }
    else { S.sawV += (-90 * S.saw - 14 * S.sawV) * dt; S.saw += S.sawV * dt; }
    if (stroke > 0 && S.cut < N) {
      const inCrust = S.depth < (HC - HS) * 0.3 + 10;
      const before = S.depth; S.depth = Math.min(HC, S.depth + stroke * (inCrust ? 0.16 : 0.42));
      if (S.crumbs.length < 70 && rng() < stroke * 0.12) {
        const d = rng() * DEP, z = Math.min(ztop(d), HC - S.depth + 4);
        S.crumbs.push({ x: xc + (rng() - 0.5) * 6, d: d, z, vx: (rng() - 0.3) * 60, vz: 30 + rng() * 50, r: 0.6 + rng() * 1.3, rest: false });
      }
      if (before < HC && S.depth >= HC) release();
    }
    // the free slice topples about its bottom edge, lands on its face, bounces
    const f = S.falling;
    if (f) {
      const { zc, k2 } = comK2();
      const a = (G * (zc * Math.sin(f.phi) - (W / 2) * Math.cos(f.phi))) / k2;
      f.w += a * dt; f.phi += f.w * dt;
      if (f.phi < 0) { f.phi = 0; f.w = Math.max(0, f.w); }
      if (f.phi >= Math.PI / 2) {
        f.phi = Math.PI / 2;
        if (f.w > 0.8 && f.bounces < 3) { f.w = -f.w * 0.28; f.bounces++; }
        else { S.falling = null; land(f); }
      }
    }
    for (const p of S.plated) {   // Coulomb friction slide toward where the shove leaves it
      const d = p.target - p.dx; p.v += (d * 60 - p.v * 6) * dt; const fr = 120 * dt; p.v = Math.abs(p.v) < fr ? 0 : p.v - Math.sign(p.v) * fr; p.dx += p.v * dt;
      if (Math.abs(d) < 0.3 && Math.abs(p.v) < 2) { p.dx = p.target; p.v = 0; }
    }
    S.plated = S.plated.filter((p) => p.xb + p.dx < DW + 40);
    for (const c of S.crumbs) {
      if (c.rest) continue;
      c.vz -= G * 0.6 * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.vx *= 1 - dt * 1.5;
      if (c.z <= 0) { c.z = 0; if (Math.abs(c.vz) > 40) { c.vz = -c.vz * 0.3; c.vx *= 0.6; } else c.rest = true; }
    }
  };
  const moving = () => S.hand !== null || S.auto || S.falling || S.plated.some((p) => p.v || p.dx !== p.target) || S.crumbs.some((c) => !c.rest) ||
    Math.abs(S.knifeXV) > 0.1 || Math.abs(S.sawV) > 0.2 || Math.abs(S.saw) > 0.3 && S.hand === null && !S.auto || Math.abs(S.lift - (S.cut >= N ? 1 : S.depth > 0 ? 0 : 0.35)) > 0.004;

  /* ---------- drawing ---------- */
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, Wc, Hc);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
    g.lineJoin = "round";
    // board
    const bx0 = 18, bx1 = DW - 64, bd0 = -34, bd1 = DEP + 18, th = 12;
    const wood = light ? ["#e2cba4", "#cfb184", "#b8956a"] : ["#3a3128", "#2c251e", "#221d18"];
    const quad = (pts, fill) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); };
    g.fillStyle = light ? "rgba(60,40,10,.12)" : "rgba(0,0,0,.45)"; g.beginPath(); g.ellipse((bx0 + bx1) / 2, YB + 26, (bx1 - bx0) * 0.55, 14, 0, 0, Math.PI * 2); g.fill();
    quad([P(bx0, bd0, 0), P(bx1, bd0, 0), P(bx1, bd1, 0), P(bx0, bd1, 0)], wood[0]);
    quad([P(bx0, bd0, 0), P(bx1, bd0, 0), P(bx1, bd0, -th), P(bx0, bd0, -th)], wood[1]);
    quad([P(bx1, bd0, 0), P(bx1, bd1, 0), P(bx1, bd1, -th), P(bx1, bd0, -th)], wood[2]);
    g.strokeStyle = light ? "rgba(120,80,30,.16)" : "rgba(255,240,220,.05)"; g.lineWidth = 1;
    for (let k = 1; k < 7; k++) { const d = bd0 + (bd1 - bd0) * k / 7; g.beginPath(); const [a1, b1] = P(bx0 + 6, d, 0), [a2, b2] = P(bx1 - 6, d + Math.sin(k) * 4, 0); g.moveTo(a1, b1); g.lineTo(a2, b2); g.stroke(); }
    for (const c of S.crumbs) if (c.rest) { const [x, y] = P(c.x, c.d - 40, c.z); g.fillStyle = "#c79a5e"; g.beginPath(); g.arc(x, y, c.r, 0, Math.PI * 2); g.fill(); }
    // plated slices (oldest first), then the loaf, the falling slice, the knife
    for (const p of S.plated) { const it = items[p.k]; g.globalAlpha = clamp(1 - (p.xb + p.dx + HC * 0.6 - (DW - 64)) / 50, 0, 1); prism(p.xa, p.xb, p.xb, Math.PI / 2, p.dx, 0, "crumb", "crumb", { num: `0${p.k + 1} / 0${N}`, name: it.dataset.name }); g.globalAlpha = 1; }
    const xr = rightEnd();
    prism(XL, xr, XL, 0, 0, 0, "crust", S.cut === 0 ? "crumb" : "crumb");
    // left heel rounding: a soft crust cap over the left end
    if (S.falling) { const f = S.falling; prism(f.xa, f.xb, f.xb, f.phi, 0, 0, "crumb", "crumb", f.phi > 1.45 ? { num: `0${f.k + 1} / 0${N}`, name: items[f.k].dataset.name } : null); }
    // the slit on the loaf so far
    if (S.depth > 0 && S.cut < N) {
      const xc = cutX(S.cut), ze = HC - S.depth;
      g.strokeStyle = "rgba(40,22,8,.75)"; g.lineWidth = 1.4; g.beginPath(); let started = false;
      for (let d = DEP; d >= 0; d -= 4) { if (ztop(d) <= ze) { started = false; continue; } const [x, y] = P(xc, d, ztop(d)); started ? g.lineTo(x, y) : g.moveTo(x, y); started = true; }
      if (ze < HS) { const [x1, y1] = P(xc, 0, HS), [x2, y2] = P(xc, 0, Math.max(0, ze)); g.moveTo(x1, y1); g.lineTo(x2, y2); }
      g.stroke();
    }
    for (const c of S.crumbs) if (!c.rest) { const [x, y] = P(c.x, c.d - 40, c.z); g.fillStyle = "#d9b47e"; g.beginPath(); g.arc(x, y, c.r, 0, Math.PI * 2); g.fill(); }
    drawKnife();
    readout.textContent = S.cut >= N ? `all served · ${N} / ${N}` : S.depth > 0 ? `cutting · ${Math.round((S.depth / HC) * 100)}% through` : `loaf · ${S.cut} / ${N}`;
  };
  const drawKnife = () => {
    const xc = S.knifeX, ze = HC - S.depth + S.lift * 46, s = S.saw, BH = 26;
    const d0 = -58 + s, d1 = DEP + 40 + s;
    const steel = light ? ["#e8e8e4", "#b9b9b3"] : ["#d8d8d2", "#8e8e88"];
    // blade: drawn in thin strips along d so the part inside the loaf stays hidden behind the crust
    for (let d = d0; d < d1; d += 3) {
      const inside = d > 0 && d < DEP && S.cut < N && xc < rightEnd() + 0.5;
      const zlo = inside ? Math.max(ze, ztop(d)) : ze, zhi = ze + BH - (d > d1 - 16 ? (d - (d1 - 16)) * 1.2 : 0);
      if (zhi <= zlo) continue;
      const [x1, y1] = P(xc, d, zlo), [x2, y2] = P(xc, d + 3.4, zlo), [x3, y3] = P(xc, d + 3.4, zhi), [x4, y4] = P(xc, d, zhi);
      const gr = g.createLinearGradient(x1, y1, x4, y4); gr.addColorStop(0, steel[1]); gr.addColorStop(1, steel[0]);
      g.fillStyle = gr; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.lineTo(x4, y4); g.closePath(); g.fill();
      if (!inside && Math.round(d) % 6 < 3) { g.fillStyle = steel[1]; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo((x1 + x2) / 2, (y1 + y2) / 2 + 2); g.fill(); }
    }
    // spine highlight + handle toward the viewer
    const [sx1, sy1] = P(xc, d0, ze + BH), [sx2, sy2] = P(xc, d1 - 16, ze + BH);
    g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1; g.beginPath(); g.moveTo(sx1, sy1); g.lineTo(sx2, sy2); g.stroke();
    const hz0 = ze + 4, hz1 = ze + BH + 2, hd0 = d0 - 62, hd1 = d0;
    const pts = [P(xc - 3, hd0, hz0 + 2), P(xc - 3, hd1, hz0), P(xc - 3, hd1, hz1), P(xc - 3, hd0, hz1 - 2)];
    g.fillStyle = "#2a2622"; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
    g.fillStyle = "#d0ff41"; const [rx, ry] = P(xc - 3, hd0 + 14, (hz0 + hz1) / 2); g.beginPath(); g.arc(rx, ry, 2.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#9a958a"; for (const dd of [hd1 - 12, hd1 - 30]) { const [x, y] = P(xc - 3, dd, (hz0 + hz1) / 2); g.beginPath(); g.arc(x, y, 1.5, 0, Math.PI * 2); g.fill(); }
  };

  /* ---------- reveal ---------- */
  const reveal = (k) => {
    const it = items[k];
    items.forEach((li, i) => { li.classList.toggle("is-cut", i <= k); li.classList.toggle("is-now", i === k); });
    it.querySelector("b").textContent = it.dataset.name;
    pnum.textContent = `0${k + 1} / 0${N}`; pname.textContent = it.dataset.name; pdesc.textContent = it.dataset.desc; pmeta.textContent = it.dataset.meta;
    panel.classList.remove("is-in"); void panel.offsetWidth; panel.classList.add("is-in");
    say(`Course ${k + 1} of ${N}: ${it.dataset.name}. ${it.dataset.desc}`);
    if (k === N - 1) { autoBtn.textContent = "Bake another"; cv.setAttribute("aria-label", "All courses served. Press Enter to bake another loaf."); }
  };
  const resetLoaf = () => {
    S.cut = 0; S.depth = 0; S.falling = null; S.plated = []; S.crumbs = []; S.lift = 1;
    items.forEach((li) => { li.classList.remove("is-cut", "is-now"); li.querySelector("b").textContent = "—"; });
    pnum.textContent = initPanel.num; pname.textContent = initPanel.name; pdesc.textContent = initPanel.desc; pmeta.textContent = initPanel.meta; panel.classList.remove("is-in");
    autoBtn.textContent = "Slice it"; cv.setAttribute("aria-label", "Cut the next slice. Drag back and forth on the loaf to saw, or press Enter to slice.");
    say("A fresh loaf.");
  };

  /* ---------- loop ---------- */
  let raf = 0, last = 0, visible = false, dead = false;
  const frame = (now) => {
    raf = 0; if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.04, (now - (last || now)) / 1000); last = now;
    const n = Math.ceil(dt / (1 / 240)); for (let i = 0; i < n; i++) physics(dt / n);
    draw(); if (moving()) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (dead || !visible || document.hidden) return; if (RM) { draw(); return; } if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  const sliceNext = () => {
    if (S.cut >= N && !S.falling) { resetLoaf(); S.knifeX = cutX(0); draw(); kick(); return; }
    if (S.falling || S.cut >= N) return;
    if (RM) {   // reduced motion: no sawing or toppling, the slice is simply plated
      const k = S.cut; S.cut += 1; S.depth = 0; S.lift = 0.35; S.knifeX = cutX(Math.min(S.cut, N - 1));
      S.plated = [];
      S.plated.push({ k, xa: cutX(k), xb: cutX(k) + W, dx: 0, v: 0, target: 0 }); reveal(k); draw(); return;
    }
    S.auto = true; S.autoT = 0; say("Sawing…"); kick();
  };
  on(autoBtn, "click", sliceNext);
  on(cv, "keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sliceNext(); }
    else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !RM && S.cut < N && !S.falling) {   // one stroke per press
      e.preventDefault(); S.hand = null; const before = S.depth; S.depth = Math.min(HC, S.depth + 13); S.sawV += e.key === "ArrowLeft" ? -160 : 160;
      if (before < HC && S.depth >= HC) release(); else if (Math.round(S.depth / HC * 4) !== Math.round(before / HC * 4)) say(`${Math.round(S.depth / HC * 100)}% through.`);
      kick();
    }
  });
  const local = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left - ox) / sc, (e.clientY - r.top - oy) / sc]; };
  let pid = null, base = 0, p0 = null;
  on(cv, "pointerdown", (e) => {
    if (S.cut >= N || S.falling || RM) { if (RM && S.cut < N) sliceNext(); return; }
    pid = e.pointerId; p0 = local(e); base = S.saw; S.hand = S.saw; S.auto = false; cv.setPointerCapture?.(e.pointerId); kick();
  });
  on(cv, "pointermove", (e) => {
    if (pid !== e.pointerId) return;
    const [x, y] = local(e), dx = x - p0[0], dy = y - p0[1];
    // project the drag on the blade direction (depth axis, drawn up-right) plus plain horizontal sawing
    const along = (dx * KX - dy * KY) / Math.hypot(KX, KY) + dx * 0.6;
    S.hand = base + along * 0.8;
    if (Math.abs(S.hand) > 46) { base -= Math.sign(S.hand) * (Math.abs(S.hand) - 46) / 0.8; S.hand = Math.sign(S.hand) * 46; }
  });
  const up = (e) => { if (pid !== e.pointerId) return; pid = null; S.hand = null; if (S.depth > 0 && S.cut < N) say(`${Math.round(S.depth / HC * 100)}% through.`); kick(); };
  on(cv, "pointerup", up); on(cv, "pointercancel", up);

  const ro = new ResizeObserver(layout); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); }); io.observe(stage);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  const mo = new MutationObserver(layout); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  S.knifeX = cutX(0); S.lift = 0.35;
  layout();
  host.knifeSlice = { next: sliceNext, reset: () => { resetLoaf(); draw(); }, cut: () => S.cut };

  return () => {
    dead = true; stop(); offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); mo.disconnect();
    resetLoaf(); live.textContent = ""; delete host.knifeSlice;
  };
}
