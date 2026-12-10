import { clamp, reduced } from "../../js/core.js";

// Jenga Stack Delete — bulk delete as a block tower.
// Each layer has a sideways offset u_k joined to the layer below by a contact spring whose stiffness scales with how
// much of that layer is still there (KS · support), so a gutted layer is a soft joint. Pulling a block is resisted by
// friction that grows with the load above it; the pull speed × load shoves the layers (YANK) and they sway, damped.
// The stack stands only while, at every interface j, the centre of mass of everything above lies over the span of the
// blocks left in layer j. When it doesn't, the part above tips as one rigid body about that edge
// (φ'' = (g/r)·sin(φ₀ + |φ|)), then breaks into free blocks (gravity, floor restitution, settling onto a face).

const LAYERS = 6, PER = 3, G = 2400, SUB = 1 / 240, KS = 520, DAMP = 3.2, YANK = 0.35;
const FILES = [
  ["IMG_0001.heic", 3.8], ["IMG_0002.heic", 4.2], ["IMG_0007.heic", 3.1],
  ["dog_blur.jpg", 2.4], ["screenshot 14", 0.9], ["IMG_0412.heic", 4.1],
  ["boarding_pass", 0.3], ["clip_0233.mov", 48.2], ["receipt_2.png", 0.6],
  ["meme_final.gif", 6.7], ["IMG_0899.heic", 3.9], ["duplicate (2)", 4.0],
  ["whiteboard.jpg", 2.2], ["sunset_07.heic", 4.4], ["sunset_08.heic", 4.4],
  ["pano_fail.jpg", 11.3], ["qr_wifi.png", 0.2], ["test_shot.heic", 3.5],
];

