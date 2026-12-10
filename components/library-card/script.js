import { clamp, reduced } from "../../js/core.js";

// Library Card — a loan flow on a book card. Pulling the card out of its pocket is stick-slip friction: your
// finger drags it through a skin spring, the pocket holds it until the pull beats static friction, then it
// slides against kinetic friction and catches again, so a slow pull stutters like card on manila. Clear of the
// pocket it lifts off. Stamping drops a rubber stamper on a spring: the impact speed sets the ink pressure, a
// random rocking tilt makes one side print heavier, the ink only takes where pressure beats the card's paper
// tooth, and a hard hit bounces and kisses the card again a hair to the side (the faint double strike).

const ROWS = 11;
const STEP = 1 / 240;
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const HISTORY = [
  ["03 FEB 2025", "R. Bianchi"], ["21 MAR 2025", "J. Park"], ["09 JUN 2025", "M. Silva"],
  ["30 AUG 2025", "A. Okafor"], ["14 NOV 2025", "L. Vogel"], ["02 MAR 2026", "N. Karim"],
];
const fmt = (d) => `${String(d.getDate()).padStart(2, "0")} ${MON[d.getMonth()]} ${d.getFullYear()}`;

export default function mount(root) {
  const host = root.querySelector(".ma-library-card");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const desk = q("[data-lc-desk]"), card = q("[data-lc-libcard]"), pocket = q(".lc-pocket"), ink = q(".lc-ink");
  const stamper = q(".lc-stamper"), stBody = q(".lc-st-body");
  const stampBtn = q("[data-lc-stamp]"), tuckBtn = q("[data-lc-tuck]"), dueEl = q("[data-lc-due]"), readout = q("[data-lc-readout]"), live = q("[data-lc-live]");
  const ictx = ink.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let CW = 290, CH = 340, DH = 470, PT = 380, gtop = 82, row = 25, dpr = 1;
  let pull = null, y = 0, vy = 0, stuck = true, finger = null, drag = null, out = false, lift = 0, liftV = 0;
  let stamps = [];                 // {row, text, name, p, tilt:[tx,ty], rot, ghost}
  let next = HISTORY.length, lastDue = null, seq = null, liveT = 0;
  let st = { x: 0, y: 0, z: 140, vz: 0, tx: 0, ty: 0, vx: 0, vy: 0, show: 0 };
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0;
  let seed = 245;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  /* ---------- geometry: y = how far the card has come out (0 … travel) ---------- */
  const travel = () => CH - 58;                    // fully out = card bottom just clears the pocket mouth
  const restTop = () => PT - 58;                    // card top when tucked: 58px peeking out
  const frac = () => clamp(y / travel(), 0, 1);

  const rowY = (r) => gtop + (r + 1.5) * row;   // grid row 0 is the header

  /* ---------- ink ---------- */
  let tooth = null, tw = 0, th = 0;
  const makeTooth = () => {
    tw = Math.ceil(CW * dpr); th = Math.ceil(CH * dpr);
    tooth = new Float32Array(tw * th);
    let s = 9; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const g = 6, gw = Math.ceil(tw / g) + 2, grid = Array.from({ length: gw * (Math.ceil(th / g) + 2) }, r);
    for (let yy = 0; yy < th; yy++) for (let xx = 0; xx < tw; xx++) {
      const fx = xx / g, fy = yy / g, ix = fx | 0, iy = fy | 0, ax = fx - ix, ay = fy - iy;
      const a = grid[iy * gw + ix], b = grid[iy * gw + ix + 1], c = grid[(iy + 1) * gw + ix], d = grid[(iy + 1) * gw + ix + 1];
      tooth[yy * tw + xx] = (a * (1 - ax) + b * ax) * (1 - ay) + (c * (1 - ax) + d * ax) * ay + r() * 0.25 - 0.1;
    }
  };
  const glyphs = document.createElement("canvas");
  const impress = (s, alphaMul = 1, dx = 0, dy = 0) => {
    // render the stamp face, then let the ink take only where pressure beats the paper tooth
    const fs = Math.round(clamp(Math.min(row * 0.56, CW * 0.05), 10, 15));
    const cx = 0.23 * CW + dx, cy = rowY(s.row) + dy;
    const bw = Math.ceil(CW * 0.46 * dpr), bh = Math.ceil(row * 1.6 * dpr);
    glyphs.width = bw; glyphs.height = bh;
    const g = glyphs.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, bw / 2, bh / 2); g.rotate(s.rot);
    g.fillStyle = "#000"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `700 ${fs}px "Geist Mono", "JetBrains Mono", ui-monospace, monospace`;
    if ("letterSpacing" in g) g.letterSpacing = "1px";
    g.fillText(s.text, 0, 0.5);
    g.lineWidth = 1.1; g.strokeStyle = "#000"; g.strokeRect(-CW * 0.2, -row * 0.36, CW * 0.4, row * 0.72);
    const src = g.getImageData(0, 0, bw, bh).data;
    const ox = Math.round(cx * dpr - bw / 2), oy = Math.round(cy * dpr - bh / 2);
    const out = ictx.getImageData(Math.max(0, ox), Math.max(0, oy), bw, bh);
    const d = out.data;
    for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < bw; xx++) {
      const a = src[(yy * bw + xx) * 4 + 3] / 255; if (a < 0.05) continue;
      const tx = ox + xx, ty = oy + yy; if (tx < 0 || ty < 0 || tx >= tw || ty >= th) continue;
      const u = xx / bw - 0.5, v = yy / bh - 0.5;
      const p = s.p * (1 + s.tilt[0] * u * 2.4 + s.tilt[1] * v * 1.6);
      const k = clamp((p - tooth[ty * tw + tx] * 0.62 + 0.12) / 0.28, 0, 1) * a * alphaMul;
      if (k <= 0) continue;
      const j = (yy * bw + xx) * 4;
      const na = Math.min(1, d[j + 3] / 255 + k * 0.92);
      d[j] = 34; d[j + 1] = 40; d[j + 2] = 86; d[j + 3] = na * 255;
    }
    ictx.putImageData(out, Math.max(0, ox), Math.max(0, oy));
  };
  const writeName = (s) => {
    ictx.save(); ictx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x = CW * 0.5, yy = rowY(s.row) + 1;
    ictx.translate(x, yy); ictx.rotate(s.nrot);
    ictx.fillStyle = s.you ? "#1d2550" : "rgba(29,37,80,.85)";
    ictx.font = `italic 500 ${Math.round(clamp(row * 0.66, 13, 17))}px Fraunces, Georgia, serif`;
    ictx.textBaseline = "middle"; ictx.fillText(s.name, 0, 0);
    ictx.restore();
  };
  const redrawInk = () => {
    ictx.setTransform(1, 0, 0, 1, 0, 0); ictx.clearRect(0, 0, ink.width, ink.height);
    for (const s of stamps) { impress(s); if (s.ghost) impress(s, s.ghost, s.gdx, s.gdy); if (s.name) writeName(s); }
  };
  const newStamp = (r, text, name, p) => ({ row: r, text, name, p, tilt: [(rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.5], rot: (rnd() - 0.5) * 0.05, nrot: (rnd() - 0.5) * 0.06, ghost: 0, gdx: 0, gdy: 0 });

  /* ---------- layout ---------- */
  const layout = () => {
    const r = desk.getBoundingClientRect();
    if (!r.width) return;
    DH = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    CW = Math.round(clamp(r.width * 0.78, 230, 300)); CH = Math.round(Math.min(DH - 100, Math.max(CW * 1.3, 400)));
    gtop = 92; row = Math.floor((CH - gtop - 8) / (ROWS + 1));
    PT = Math.round(DH - 76);
    host.style.setProperty("--lc-w", CW + "px"); host.style.setProperty("--lc-h", CH + "px");
    host.style.setProperty("--lc-ptop", PT + "px"); host.style.setProperty("--lc-row", row + "px"); host.style.setProperty("--lc-gtop", gtop + "px");
    ink.width = Math.ceil(CW * dpr); ink.height = Math.ceil(CH * dpr);
    makeTooth(); redrawInk(); render();
  };

  /* ---------- physics ---------- */
  const MS = 1.2, MK = 0.85;       // static / kinetic friction (as accel., in units of the skin spring stretch)
  const step = (h) => {
    const t = travel();
    const inside = 1 - clamp((y - (t - 30)) / 30, 0, 1);     // friction fades as the card clears the mouth
    let F = 0;
    if (drag) F = 260 * (drag.target - y);                    // finger skin spring
    else if (pull !== null) F = 260 * (pull - y);
    const fs = MS * 260 * 6 * inside, fk = MK * 260 * 6 * inside;
    if (stuck) {
      if (Math.abs(F) > fs) stuck = false;
      else vy = 0;
    }
    if (!stuck) {
      let a = F - Math.sign(vy || F) * fk - 14 * vy;
      if (!drag && pull === null && y > t - 2) a = 0;
      const nv = vy + a * h;
      if (inside > 0 && vy !== 0 && Math.sign(nv) !== Math.sign(vy) && Math.abs(F) < fs) { vy = 0; stuck = true; }
      else vy = nv;
      y += vy * h;
    }
    if (y < 0) { y = 0; vy = 0; stuck = true; }
    if (y > t) { y = t; vy = Math.min(0, vy); }
    if (!drag && y >= t - 0.5 && !out) { out = true; onOut(); }
    if (out && y < t - 6) { out = false; }
    const lt = out && !drag ? 1 : 0;
    liftV += (170 * (lt - lift) - 2 * 0.55 * Math.sqrt(170) * liftV) * h; lift += liftV * h;
    stepStamper(h);
  };

  /* ---------- stamper ---------- */
  const cellPos = (r) => ({ x: 0.23 * CW, y: rowY(r) });
  const cardOrigin = () => ({ x: (desk.clientWidth - CW) / 2, y: restTop() - y - lift * 10 });
  const stepStamper = (h) => {
    if (!seq) return;
    seq.t += h;
    const o = cardOrigin(), c = cellPos(seq.row);
    const tx = o.x + c.x, ty = o.y + c.y;
    if (seq.phase === "in") {
      st.show = Math.min(1, st.show + h * 5);
      st.vx += (220 * (tx - st.x) - 2 * 0.9 * Math.sqrt(220) * st.vx) * h; st.vy += (220 * (ty - st.y) - 2 * 0.9 * Math.sqrt(220) * st.vy) * h;
      st.x += st.vx * h; st.y += st.vy * h;
      st.vz += (90 * (90 - st.z) - 12 * st.vz) * h; st.z += st.vz * h;
      if (seq.t > 0.45 && Math.hypot(tx - st.x, ty - st.y) < 1.5) { seq.phase = "press"; seq.t = 0; seq.hits = 0; }
    } else if (seq.phase === "press") {
      st.x = tx + seq.drift * seq.hits; st.y = ty;
      st.vz += (-3200 - 4 * st.vz) * h;                  // hand + gravity drive it down
      st.z += st.vz * h;
      if (st.z <= 0) {
        const speed = -st.vz;
        if (seq.hits === 0) {
          const s = seq.stamp; s.p = clamp(0.5 + speed / 1400, 0.55, 1.05);
          stamps.push(s); impress(s); 
          seq.hits = 1; st.z = 0; st.vz = speed * 0.32;   // rubber rebound
          seq.drift = (rnd() - 0.5) * 2.2;
          sayLater();
        } else {
          if (seq.hits === 1 && speed > 120) { const s = seq.stamp; s.ghost = clamp(speed / 900, 0.12, 0.35); s.gdx = seq.drift; s.gdy = (rnd() - 0.5) * 1.2; impress(s, s.ghost, s.gdx, s.gdy); }
          seq.hits = 2; st.z = 0; st.vz = 0; seq.phase = "hold"; seq.t = 0;
        }
      }
    } else if (seq.phase === "hold") {
      if (seq.t > 0.12) { seq.phase = "out"; seq.t = 0; }
    } else if (seq.phase === "out") {
      st.vz += (90 * (160 - st.z) - 10 * st.vz) * h; st.z += st.vz * h;
      st.vx += (60 * (desk.clientWidth + 120 - st.x) - 2 * Math.sqrt(60) * st.vx) * h; st.x += st.vx * h;
      if (seq.t > 0.25) { seq.stamp.name = "you."; seq.stamp.you = true; if (!seq.named) { seq.named = true; writeName(seq.stamp); } }
      if (seq.t > 0.9) { st.show = 0; seq = null; syncButtons(); }
    }
  };

  /* ---------- render ---------- */
  let shownPct = -1;
  const render = () => {
    const top = restTop() - y - lift * 10;
    const rot = (1 - lift) * -1.2 + (drag ? clamp(drag.vx * 0.0006, -0.6, 0.6) : 0);
    card.style.transform = `translate3d(0, ${top.toFixed(2)}px, 0) rotate(${rot.toFixed(3)}deg) scale(${(1 + lift * 0.02).toFixed(4)})`;
    card.style.setProperty("--lc-lift", lift.toFixed(3));
    const pct = Math.round(frac() * 100);
    if (pct !== shownPct) {
      shownPct = pct;
      card.setAttribute("aria-valuenow", String(pct));
      card.setAttribute("aria-valuetext", pct >= 100 ? "Out of the pocket" : pct <= 1 ? "In the pocket" : `${pct}% out`);
      if (readout) readout.textContent = pct >= 100 ? (lastDue ? `due ${lastDue.toLowerCase()}` : "card out") : pct <= 1 ? "in pocket" : `${pct}% out`;
    }
    if (st.show > 0) {
      const sc = 1 + st.z / 260;
      stamper.style.visibility = "";
      stamper.style.transform = `translate3d(${st.x.toFixed(1)}px, ${st.y.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
      stamper.style.setProperty("--lc-sx", (st.z * 0.18).toFixed(1) + "px"); stamper.style.setProperty("--lc-sy", (st.z * 0.3).toFixed(1) + "px");
      stamper.style.setProperty("--lc-sb", (2 + st.z * 0.09).toFixed(1) + "px"); stamper.style.setProperty("--lc-so", clamp(0.65 - st.z / 400, 0.2, 0.65).toFixed(2));
      stBody.style.opacity = "1";
    } else stamper.style.visibility = "hidden";
  };

  /* ---------- flow ---------- */
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 60); };
  let sayT = 0;
  const sayLater = () => { clearTimeout(sayT); sayT = setTimeout(() => say(`Stamped. Due back ${lastDue}.`), 300); };
  const onOut = () => { say(next < ROWS ? "Card is out of the pocket. Stamp a due date." : "Card is out. It's full."); syncButtons(); };
  const syncButtons = () => {
    stampBtn.disabled = !!seq || next >= ROWS;
    stampBtn.textContent = next >= ROWS ? "Card full" : lastDue ? "Renew" : "Stamp due date";
    tuckBtn.disabled = !!seq;
  };
  const doStamp = () => {
    if (seq || next >= ROWS) return;
    const base = lastDue ? new Date(lastDueDate) : new Date();
    const due = new Date(base); due.setDate(due.getDate() + 14);
    lastDueDate = due.getTime(); lastDue = fmt(due);
    dueEl.textContent = lastDue.toLowerCase().replace(/^(\d+) (\w)/, (m, a, b) => `${a} ${b.toUpperCase()}`);
    const s = newStamp(next, lastDue, null, 0.85); next++;
    host.dispatchEvent(new CustomEvent("lc:stamp", { bubbles: true, detail: { due: lastDue } }));
    if (RM) {
      y = travel(); out = true; lift = 1; stamps.push(s); s.name = "you."; s.you = true; impress(s); writeName(s);
      say(`Stamped. Due back ${lastDue}.`); syncButtons(); render(); return;
    }
    st.x = desk.clientWidth + 90; st.y = 40; st.z = 140; st.vx = st.vy = st.vz = 0; st.show = 0.01;
    seq = { phase: "in", t: 0, row: s.row, stamp: s, drift: 0, hits: 0 };
    if (!out) { stuck = false; pull = travel() + 4; }
    syncButtons(); kick();
  };
  let lastDueDate = 0;
  const tuck = () => {
    if (seq) return;
    out = false; lift = Math.min(lift, 1);
    if (RM) { y = 0; lift = 0; render(); return; }
    tuckSeq = true; stuck = false; kick();
    say("Card tucked back into the pocket.");
  };
  let tuckSeq = false;

  /* ---------- loop ---------- */
  const settled = () => !drag && !seq && !tuckSeq && pull === null && (stuck || vy === 0) && Math.abs(liftV) < 0.002 && Math.abs((out ? 1 : 0) - lift) < 0.002;
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt;
    while (acc >= STEP) {
      if (pull !== null && y >= travel() - 0.5) pull = null;
      if (tuckSeq) { y = Math.max(0, y - 700 * STEP * Math.min(1, y / 40 + 0.15)); vy = 0; stuck = true; if (y <= 0) tuckSeq = false; }
      step(STEP); acc -= STEP;
    }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet < 8 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  /* ---------- input ---------- */
  on(card, "pointerdown", (e) => {
    if (e.button > 0 || seq) return;
    e.preventDefault(); card.focus({ preventScroll: true, focusVisible: false });
    tuckSeq = false; pull = null;
    drag = { id: e.pointerId, y0: e.clientY, x: e.clientX, base: y, target: y, vx: 0, t: performance.now() };
    try { card.setPointerCapture(e.pointerId); } catch {}
    card.classList.add("is-drag"); kick();
  });
  on(card, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now(), dts = Math.max(0.004, (now - drag.t) / 1000);
    drag.vx = drag.vx * 0.6 + ((e.clientX - drag.x) / dts) * 0.4; drag.x = e.clientX; drag.t = now;
    drag.target = clamp(drag.base + (drag.y0 - e.clientY), -10, travel() + 30);
    if (RM) { y = clamp(drag.target, 0, travel()); }
    kick();
  });
  const up = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    try { card.releasePointerCapture(drag.id); } catch {}
    drag = null; card.classList.remove("is-drag");
    if (y > travel() - 30) { stuck = false; pull = travel() + 4; }   // nearly out: it slips free
    if (RM && y >= travel()) { out = true; lift = 1; onOut(); }
    kick();
  };
  on(card, "pointerup", up); on(card, "pointercancel", up); on(card, "lostpointercapture", up);
  on(card, "keydown", (e) => {
    if (seq) return;
    let v = null;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") v = y + travel() / 6;
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") v = y - travel() / 6;
    else if (e.key === "End") v = travel(); else if (e.key === "Home") { e.preventDefault(); tuck(); return; }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (out) doStamp(); else v = travel(); }
    if (v === null) return;
    e.preventDefault();
    y = clamp(v, 0, travel()); vy = 0; stuck = true;
    if (y >= travel() - 0.5 && RM) { out = true; lift = 1; onOut(); }
    kick();
  });
  on(stampBtn, "click", doStamp);
  on(tuckBtn, "click", tuck);

  /* ---------- lifecycle ---------- */
  stamps = HISTORY.map(([d, n], i) => { const s = newStamp(i, d, n, 0.55 + rnd() * 0.45); if (rnd() < 0.3) { s.ghost = 0.18; s.gdx = (rnd() - 0.5) * 2; s.gdy = (rnd() - 0.5); } return s; });
  const ro = new ResizeObserver(layout); ro.observe(desk);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  let alive = true;
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('700 14px "Geist Mono"'), document.fonts.load('italic 500 15px "Fraunces"')]).then(() => { if (alive && tooth) redrawInk(); }).catch(() => {});
  layout(); syncButtons();

  return () => {
    alive = false;
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT); clearTimeout(sayT);
    if (drag) { try { card.releasePointerCapture(drag.id); } catch {} drag = null; }
  };
}
