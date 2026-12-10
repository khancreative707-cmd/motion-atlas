import { clamp, reduced } from "../../js/core.js";

// Denim Rip Reveal — an announcement hidden under raw selvedge denim that you wear through by rubbing.
// Denim is a 3/1 twill: blue warp threads run vertically, white weft horizontally. When jeans wear through, the blue
// warp abrades and breaks first and the white weft survives, spanning the hole — that's why rips look like white
// ladders. So every cell holds two damage values against its own random thread strength: warp (weak) and weft
// (≈3.5× tougher). Rubbing deposits damage by speed with a smooth falloff. A cell whose warp breaks opens (the denim
// layer is cut out there) and the photo shows between the white weft threads still crossing it; keep rubbing and the
// weft snaps too, leaving curled fray ends. Every surviving weft run is a string with its own damped sag oscillator,
// kicked by the hand, so the ladder trembles as you rub; broken warp leaves short blue stubs hanging into the hole.

const STEP = 1 / 60;

export default function mount(root) {
  const host = root.querySelector(".ma-denim-rip-reveal");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const panel = q("[data-dr-panel]"), canvas = q("[data-dr-canvas]"), under = q("[data-dr-under]");
  const ripBtn = q("[data-dr-rip]"), mendBtn = q("[data-dr-mend]"), notify = q("[data-dr-notify]"), readout = q("[data-dr-readout]"), live = q("[data-dr-live]");
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  under.style.backgroundImage = `url("${new URL("../../assets/img/night.webp", import.meta.url).href}")`;
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0;
  let W = 0, H = 0, dpr = 1, C = 4, gw = 0, gh = 0, n = 0, denim = null, dctx = null;
  let warp, weft, ws, fs, open, clear, stub, sag, sv;
  let revealed = false, worn = 0, auto = null, drag = null;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 80); };
  const rnd = (i) => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };

  /* ---------- fabric ---------- */
  const weave = () => {
    const cw = Math.ceil(W * dpr), ch = Math.ceil(H * dpr);
    denim = document.createElement("canvas"); denim.width = cw; denim.height = ch; dctx = denim.getContext("2d");
    const id = dctx.createImageData(cw, ch), d = id.data, p = 2.6 * dpr;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const o = (y * cw + x) * 4;
      // 3/1 right-hand twill: the warp floats over three picks, under one, stepping one each row
      const u = Math.floor(x / p), v = Math.floor(y / p), tw = ((u + v) % 4 + 4) % 4;
      const fx = (x / p) % 1, fy = (y / p) % 1, grain = rnd(x * 7.1 + y * 3.3);
      let r = 34, g = 56, b = 104;
      if (tw === 0) { r = 92; g = 108; b = 142; }               // weft peeks through: pale
      const roll = 0.86 + 0.14 * Math.sin(Math.PI * (tw === 0 ? fy : fx));
      const slub = 0.88 + 0.24 * rnd(Math.floor(x / (p * 9)) * 3.7 + v * 1.1);
      const fade = 1 + 0.25 * Math.exp(-(((x / cw - 0.5) * 2.2) ** 2 + ((y / ch - 0.55) * 2) ** 2));   // a little worn in the middle
      const k = roll * slub * fade * (0.92 + 0.16 * grain);
      d[o] = Math.min(255, r * k); d[o + 1] = Math.min(255, g * k); d[o + 2] = Math.min(255, b * k); d[o + 3] = 255;
    }
    dctx.putImageData(id, 0, 0);
    // selvedge line with lime ID thread along the top
    dctx.fillStyle = "#e9e4d6"; dctx.fillRect(0, 0, cw, 5 * dpr); dctx.fillStyle = "#d0ff41"; dctx.fillRect(0, 2 * dpr, cw, 1.2 * dpr);
    // stitched hem along the bottom
    dctx.setLineDash([6 * dpr, 4 * dpr]); dctx.strokeStyle = "#c9a447"; dctx.lineWidth = 1.4 * dpr; dctx.beginPath(); dctx.moveTo(0, ch - 12 * dpr); dctx.lineTo(cw, ch - 12 * dpr); dctx.stroke();
  };
  const alloc = () => {
    n = gw * gh;
    warp = new Float32Array(n); weft = new Float32Array(n); ws = new Float32Array(n); fs = new Float32Array(n);
    open = new Uint8Array(n); clear = new Uint8Array(n); stub = new Float32Array(n);
    sag = new Float32Array(gh); sv = new Float32Array(gh);
    // thread strength: smooth low-frequency variation (slubs, worn patches) + per-thread noise, so holes come out ragged
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, sm = (t) => t * t * (3 - 2 * t), h = (a, b) => rnd(a * 57.3 + b * 131.7);
      const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1), u = sm(xf), v = sm(yf); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
    for (let i = 0; i < n; i++) { const gx = i % gw, gy = (i / gw) | 0; ws[i] = 0.45 + 1.1 * (0.65 * vn(gx / 7, gy / 5) + 0.35 * rnd(i + 1)); fs[i] = 2.0 + 1.6 * rnd(i * 3 + 7); stub[i] = 2 + 6 * rnd(i * 5 + 2); }
  };

  /* ---------- wear ---------- */
  const rub = (x, y, speed, rad) => {
    const R = rad / C, cx = x / C, cy = y / C, s = clamp(speed / 700, 0.25, 1.6);
    const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(gw - 1, Math.ceil(cx + R)), y0 = Math.max(1, Math.floor(cy - R)), y1 = Math.min(gh - 4, Math.ceil(cy + R));
    for (let j = y0; j <= y1; j++) {
      let hitRow = 0;
      for (let i = x0; i <= x1; i++) {
        const d2 = ((i - cx) ** 2 + (j - cy) ** 2) / (R * R); if (d2 > 1) continue;
        const k = j * gw + i, a = 0.09 * (1 - d2) ** 2 * s;
        warp[k] += a / ws[k];
        if (!open[k] && warp[k] > 1) { open[k] = 1; dctx.clearRect(i * C * dpr, j * C * dpr, Math.ceil(C * dpr), Math.ceil(C * dpr)); }
        if (open[k]) { weft[k] += a / fs[k] * 1.2; if (!clear[k] && weft[k] > 1) clear[k] = 1; hitRow = 1; }
      }
      if (hitRow && !RM) sv[j] = clamp(sv[j] + (Math.random() - 0.3) * 6 * s, -40, 40);
    }
    host.classList.add("is-touched");
  };

  /* ---------- render ---------- */
  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(denim, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let cnt = 0, tot = 0;
    ctx.lineCap = "round";
    for (let j = 1; j < gh - 1; j++) {
      if (C < 4 && j % 2) continue;   // phone: fewer, slightly wider-spaced picks so the ladder doesn't moiré
      const y = j * C + C / 2;
      let i = 0;
      while (i < gw) {
        const k = j * gw + i;
        if (!open[k]) { i++; continue; }
        // a run of open cells in this row: weft threads cross it except where they broke
        let e = i; while (e < gw && open[j * gw + e]) e++;
        const len = (e - i) * C, base = Math.min(5, len * 0.05);
        let s0 = i;
        for (let t = i; t <= e; t++) {
          const brk = t === e || clear[j * gw + t];
          if (brk) {
            if (t > s0) {
              const xa = s0 * C, xb = t * C, sg = clamp(base * ((xb - xa) / (len || 1)) + sag[j] * Math.min(1, (xb - xa) / 60), -4, Math.min(6, (xb - xa) * 0.06));
              ctx.beginPath(); ctx.moveTo(xa, y + 1.6); ctx.quadraticCurveTo((xa + xb) / 2, y + 1.6 + sg * 2, xb, y + 1.6); ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 1.6; ctx.stroke();
              ctx.beginPath(); ctx.moveTo(xa, y); ctx.quadraticCurveTo((xa + xb) / 2, y + sg * 2, xb, y); ctx.strokeStyle = "#ece7da"; ctx.lineWidth = 1.5; ctx.stroke();
            }
            // curled fray ends either side of a break
            if (t < e) {
              const fx = t * C + C / 2, cl = 3 + 3 * rnd(j * 31 + t);
              ctx.strokeStyle = "rgba(236,231,218,.85)"; ctx.lineWidth = 1;
              ctx.beginPath(); ctx.moveTo(fx - C / 2, y); ctx.quadraticCurveTo(fx, y + cl, fx - 1, y + cl * 1.6); ctx.stroke();
            }
            s0 = t + 1;
          }
        }
        i = e;
      }
    }
    // broken warp: blue stubs hanging into the hole from the edges above and below
    for (let j = 1; j < gh - 1; j++) for (let i = 0; i < gw; i++) {
      const k = j * gw + i; if (!open[k]) continue;
      const x = i * C + C * 0.5;
      if (!open[k - gw]) { const l = stub[k]; ctx.strokeStyle = "#2c4a86"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x, j * C); ctx.lineTo(x + Math.sin(k) * 1.2, j * C + l); ctx.stroke(); }
      if (j + 1 < gh && !open[k + gw]) { const l = stub[k + 1]; ctx.strokeStyle = "#2c4a86"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x, (j + 1) * C); ctx.lineTo(x + Math.cos(k) * 1.2, (j + 1) * C - l * 0.7); ctx.stroke(); }
    }
    // fuzzy rim: abraded denim goes pale around the hole
    ctx.fillStyle = "rgba(200,210,228,.22)";
    for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) { const k = j * gw + i; if (open[k] || warp[k] < 0.45) continue; ctx.fillRect(i * C, j * C, C, C); }
    // wear: counted over the middle of the panel
    for (let j = Math.floor(gh * 0.2); j < gh * 0.8; j++) for (let i = Math.floor(gw * 0.15); i < gw * 0.85; i++) { const k = j * gw + i; tot += 2; cnt += open[k] + clear[k]; }
    worn = tot ? cnt / tot : 0;
  };

  const syncUI = () => {
    const pct = Math.round(worn * 100);
    readout.textContent = revealed ? "worn through · drop 07" : pct < 1 ? "raw · 0% worn" : `${pct}% worn`;
    mendBtn.disabled = pct < 1;
    if (!revealed && worn > 0.34) {
      revealed = true; host.classList.add("is-revealed"); notify.disabled = false;
      say("Worn through. Drop 07 lands Saturday 19 December at 10:00. 96 pairs.");
      host.dispatchEvent(new CustomEvent("dr:reveal", { bubbles: true }));
    }
  };

  /* ---------- loop ---------- */
  const stepSag = (h) => { let m = 0; for (let j = 0; j < gh; j++) { sv[j] += (-180 * sag[j] - 2 * 0.12 * Math.sqrt(180) * sv[j]) * h; sag[j] = clamp(sag[j] + sv[j] * h, -3, 3); m += Math.abs(sv[j]); } return m / (gh || 1); };
  const runAuto = (dt) => {
    const a = auto; a.t += dt;
    const T = RM ? 1e9 : 3.2, f = Math.min(1, a.t / T);
    const path = (u) => { const pass = u * 7, k = Math.floor(pass), fr = pass - k, dir = k % 2 ? -1 : 1; return { x: W * (0.12 + 0.76 * (dir > 0 ? fr : 1 - fr)), y: H * (0.22 + 0.56 * ((k + 0.5) / 7)) + Math.sin(fr * 9) * 10 }; };
    if (RM) { for (let u = 0; u <= 1; u += 0.0008) { const p = path(u); rub(p.x, p.y, 1300, 30); } auto = null; return; }
    const prev = a.prev ?? 0;
    for (let u = prev; u < f; u += 0.0008) { const p = path(u); rub(p.x, p.y, 1300, 30); }
    a.prev = f;
    if (f >= 1) auto = null;
  };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (auto) runAuto(dt);
    let m = 0;
    if (!RM) { acc += dt; let s = 0; while (acc >= STEP && s < 3) { m = stepSag(STEP); acc -= STEP; s++; } if (s === 3) acc = 0; }
    draw(); syncUI();
    quiet = m > 0.05 || auto || drag ? 0 : quiet + 1;
    if (quiet < 6 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  const mend = () => {
    weave(); alloc(); revealed = false; worn = 0; host.classList.remove("is-revealed", "is-touched"); notify.disabled = true; notify.textContent = "Notify me";
    draw(); syncUI(); say("Mended. Raw denim again.");
  };
  on(ripBtn, "click", () => { auto = { t: 0 }; kick(); });
  on(mendBtn, "click", mend);
  on(notify, "click", () => { notify.textContent = "You're on the list"; notify.disabled = true; say("You're on the list for Drop 07."); });
  on(panel, "keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); auto = { t: 0 }; kick(); } });

  /* ---------- input ---------- */
  const local = (e) => { const r = panel.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  on(panel, "pointerdown", (e) => {
    if (e.button > 0) return;
    const p = local(e); drag = { id: e.pointerId, x: p.x, y: p.y, t: performance.now(), type: e.pointerType, sx: p.x, sy: p.y, axis: e.pointerType === "touch" ? null : "x" };
    try { panel.setPointerCapture(e.pointerId); } catch {}
    kick();
  });
  on(panel, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ce of list.length ? list : [e]) {
      const p = local(ce), now = performance.now(), dts = Math.max(0.004, (now - drag.t) / 1000);
      const dx = p.x - drag.x, dy = p.y - drag.y, dist = Math.hypot(dx, dy);
      // touch: decide rub vs scroll on the first few px (pan-y keeps vertical scroll working)
      if (!drag.axis) { if (Math.hypot(p.x - drag.sx, p.y - drag.sy) < 6) continue; drag.axis = Math.abs(p.x - drag.sx) > Math.abs(p.y - drag.sy) ? "x" : "y"; }
      if (drag.axis === "y" || dist < 1) continue;
      const steps = Math.ceil(dist / 5), rad = drag.type === "touch" ? 26 : 20;
      for (let s = 1; s <= steps; s++) rub(drag.x + (dx * s) / steps, drag.y + (dy * s) / steps, dist / dts, rad);
      drag.x = p.x; drag.y = p.y; drag.t = now;
    }
    kick();
  });
  const up = (e) => { if (!drag || (e && e.pointerId !== drag.id)) return; try { panel.releasePointerCapture(drag.id); } catch {} drag = null; kick(); };
  on(panel, "pointerup", up); on(panel, "pointercancel", up); on(panel, "lostpointercapture", up);

  /* ---------- layout + lifecycle ---------- */
  const layout = () => {
    if (!panel.getBoundingClientRect().width) return;
    const nw = panel.clientWidth, nh = panel.clientHeight; if (nw === W && nh === H) return;
    W = nw; H = nh; dpr = Math.min(1.5, window.devicePixelRatio || 1); C = W < 520 ? 3 : 4;
    canvas.width = Math.ceil(W * dpr); canvas.height = Math.ceil(H * dpr);
    gw = Math.ceil(W / C); gh = Math.ceil(H / C);
    weave(); alloc(); revealed = false; host.classList.remove("is-revealed"); notify.disabled = true;
    draw(); syncUI();
  };
  const ro = new ResizeObserver(layout); ro.observe(panel);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  layout();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0; clearTimeout(liveT);
    if (drag) { try { panel.releasePointerCapture(drag.id); } catch {} }
  };
}