export default function mount(root) {
  const host = root.querySelector(".ma-jenga-stack-delete");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-js-stage]"), tower = q("[data-js-tower]"), live = q("[data-js-live]"), metaEl = q("[data-js-meta]");
  const countEl = q("[data-js-count]"), sizeEl = q("[data-js-size]"), stabEl = q("[data-js-stab]"), commitBtn = q("[data-js-commit]"), undoBtn = q("[data-js-undo]");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };

  /* ---------- geometry ---------- */
  let bw = 84, bh = 34, SW = 380;
  const measure = () => {
    const r = stage.getBoundingClientRect(); SW = r.width || 380;
    bw = clamp(Math.floor((SW - 40) / 3.4), 66, 92); bh = Math.round(bw * 0.46);
    host.style.setProperty("--bw", bw + "px"); host.style.setProperty("--bh", bh + "px");
  };

  /* ---------- blocks ---------- */
  const blocks = FILES.slice(0, LAYERS * PER).map(([name, mb], i) => {
    const k = Math.floor(i / PER), b = i % PER;
    const el = document.createElement("button"); el.type = "button"; el.className = "js-block"; el.tabIndex = i === 1 ? 0 : -1;
    const t = document.createElement("b"); t.textContent = name; const s = document.createElement("small"); s.textContent = mb >= 10 ? `${mb.toFixed(0)} MB` : `${mb.toFixed(1)} MB`;
    el.append(t, s); tower.append(el);
    return { i, k, b, name, mb, el, state: "in", z: 0, zt: 0, zv: 0, x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, auto: null };
  });
  const homeX = (bl) => (bl.b - 1) * bw;
  const homeY = (bl) => bl.k * bh + bh / 2;
  const present = (bl) => bl.state === "in" || bl.state === "pull";
  const supports = (bl) => present(bl) && bl.z < 0.6;

  /* ---------- tower state ---------- */
  const u = new Float64Array(LAYERS), v = new Float64Array(LAYERS);
  let fallT = 0, mode = "stand", group = null, raf = 0, last = 0, acc = 0, visible = true, still = 0, minMargin = 1, settleT = 0, rebuild = null;
  const load = (bl) => blocks.filter((o) => o.k > bl.k && present(o)).length;

  const analyse = (without) => {
    // returns the lowest failing interface (or -1) and the smallest margin in px
    let fail = -1, side = 0, margin = Infinity;
    for (let j = 0; j < LAYERS - 1; j++) {
      const above = blocks.filter((o) => o.k > j && present(o) && o !== without);
      if (!above.length) break;
      const sup = blocks.filter((o) => o.k === j && supports(o) && o !== without);
      const com = above.reduce((a, o) => a + homeX(o) + u[o.k], 0) / above.length;
      if (!sup.length) { fail = j; side = com >= 0 ? 1 : -1; margin = -1; break; }
      const lo = Math.min(...sup.map((o) => homeX(o) - bw / 2 + u[j])), hi = Math.max(...sup.map((o) => homeX(o) + bw / 2 + u[j]));
      const m = Math.min(com - lo, hi - com);
      if (m < margin) margin = m;
      if (m < 0) { fail = j; side = com > hi ? 1 : -1; break; }
    }
    return { fail, side, margin };
  };

  /* ---------- readouts ---------- */
  const marked = () => blocks.filter((o) => o.state === "out");
  const syncStats = () => {
    const m = marked(), mb = m.reduce((a, o) => a + o.mb, 0);
    countEl.textContent = `${m.length} file${m.length === 1 ? "" : "s"}`; sizeEl.textContent = `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
    commitBtn.disabled = !m.length || mode !== "stand"; commitBtn.textContent = m.length ? `Delete ${m.length}` : "Delete";
    undoBtn.disabled = mode === "stand" ? !m.length : mode !== "fallen";
    undoBtn.textContent = mode === "fallen" ? "Rebuild" : "Put back";
  };
  const syncStab = (mg) => {
    const f = mg / bw;
    const word = mode !== "stand" ? "fallen" : f > 0.45 ? "solid" : f > 0.25 ? "steady" : f > 0.1 ? "shaky" : "one breath away";
    if (stabEl.textContent !== word) { stabEl.textContent = word; stabEl.classList.toggle("is-risk", word === "shaky" || word === "one breath away"); }
  };
  const label = (bl) => {
    if (bl.state === "gone") return;
    bl.el.setAttribute("aria-label", `${bl.name}, ${bl.mb} MB, layer ${bl.k + 1}, carrying ${load(bl)} blocks${bl.state === "out" ? ", marked for deletion" : ""}`);
    bl.el.classList.toggle("is-load", load(bl) >= 9 && present(bl));
  };

  /* ---------- render ---------- */
  const render = () => {
    for (const bl of blocks) {
      if (bl.state === "gone") continue;
      let x, y, r, s = 1, o = 1;
      if (bl.state === "fall" || bl.state === "rest" || bl.state === "home") { x = bl.x; y = bl.y; r = bl.r; }
      else {
        const tilt = bl.k > 0 ? (u[bl.k] - u[bl.k - 1]) / (bh * 6) : 0;
        x = homeX(bl) + u[bl.k]; y = homeY(bl) - bl.z * 9; r = tilt;
        s = 1 + Math.min(bl.z, 1.6) * 0.2; o = bl.z > 1 ? Math.max(0, 1 - (bl.z - 1) / 0.6) : 1;
      }
      bl.el.style.transform = `translate(${(x - bw / 2).toFixed(2)}px, ${(-(y - bh / 2)).toFixed(2)}px) rotate(${r.toFixed(4)}rad) scale(${s.toFixed(3)})`;
      bl.el.style.opacity = o < 1 ? o.toFixed(3) : "";
      bl.el.style.visibility = o <= 0.01 ? "hidden" : "";
      bl.el.style.boxShadow = bl.z > 0.02 && bl.state !== "out" ? `0 ${(4 + bl.z * 14).toFixed(1)}px ${(8 + bl.z * 18).toFixed(1)}px -6px rgb(0 0 0 / .5)` : "";
    }
  };

  /* ---------- physics ---------- */
  const startCollapse = (j, side) => {
    const ups = blocks.filter((o) => o.k > j && present(o));
    const lo = blocks.filter((o) => o.k === j && supports(o));
    const edge = lo.length ? (side > 0 ? Math.max(...lo.map((o) => homeX(o) + bw / 2 + u[j])) : Math.min(...lo.map((o) => homeX(o) - bw / 2 + u[j]))) : 0;
    const pivot = { x: edge, y: (j + 1) * bh };
    const pts = ups.map((o) => ({ o, dx: homeX(o) + u[o.k] - pivot.x, dy: homeY(o) - o.z * 9 - pivot.y }));
    const cx = pts.reduce((a, p) => a + p.dx, 0) / pts.length, cy = pts.reduce((a, p) => a + p.dy, 0) / pts.length;
    group = { pivot, pts, side, phi: 0, w: side * 0.6, rc: Math.hypot(cx, cy) || bh, phi0: Math.max(0.03, Math.abs(Math.atan2(cx, cy))) };
    ups.forEach((o) => { o.state = "fall"; o.el.classList.add("is-falling"); o.el.classList.remove("is-pulling"); });
    mode = "tipping"; metaEl.textContent = "tipping…"; syncStats();
    host.dispatchEvent(new CustomEvent("js:collapse", { bubbles: true, detail: { layer: j } }));
  };
  const freeBodies = () => {
    const { pivot, pts, phi, w } = group;
    const c = Math.cos(phi), s = Math.sin(phi);
    for (const p of pts) {
      const o = p.o;
      o.x = pivot.x + p.dx * c + p.dy * s; o.y = pivot.y - p.dx * s + p.dy * c; o.r = phi;
      o.vx = w * (-p.dx * s + p.dy * c); o.vy = w * (-p.dx * c - p.dy * s); o.vr = w;
    }
    group = null; mode = "falling"; settleT = 0; fallT = 0;
  };
  const step = (h) => {
    // pulls
    for (const bl of blocks) {
      if (bl.auto) { bl.auto.t += h; bl.zt = Math.min(1.05, (bl.auto.t / bl.auto.dur) * 1.05); }
      if (bl.state === "pull") {
        const ld = load(bl), prev = bl.z;
        bl.z += (bl.zt - bl.z) * Math.min(1, h * (26 / (1 + ld * 0.22)));
        const rate = (bl.z - prev) / h;
        if (rate > 0 && bl.k < LAYERS - 1) {
          const sideways = bl.b === 1 ? (Math.random() - 0.5) * 0.7 : bl.b - 1;
          v[bl.k + 1] += sideways * rate * ld * YANK * 60 * h;
          if (bl.k > 0) v[bl.k] -= sideways * rate * ld * YANK * 14 * h;
        }
        if (bl.z >= 1) {
          bl.state = "out"; bl.auto = null; bl.el.classList.remove("is-pulling"); bl.el.classList.add("is-out");
          const a = analyse(); say(`Marked ${bl.name}. ${a.fail >= 0 ? "Tower going over" : "Tower holding"}.`);
          syncStats(); blocks.forEach(label);
        }
      } else if (bl.state === "out" && bl.z < 1.7) bl.z = Math.min(1.7, bl.z + h * 2.4);
      else if (bl.state === "in" && bl.z > 0 && bl.zt === 0) { bl.zv += (-300 * bl.z - 30 * bl.zv) * h; bl.z += bl.zv * h; if (bl.z < 0.002 && Math.abs(bl.zv) < 0.05) { bl.z = 0; bl.zv = 0; } }
    }
    // sway chain
    if (mode === "stand" || mode === "tipping" || mode === "falling" || mode === "fallen") {
      for (let k = 1; k < LAYERS; k++) {
        const cnt = blocks.filter((o) => o.k === k && present(o)).length; if (!cnt) { v[k] *= 0.9; continue; }
        const supB = Math.max(0.15, blocks.filter((o) => o.k === k - 1 && supports(o)).length / PER);
        let f = KS * supB * (u[k - 1] - u[k]);
        if (k < LAYERS - 1) { const supK = Math.max(0.15, blocks.filter((o) => o.k === k && supports(o)).length / PER); f += KS * supK * (u[k + 1] - u[k]) * (blocks.some((o) => o.k === k + 1 && present(o)) ? 1 : 0); }
        v[k] += (f / (0.35 + cnt / PER) - DAMP * v[k]) * h;
      }
      for (let k = 1; k < LAYERS; k++) u[k] += v[k] * h;
    }
    if (mode === "stand") {
      const a = analyse(); minMargin = a.margin;
      if (a.fail >= 0) startCollapse(a.fail, a.side);
    } else if (mode === "tipping") {
      const gp = group;
      gp.w += gp.side * (G / gp.rc) * Math.sin(gp.phi0 + Math.abs(gp.phi)) * h; gp.phi += gp.w * h;
      const c = Math.cos(gp.phi), s = Math.sin(gp.phi);
      for (const p of gp.pts) { const o = p.o; o.x = gp.pivot.x + p.dx * c + p.dy * s; o.y = gp.pivot.y - p.dx * s + p.dy * c; o.r = gp.phi; }
      if (Math.abs(gp.phi) > 0.42) freeBodies();
    } else if (mode === "falling") {
      let moving = false; const half = SW / 2 - 6;
      for (const o of blocks) {
        if (o.state !== "fall") continue;
        o.vy -= G * h; o.x += o.vx * h; o.y += o.vy * h; o.r += o.vr * h;
        const ext = Math.abs((bw / 2) * Math.sin(o.r)) + Math.abs((bh / 2) * Math.cos(o.r));
        const extX = Math.abs((bw / 2) * Math.cos(o.r)) + Math.abs((bh / 2) * Math.sin(o.r));
        if (o.y - ext < 0) {
          o.y = ext; if (o.vy < 0) o.vy = -o.vy * 0.22; o.vx *= 1 - 6 * h;
          const flat = Math.round(o.r / (Math.PI / 2)) * (Math.PI / 2);
          o.vr += (-(o.r - flat) * 140 - o.vr * 10) * h;
        } else o.vr *= 1 - 0.3 * h;
        if (o.x + extX > half) { o.x = half - extX; o.vx = -Math.abs(o.vx) * 0.3; }
        if (o.x - extX < -half) { o.x = -half + extX; o.vx = Math.abs(o.vx) * 0.3; }
        o.ex = extX; o.ey = ext;
      }
      // block-block contacts: axis-aligned boxes from each body's rotated extents, pushed apart on the shallow axis
      const solids = blocks.filter((o) => o.state === "fall" || (present(o) && o.state !== "fall"));
      for (const o of blocks) {
        if (o.state !== "fall") continue;
        for (const p of solids) {
          if (p === o) continue;
          const px = p.state === "fall" ? p.x : homeX(p) + u[p.k], py = p.state === "fall" ? p.y : homeY(p);
          const pex = p.state === "fall" ? p.ex || bw / 2 : bw / 2, pey = p.state === "fall" ? p.ey || bh / 2 : bh / 2;
          const ox = o.ex + pex - Math.abs(o.x - px), oy = o.ey + pey - Math.abs(o.y - py);
          if (ox <= 0 || oy <= 0) continue;
          const share = p.state === "fall" ? 0.5 : 1;
          if (oy < ox) {
            const sgn = o.y > py ? 1 : -1; o.y += sgn * oy * share; if (share < 1) p.y -= sgn * oy * share;
            const rel = o.vy - (p.state === "fall" ? p.vy : 0);
            if (rel * sgn < 0) { const imp = -rel * 1.2 * share; o.vy += imp; if (share < 1) p.vy -= imp; o.vx *= 1 - 5 * h; }
            if (sgn > 0) { const flat = Math.round(o.r / (Math.PI / 2)) * (Math.PI / 2); o.vr += (-(o.r - flat) * 140 - o.vr * 10) * h; }
          } else {
            const sgn = o.x > px ? 1 : -1; o.x += sgn * ox * share; if (share < 1) p.x -= sgn * ox * share;
            const rel = o.vx - (p.state === "fall" ? p.vx : 0);
            if (rel * sgn < 0) { const imp = -rel * 1.25 * share; o.vx += imp; if (share < 1) p.vx -= imp; }
          }
        }
      }
      for (const o of blocks) if (o.state === "fall" && (Math.abs(o.vx) + Math.abs(o.vy) + Math.abs(o.vr) * 20 > 45)) moving = true;
      settleT = moving ? 0 : settleT + h; fallT += h;
      if (settleT > 0.3 || fallT > 4) {
        mode = "fallen"; blocks.forEach((o) => { if (o.state === "fall") { o.state = "rest"; o.vx = o.vy = o.vr = 0; } });
        metaEl.textContent = "stack fell"; say("Stack fell. Nothing was deleted. Rebuild to try again.");
        syncStats(); syncStab(0);
      }
    } else if (mode === "rebuild") {
      rebuild.t += h; let done = true;
      for (const o of blocks) {
        if (o.state !== "home") continue;
        const delay = o.k * 0.07 + o.b * 0.02; if (rebuild.t < delay) { done = false; continue; }
        const tx = homeX(o), ty = homeY(o), K = 160, C = 2 * Math.sqrt(K) * 0.85;
        o.vx += (K * (tx - o.x) - C * o.vx) * h; o.vy += (K * (ty - o.y) - C * o.vy) * h; o.vr += (K * (0 - o.r) - C * o.vr) * h;
        o.x += o.vx * h; o.y += o.vy * h; o.r += o.vr * h;
        if (Math.abs(tx - o.x) + Math.abs(ty - o.y) > 0.3 || Math.abs(o.vx) + Math.abs(o.vy) > 2) done = false;
      }
      if (done) {
        blocks.forEach((o) => { if (o.state === "home") { o.state = "in"; o.z = 0; o.zt = 0; o.el.classList.remove("is-falling", "is-out"); } });
        mode = "stand"; metaEl.textContent = "tower holding"; syncStats(); blocks.forEach(label); say("Tower rebuilt.");
      }
    }
  };
  const busy = () => mode === "tipping" || mode === "falling" || mode === "rebuild" || blocks.some((o) => o.state === "pull" || (o.state === "out" && o.z < 1.7) || (o.state === "in" && o.z > 0 && o.zt === 0))
    || Array.prototype.some.call(v, (x) => Math.abs(x) > 0.02) || (mode === "stand" && Array.prototype.some.call(u, (x, k) => k > 0 && Math.abs(x - u[k - 1]) > 0.02));
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.034, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= SUB) { step(SUB); acc -= SUB; }
    render(); if (mode === "stand") syncStab(minMargin);
    still = busy() ? 0 : still + 1;
    if (still > 6) return;
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => { still = 0; if (raf || !visible || document.hidden || RM) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(tick); };

  /* ---------- actions ---------- */
  const rmPull = (bl) => {
    const a = analyse(bl);
    if (a.fail >= 0) { const n = blocks.filter((o) => o.k > a.fail && present(o) && o !== bl).length; say(`${bl.name} holds the stack up. Pulling it would topple ${n} blocks.`); bl.el.animate?.([{ transform: bl.el.style.transform }], { duration: 1 }); return; }
    bl.state = "out"; bl.z = 1.7; render(); syncStats(); blocks.forEach(label); syncStab(analyse().margin);
    say(`Marked ${bl.name}. Tower holding.`);
  };
  const pull = (bl, fast) => {
    if (mode !== "stand" || !present(bl)) return;
    if (RM) { rmPull(bl); return; }
    bl.state = "pull"; bl.el.classList.add("is-pulling"); bl.auto = { t: 0, dur: fast ? 0.14 : 1.1 }; kick();
  };
  const commit = () => {
    const m = marked(); if (!m.length || mode !== "stand") return;
    m.forEach((o) => { o.state = "gone"; o.el.style.visibility = "hidden"; o.el.tabIndex = -1; o.el.setAttribute("aria-hidden", "true"); });
    const mb = m.reduce((a, o) => a + o.mb, 0);
    say(`Deleted ${m.length} file${m.length === 1 ? "" : "s"}, ${mb.toFixed(1)} MB freed.`);
    host.dispatchEvent(new CustomEvent("js:commit", { bubbles: true, detail: { items: m.map((o) => ({ name: o.name, mb: o.mb })) } }));
    syncStats(); blocks.forEach(label); fixTab();
  };
  const undo = () => {
    if (mode === "fallen") {
      blocks.forEach((o) => { if (o.state === "rest" || o.state === "out") { if (o.state === "out") { o.x = homeX(o); o.y = homeY(o) - 30; o.r = 0; o.el.style.visibility = ""; } o.state = "home"; o.vx = o.vy = o.vr = 0; o.z = 0; } });
      u.fill(0); v.fill(0);
      if (RM) { blocks.forEach((o) => { if (o.state === "home") { o.state = "in"; o.el.classList.remove("is-falling", "is-out"); } }); mode = "stand"; render(); syncStats(); return; }
      mode = "rebuild"; rebuild = { t: 0 }; metaEl.textContent = "rebuilding"; syncStats(); kick(); return;
    }
    const m = marked(); if (!m.length) return;
    m.forEach((o) => { o.state = "in"; o.zt = 0; o.z = Math.min(o.z, 1.2); o.zv = 0; o.el.classList.remove("is-out"); o.el.style.visibility = ""; });
    if (RM) m.forEach((o) => { o.z = 0; });
    say(`Put back ${m.length} file${m.length === 1 ? "" : "s"}.`); syncStats(); blocks.forEach(label); render(); kick();
  };
  on(commitBtn, "click", commit); on(undoBtn, "click", undo);

  /* ---------- pointer ---------- */
  let drag = null;
  blocks.forEach((bl) => {
    on(bl.el, "pointerdown", (e) => {
      if (e.button > 0 || mode !== "stand" || !present(bl)) return;
      e.preventDefault(); bl.el.focus({ preventScroll: true }); setTab(bl);
      if (RM) { rmPull(bl); return; }
      try { bl.el.setPointerCapture(e.pointerId); } catch {}
      drag = { bl, id: e.pointerId, x0: e.clientX, y0: e.clientY, z0: bl.z };
      bl.state = "pull"; bl.auto = null; bl.zt = bl.z; bl.el.classList.add("is-pulling"); kick();
    });
    on(bl.el, "pointermove", (e) => {
      if (!drag || drag.bl !== bl || e.pointerId !== drag.id) return;
      const d = Math.hypot(e.clientX - drag.x0, (e.clientY - drag.y0) * 1.2);
      bl.zt = Math.max(drag.z0, drag.z0 + d / 120); kick();
    });
    const up = (e) => {
      if (!drag || drag.bl !== bl || (e && e.pointerId !== drag.id)) return;
      drag = null;
      if (bl.state === "pull") { bl.state = "in"; bl.zt = bl.z; bl.el.classList.remove("is-pulling"); if (bl.z > 0.02) say(`${bl.name} left sticking out.`); }
      kick();
    };
    on(bl.el, "pointerup", up); on(bl.el, "pointercancel", up); on(bl.el, "lostpointercapture", up);
    on(bl.el, "keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pull(bl, e.shiftKey); return; }
      const nav = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 0], ArrowDown: [-1, 0] }[e.key]; if (!nav) return;
      e.preventDefault();
      let k = bl.k + nav[0], b = bl.b + nav[1];
      for (let tries = 0; tries < 6; tries++) {
        if (b < 0) { b = PER - 1; k--; } if (b >= PER) { b = 0; k++; }
        const t = blocks.find((o) => o.k === k && o.b === b && present(o)); if (t) { setTab(t); t.el.focus(); return; }
        if (k < 0 || k >= LAYERS) return; if (nav[1]) b += nav[1]; else k += nav[0];
      }
    });
  });
  // a block left sticking out still holds: plain "in" with z>0 and zt=z
  const setTab = (bl) => blocks.forEach((o) => { o.el.tabIndex = o === bl ? 0 : -1; });
  const fixTab = () => { const t = blocks.find((o) => present(o) && o.el.tabIndex === 0) || blocks.find(present); if (t) setTab(t); };
  host.__js = { pull: (i, fast) => blocks[i] && pull(blocks[i], !!fast), commit, undo, state: () => ({ mode, marked: marked().length, margin: minMargin, u: Array.from(u) }) };

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(() => { measure(); render(); }); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  measure(); render(); syncStats(); blocks.forEach(label); syncStab(analyse().margin);

  return () => {
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    tower.replaceChildren();
    host.style.removeProperty("--bw"); host.style.removeProperty("--bh");
    delete host.__js;
  };
}
