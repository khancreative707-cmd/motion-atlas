import { clamp, reduced } from "../../js/core.js";

// Sticky-note Peel — a to-do board where "done" means peeling the note off. A sticky note is only glued along
// its top band, so you peel it from the bottom: the paper curls around a small radius at the fold and the free
// part rises toward you (rows are projected with perspective, the back of the paper shows once it turns over).
// The fold follows your finger on a spring (paper lags and overshoots a touch). When the fold reaches the glue
// band the paper stops coming away and the adhesive stretches into strands instead; pull past its limit and it
// lets go, the note flutters off the board (drag + tilt lift + restoring torque). Let go early and it re-sticks.

const STEP = 1 / 240;
const F = 900;           // camera focal length (px)
const SNAP = 30;         // adhesive stretch (px) before it lets go
const TONES = { lime: ["#d0ff41", "#bfe936"], cream: ["#f1e8c4", "#e2d7ab"], ash: ["#e1ded3", "#cfcbbd"] };

export default function mount(root) {
  const host = root.querySelector(".ma-sticky-note-peel");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const undoBtn = q("[data-sp-undo]"), readout = q("[data-sp-readout]"), live = q("[data-sp-live]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 60); };
  const gone = [];

  const notes = [...host.querySelectorAll("[data-sp-note]")].map((el, i) => {
    const slot = el.parentElement, tone = TONES[slot.dataset.tone] || TONES.cream;
    const c = document.createElement("canvas"); c.className = "sp-c"; c.setAttribute("aria-hidden", "true"); slot.appendChild(c);
    const text = el.querySelector(".sp-txt").textContent.trim(), meta = el.querySelector(".sp-meta").textContent.trim();
    el.setAttribute("aria-label", `${text}. Peel off to mark done.`);
    return { i, el, slot, c, ctx: c.getContext("2d"), tone, text, meta, W: 0, H: 0, A: 0, M: 0, dpr: 1, front: null, back: null,
      f: 0, fv: 0, ft: 0, e: 0, ev: 0, drag: null, hover: false, auto: false, state: "stuck", fl: null };
  });

  /* ---------- paper ---------- */
  const paint = (n) => {
    const { W, H, dpr } = n;
    const mk = () => { const c = document.createElement("canvas"); c.width = Math.ceil(W * dpr); c.height = Math.ceil(H * dpr); const x = c.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); return [c, x]; };
    const [fc, f] = mk();
    const g = f.createLinearGradient(0, 0, 0, H); g.addColorStop(0, n.tone[0]); g.addColorStop(1, n.tone[1]);
    f.fillStyle = g; f.fillRect(0, 0, W, H);
    f.fillStyle = "rgba(255,255,255,.18)"; f.fillRect(0, 0, W, n.A);                 // glue band reads a little glossier
    f.fillStyle = "rgba(23,23,20,.06)"; f.fillRect(0, n.A - 0.5, W, 1);
    f.fillStyle = "#171714"; f.textBaseline = "alphabetic";
    const fs = Math.round(clamp(W * 0.105, 14, 22));
    f.font = `italic 500 ${fs}px Fraunces, Georgia, serif`;
    // wrap
    const words = n.text.split(" "), lines = []; let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (f.measureText(t).width > W * 0.8 && line) { lines.push(line); line = w; } else line = t; }
    lines.push(line);
    lines.slice(0, 4).forEach((l, k) => f.fillText(l, W * 0.1, n.A + fs * 1.25 + k * fs * 1.12));
    f.font = `500 ${Math.round(clamp(W * 0.05, 9, 11))}px "Geist Mono", ui-monospace, monospace`;
    if ("letterSpacing" in f) f.letterSpacing = "1.2px";
    f.globalAlpha = 0.6; f.fillText(n.meta.toUpperCase(), W * 0.1, H - W * 0.09); f.globalAlpha = 1;
    const [bc, b] = mk();
    // flat colour: rows of the back are drawn mirrored, so any vertical gradient here would saw-tooth into bands
    b.fillStyle = n.tone[1]; b.fillRect(0, 0, W, H); b.fillStyle = "rgba(23,23,20,.1)"; b.fillRect(0, 0, W, H);
    n.front = fc; n.back = bc;
  };

  /* ---------- geometry ---------- */
  const lift = (n, f) => clamp(1.25 + 1.5 * ((n.H - f) / n.H), 1.25, 2.55);   // how far the free part turns up
  const R = (n) => n.W * 0.07;
  // section point along the paper at arc length s (from the top), fold at f, returns {y, z, a}
  const at = (n, f, s) => {
    if (s <= f) return { y: s, z: 0, a: 0 };
    const r = R(n), Th = lift(n, f), u = s - f;
    if (u <= r * Th) { const a = u / r; return { y: f + r * Math.sin(a), z: r * (1 - Math.cos(a)), a }; }
    const v = u - r * Th;
    return { y: f + r * Math.sin(Th) + v * Math.cos(Th), z: r * (1 - Math.cos(Th)) + v * Math.sin(Th), a: Th };
  };
  const proj = (n, y, z) => { const k = F / (F - z); return { y: n.H / 2 + (y - n.H / 2) * k, k }; };
  const edgeY = (n, f) => { const p = at(n, f, n.H); return proj(n, p.y, p.z).y; };
  const solveF = (n, ye) => {
    let lo = n.A, hi = n.H;
    if (ye >= edgeY(n, hi)) return { f: hi, e: 0 };
    const yA = edgeY(n, lo);
    if (ye <= yA) return { f: lo, e: yA - ye };
    for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (edgeY(n, m) > ye) hi = m; else lo = m; }
    return { f: (lo + hi) / 2, e: 0 };
  };

  /* ---------- render ---------- */
  const draw = (n) => {
    const { ctx, W, H, M, dpr } = n;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, n.c.width, n.c.height);
    if (!n.front || n.state === "gone") return;
    ctx.setTransform(dpr, 0, 0, dpr, M * dpr, M * dpr);
    const flat = n.state === "flying" || n.f >= H - 0.01;
    const f = flat ? H : n.f, peel = (H - f) / H;
    // contact shadow of the note on the board (only the stuck part casts a tight one)
    ctx.fillStyle = "rgba(0,0,0,.16)"; ctx.fillRect(1, 2, W, f);
    if (!flat) {
      // soft shadow under the lifted paper
      const g = ctx.createLinearGradient(0, f - 4, 0, H + 6);
      g.addColorStop(0, `rgba(0,0,0,${(0.22 * Math.min(1, peel * 3)).toFixed(3)})`); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(2, f - 4, W - 4, H - f + 8);
    }
    const sx = (v) => v * dpr;
    ctx.drawImage(n.front, 0, 0, n.front.width, sx(Math.max(1, f)), 0, 0, W, Math.max(1, f));
    if (flat) return;
    // adhesive strands while the glue is being stretched
    if (n.e > 0.5) {
      const p = at(n, f, f + R(n) * 0.6), pp = proj(n, p.y, p.z);
      ctx.strokeStyle = "rgba(255,255,255,.55)";
      for (let k = 0; k < 9; k++) {
        const x = W * (0.08 + 0.84 * (k / 8)) + Math.sin(k * 7.1) * 3, th = Math.max(0.3, 1.6 - n.e / SNAP * 1.3);
        ctx.lineWidth = th; ctx.beginPath(); ctx.moveTo(x, f); ctx.quadraticCurveTo(x + Math.sin(k) * 2, (f + pp.y) / 2 + n.e * 0.1, x, pp.y - n.e * 0.4); ctx.stroke();
      }
    }
    // curled + lifted part, row by row toward the edge (nearer rows drawn last)
    const STEPS = Math.ceil((H - f) / 1.5);
    let prev = proj(n, f, 0);
    for (let k = 1; k <= STEPS; k++) {
      const s0 = f + ((k - 1) / STEPS) * (H - f), s1 = f + (k / STEPS) * (H - f);
      const p = at(n, f, s1), q1 = proj(n, p.y, p.z);
      // snap each row to whole device pixels (+1px overlap) so anti-aliased seams can't show the shadow through
      const t0 = Math.floor(Math.min(prev.y, q1.y) * dpr), t1 = Math.ceil(Math.max(prev.y, q1.y) * dpr) + 1;
      const top = t0 / dpr, hgt = (t1 - t0) / dpr, kk = (prev.k + q1.k) / 2;
      const back = p.a > Math.PI / 2;
      const img = back ? n.back : n.front;
      ctx.drawImage(img, 0, sx(s0), img.width, Math.max(1, sx(s1 - s0)), W / 2 - (W / 2) * kk, top, W * kk, hgt);
      const shade = back ? 0.06 : 0.3 * Math.sin(Math.min(p.a, Math.PI / 2));
      const light = back ? 0.1 * Math.max(0, -Math.cos(p.a)) : 0;
      // shading fills the row's exact height (no overlap), or overlapping rows would band
      const hx = Math.max(0, hgt - 1 / dpr);
      if (shade > 0.01) { ctx.fillStyle = `rgba(0,0,0,${shade.toFixed(3)})`; ctx.fillRect(W / 2 - (W / 2) * kk, top, W * kk, hx); }
      if (light > 0.01) { ctx.fillStyle = `rgba(255,255,255,${light.toFixed(3)})`; ctx.fillRect(W / 2 - (W / 2) * kk, top, W * kk, hx); }
      prev = q1;
    }
  };

  /* ---------- physics ---------- */
  const stepNote = (n, h) => {
    if (n.state === "flying") {
      const fl = n.fl, g = 1300, sp = Math.hypot(fl.vx, fl.vy), face = 0.6 + 0.4 * Math.cos(fl.psi);
      fl.vy += (g - 0.03 * face * fl.vy * Math.abs(fl.vy)) * h;
      fl.vx += (3 * Math.sin(fl.psi) * Math.max(0, fl.vy) - 1.6 * fl.vx) * h;
      fl.wpsi += (-(16 + sp * 0.03) * fl.psi - 0.8 * fl.wpsi - 0.01 * fl.vx) * h; fl.psi = clamp(fl.psi + fl.wpsi * h, -1.3, 1.3);
      fl.phi += (fl.wphi += (-0.5 * fl.wphi + 0.005 * fl.vx) * h) * h;
      fl.x += fl.vx * h; fl.y += fl.vy * h; fl.t += h;
      return;
    }
    if (n.state !== "stuck") return;
    let target = n.H, e = 0;
    if (n.drag) { const r = solveF(n, n.drag.y + n.drag.off); target = r.f; e = r.e; }
    else if (n.auto) { n.autoY -= 520 * h; const r = solveF(n, n.autoY); target = r.f; e = r.e; }
    else if (n.hover) target = n.H - n.H * 0.07;
    const k = n.drag || n.auto ? 700 : 300, z = n.drag || n.auto ? 0.55 : 0.3;
    n.fv += (k * (target - n.f) - 2 * z * Math.sqrt(k) * n.fv) * h; n.f += n.fv * h;
    if (n.f > n.H) { n.f = n.H; n.fv = Math.min(0, n.fv) * -0.2; }
    if (n.f < n.A) { n.f = n.A; n.fv = 0; }
    n.ev += (500 * (e - n.e) - 2 * 0.7 * Math.sqrt(500) * n.ev) * h; n.e = Math.max(0, n.e + n.ev * h);
    if (n.e > SNAP) letGo(n);
  };

  const letGo = (n) => {
    const vx = n.drag ? clamp(n.drag.vx * 0.5, -300, 300) : (n.i % 2 ? -60 : 60), vy = n.drag ? clamp(n.drag.vy * 0.4, -420, 60) : -260;
    if (n.drag) { try { n.el.releasePointerCapture(n.drag.id); } catch {} n.drag = null; n.el.classList.remove("is-drag"); }
    n.auto = false; n.state = "flying"; n.e = 0; n.f = n.H;
    n.fl = { x: 0, y: -8, vx, vy, phi: 0, wphi: vx * 0.004, psi: 0.5 * Math.sign(vx || 1), wpsi: 2, t: 0 };
    n.el.classList.add("is-gone"); n.el.setAttribute("aria-hidden", "true"); n.el.tabIndex = -1;
    gone.push(n);
    syncUI();
    say(`Done: ${n.text}.`);
    host.dispatchEvent(new CustomEvent("sp:done", { bubbles: true, detail: { text: n.text } }));
    // move focus to the next note still on the board
    const nx = notes.find((m) => m.state === "stuck");
    if (document.activeElement === n.el || !host.contains(document.activeElement)) (nx ? nx.el : undoBtn).focus({ preventScroll: true });
    if (RM) { n.state = "gone"; n.c.style.visibility = "hidden"; }
  };

  const syncUI = () => {
    const left = notes.filter((n) => n.state === "stuck").length;
    readout.textContent = left ? `${left} to do` : "all done";
    host.classList.toggle("is-empty", left === 0);
    undoBtn.disabled = gone.length === 0;
  };

  /* ---------- loop ---------- */
  const moving = (n) => n.state === "flying" || n.drag || n.auto || Math.abs(n.fv) > 0.05 || Math.abs((n.hover ? n.H * 0.93 : n.H) - n.f) > 0.05 || n.e > 0.05 || Math.abs(n.ev) > 0.05 || n.press > 0;
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    const act = notes.filter(moving);
    if (RM) {
      for (const n of act) {
        if (n.state !== "stuck") continue;
        if (n.auto) { letGo(n); continue; }
        if (n.drag) { const r = solveF(n, n.drag.y + n.drag.off); n.f = r.f; n.e = r.e; if (n.e > SNAP) letGo(n); } else { n.f = n.H; n.e = 0; }
        n.fv = n.ev = 0; n.press = 0;
      }
    } else {
      acc += dt;
      while (acc >= STEP) { for (const n of act) { stepNote(n, STEP); if (n.press > 0) n.press = Math.max(0, n.press - STEP * 3.2); } acc -= STEP; }
    }
    for (const n of act) {
      if (n.state === "flying") {
        const fl = n.fl;
        n.c.style.transform = `translate3d(${fl.x.toFixed(1)}px, ${fl.y.toFixed(1)}px, 0) rotate(${fl.phi.toFixed(4)}rad) perspective(700px) rotateY(${(fl.psi * 0.8).toFixed(4)}rad) rotateX(${(fl.psi * 0.4).toFixed(4)}rad)`;
        const hb = host.getBoundingClientRect(), sb = n.slot.getBoundingClientRect();
        if (sb.top + fl.y - 60 > hb.bottom || fl.t > 5) { n.state = "gone"; n.c.style.transform = ""; n.c.style.visibility = "hidden"; }
        if (n.fl && n.fl.t < 0.02) draw(n);
      } else {
        if (n.press > 0) { const s = 1 + 0.12 * n.press * n.press; n.c.style.transform = `scale(${s.toFixed(4)})`; n.c.style.opacity = String(Math.min(1, (1 - n.press) * 3)); }
        else { n.c.style.transform = ""; n.c.style.opacity = ""; }
        draw(n);
      }
    }
    quiet = act.length ? 0 : quiet + 1;
    if (quiet < 4 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  /* ---------- input ---------- */
  notes.forEach((n) => {
    const local = (e) => e.clientY - n.slot.getBoundingClientRect().top;
    on(n.el, "pointerdown", (e) => {
      if (e.button > 0 || n.state !== "stuck") return;
      e.preventDefault(); n.el.focus({ preventScroll: true, focusVisible: false });
      const y = local(e), ye = edgeY(n, n.f);
      // grab from wherever you touched; the bottom edge keeps its offset from the finger
      n.drag = { id: e.pointerId, y, off: ye - y, vx: 0, vy: 0, x: e.clientX, py: y, t: performance.now() };
      try { n.el.setPointerCapture(e.pointerId); } catch {}
      n.el.classList.add("is-drag"); kick();
    });
    on(n.el, "pointermove", (e) => {
      if (!n.drag || e.pointerId !== n.drag.id) { if (e.pointerType === "mouse" && !n.hover && n.state === "stuck") { n.hover = true; kick(); } return; }
      const y = local(e), now = performance.now(), dts = Math.max(0.004, (now - n.drag.t) / 1000);
      n.drag.vx = n.drag.vx * 0.5 + ((e.clientX - n.drag.x) / dts) * 0.5; n.drag.vy = n.drag.vy * 0.5 + ((y - n.drag.py) / dts) * 0.5;
      n.drag.x = e.clientX; n.drag.py = y; n.drag.t = now; n.drag.y = y; kick();
    });
    on(n.el, "pointerleave", () => { if (n.hover) { n.hover = false; kick(); } });
    const up = (e) => {
      if (!n.drag || (e && e.pointerId !== n.drag.id)) return;
      const moved = Math.abs(n.drag.y - (edgeY(n, n.H) - n.drag.off));
      try { n.el.releasePointerCapture(n.drag.id); } catch {}
      n.drag = null; n.el.classList.remove("is-drag");
      if (moved < 3 || n.f < n.A + (n.H - n.A) * 0.45) startAuto(n);   // a tap, or a peel past halfway, carries on by itself
      kick();
    };
    on(n.el, "pointerup", up); on(n.el, "pointercancel", up); on(n.el, "lostpointercapture", up);
    on(n.el, "keydown", (e) => { if (e.key === "Enter" || e.key === " " || e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); startAuto(n); } });
  });
  const startAuto = (n) => { if (n.state !== "stuck" || n.auto) return; n.auto = true; n.autoY = Math.min(edgeY(n, n.f), edgeY(n, n.H)); kick(); };

  on(undoBtn, "click", () => {
    const n = gone.pop(); if (!n) return;
    n.state = "stuck"; n.fl = null; n.f = n.H; n.fv = 0; n.e = n.ev = 0; n.auto = false;
    n.c.style.visibility = ""; n.c.style.transform = ""; n.press = RM ? 0 : 1;
    n.el.classList.remove("is-gone"); n.el.removeAttribute("aria-hidden"); n.el.tabIndex = 0;
    syncUI(); draw(n); kick();
    say(`Stuck back: ${n.text}.`);
    n.el.focus({ preventScroll: true });
  });

  /* ---------- layout + lifecycle ---------- */
  const layout = () => {
    for (const n of notes) {
      const r = n.slot.getBoundingClientRect();
      if (!r.width) continue;
      n.W = n.slot.offsetWidth; n.H = n.slot.offsetHeight; n.A = Math.round(n.H * 0.2); n.M = Math.round(n.W * 0.32);
      n.dpr = Math.min(1.5, window.devicePixelRatio || 1);
      n.c.width = Math.ceil((n.W + 2 * n.M) * n.dpr); n.c.height = Math.ceil((n.H + 2 * n.M) * n.dpr);
      Object.assign(n.c.style, { left: -n.M + "px", top: -n.M + "px", width: n.W + 2 * n.M + "px", height: n.H + 2 * n.M + "px" });
      if (n.state === "stuck" && !n.drag) n.f = n.H;
      paint(n); draw(n);
    }
  };
  const ro = new ResizeObserver(layout); ro.observe(q("[data-sp-board]"));
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  let alive = true;
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('italic 500 18px "Fraunces"'), document.fonts.load('500 10px "Geist Mono"')]).then(() => { if (alive) layout(); }).catch(() => {});
  layout(); syncUI();

  return () => {
    alive = false;
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    notes.forEach((n) => { if (n.drag) { try { n.el.releasePointerCapture(n.drag.id); } catch {} } n.c.remove(); });
  };
}
