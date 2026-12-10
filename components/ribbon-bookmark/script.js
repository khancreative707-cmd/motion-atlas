import { clamp, reduced } from "../../js/core.js";

// Ribbon Bookmark — a satin ribbon sewn into the headband of a reading pane keeps your place.
// The ribbon is a verlet chain of fixed length hanging from the headband. It is clamped between the pages at the
// marked paragraph: the node whose arc length matches the way there (chord × 1.03, so it lies slightly slack) is
// held at that line, and the rest of the ribbon is free below it, a tail with a swallow-tail cut. Scroll and the
// clamp point moves with the text: the ribbon is drawn up the page or off the bottom, and when the mark is scrolled
// away it leaves from the edge it went past. Marking a new paragraph releases the clamp, flicks the ribbon up and lets
// it flutter across — each segment is a flat plate with broadside drag much larger than edgewise drag, and each has a
// twist angle on its own damped spring, driven by its neighbours' lateral speed, so it shows its paler back as it
// turns — before a clamp spring that ramps up over 0.6 s lays it down on the new line.

const STEP = 1 / 120, N = 44;

export default function mount(root) {
  const host = root.querySelector(".ma-ribbon-bookmark");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const reader = q("[data-rb-reader]"), scroller = q("[data-rb-scroll]"), canvas = q("[data-rb-canvas]"), article = q("[data-rb-article]");
  const jump = q("[data-rb-jump]"), readout = q("[data-rb-readout]"), live = q("[data-rb-live]");
  const paras = [...article.querySelectorAll("p")];
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0;
  let W = 0, H = 0, dpr = 1, gx = 30, seg = 12, wR = 14;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 80); };

  const x = new Float32Array(N), y = new Float32Array(N), ox = new Float32Array(N), oy = new Float32Array(N), tw = new Float32Array(N), twv = new Float32Array(N);
  let mark = 1, clampK = 0, clampT = 1, grab = null;

  // margin buttons
  const marks = paras.map((p, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "rb-mark";
    b.setAttribute("aria-label", `Mark paragraph ${i + 1} with the ribbon`); b.setAttribute("aria-pressed", "false"); b.textContent = `§${i + 1}`;
    p.prepend(b); return b;
  });
  const pinY = () => { const p = paras[mark]; return p.offsetTop - scroller.scrollTop + 12; };

  /* ---------- physics ---------- */
  const step = (h) => {
    const py = pinY(), px = gx + 9;
    // where along the ribbon the clamp sits
    const chord = Math.hypot(px - gx, py - 0), s = py < 0 ? 0 : chord * 1.03;
    const k = clamp(Math.round(s / seg), 1, N - 5);
    clampK = k; clampT = Math.min(1, clampT + h / 0.6);
    const g = 900;
    for (let i = 1; i < N; i++) {
      let vx = x[i] - ox[i], vy = y[i] - oy[i];
      // plate drag: broadside (normal to the segment) much higher than edgewise
      const j = i - 1, sx = x[i] - x[j], sy = y[i] - y[j], sl = Math.hypot(sx, sy) || 1, tx = sx / sl, ty = sy / sl;
      const vt = vx * tx + vy * ty, vnx = vx - vt * tx, vny = vy - vt * ty;
      const flat = Math.abs(Math.cos(tw[i]));
      vx = vt * tx * 0.995 + vnx * (0.995 - 0.03 * flat); vy = vt * ty * 0.995 + vny * (0.995 - 0.03 * flat);
      ox[i] = x[i]; oy[i] = y[i]; x[i] += vx; y[i] += vy + g * h * h;
    }
    for (let it = 0; it < 10; it++) {
      x[0] = gx; y[0] = -4;
      for (let i = 1; i < N; i++) {
        const dx = x[i] - x[i - 1], dy = y[i] - y[i - 1], d = Math.hypot(dx, dy) || 1e-4, kk = (d - seg) / d, wa = i === 1 ? 0 : 0.5;
        x[i - 1] += dx * kk * wa; y[i - 1] += dy * kk * wa; x[i] -= dx * kk * (1 - wa); y[i] -= dy * kk * (1 - wa);
      }
      // satin has a little body: a soft skip-one link stops it folding into a zigzag
      for (let i = 2; i < N; i++) {
        const dx = x[i] - x[i - 2], dy = y[i] - y[i - 2], d = Math.hypot(dx, dy) || 1e-4, L = seg * 1.92;
        if (d < L) { const kk = ((d - L) / d) * 0.18, wa = i === 2 ? 0 : 0.5; x[i - 2] += dx * kk * wa; y[i - 2] += dy * kk * wa; x[i] -= dx * kk * (1 - wa); y[i] -= dy * kk * (1 - wa); }
      }
      // clamp between the pages
      const a = clampT * clampT * (3 - 2 * clampT) * 0.6;
      if (a > 0 && !grab) { x[k] += (px - x[k]) * a; y[k] += (Math.max(-60, py) - y[k]) * a; }
      if (grab) { x[grab.i] += (grab.x - x[grab.i]) * 0.6; y[grab.i] += (grab.y - y[grab.i]) * 0.6; }
      // the page: ribbon lies on it (can't go far left of the gutter fold)
      for (let i = 1; i < N; i++) if (x[i] < 4) x[i] = 4;
    }
    // twist: lateral speed difference between neighbours drives it, the satin wants to lie flat
    for (let i = 1; i < N - 1; i++) {
      const lat = ((x[i + 1] - ox[i + 1]) - (x[i - 1] - ox[i - 1])) / h;
      twv[i] += (-60 * tw[i] - 2 * 0.25 * Math.sqrt(60) * twv[i] + lat * 0.05 + (tw[i - 1] + tw[i + 1] - 2 * tw[i]) * 120) * h;
      tw[i] += twv[i] * h;
    }
    tw[N - 1] = tw[N - 2];
  };

  const flutterTo = (i, how) => {
    if (i === mark && how !== "init") return;
    mark = i;
    marks.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
    readout.textContent = `marked · §${i + 1}`;
    if (how !== "init") {
      const words = paras[i].textContent.replace(/^§\d+/, "").trim().split(/\s+/).slice(0, 6).join(" ");
      say(`Ribbon moved to paragraph ${i + 1}: “${words}…”`);
      host.dispatchEvent(new CustomEvent("rb:mark", { bubbles: true, detail: { index: i } }));
    }
    if (RM || how === "init") { clampT = 1; settle(); return; }
    // let go of the clamp and flick the ribbon up off the page
    clampT = -0.25;
    for (let k = 4; k < N; k++) { const f = k / N; oy[k] = y[k] + 7 * f; ox[k] = x[k] - 4 * f * Math.sin(k * 0.4); twv[k] += Math.sin(k * 0.5) * 14; }
    kick();
  };
  const settle = () => { for (let i = 0; i < 400; i++) step(STEP); for (let i = 0; i < N; i++) { ox[i] = x[i]; oy[i] = y[i]; tw[i] = 0; twv[i] = 0; } draw(); };

  /* ---------- render ---------- */
  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // shadow on the page
    ctx.lineCap = "butt"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(x[0] + 3, y[0] + 4); for (let i = 1; i < N; i++) ctx.lineTo(x[i] + 3, y[i] + 4);
    ctx.strokeStyle = "rgba(60,45,20,.18)"; ctx.lineWidth = wR * 0.9; ctx.stroke();
    // satin strip, quad by quad: width foreshortened by twist, back is a deeper tone, sheen moves with the twist
    for (let i = 0; i < N - 1; i++) {
      const dx = x[i + 1] - x[i], dy = y[i + 1] - y[i], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
      const i0 = Math.max(0, i - 1), d0x = x[i + 1] - x[i0], d0y = y[i + 1] - y[i0], d0 = Math.hypot(d0x, d0y) || 1, mx = -d0y / d0, my = d0x / d0;
      const c0 = Math.cos(tw[i]), c1 = Math.cos(tw[i + 1]), h0 = (wR / 2) * Math.max(0.12, Math.abs(c0)), h1 = (wR / 2) * Math.max(0.12, Math.abs(c1));
      const back = (c0 + c1) < 0, sheen = Math.sin((tw[i] + tw[i + 1]) / 2 + 0.5);
      const base = back ? [150, 186, 40] : [208, 255, 65], k = 0.82 + 0.18 * sheen;
      ctx.fillStyle = `rgb(${(base[0] * k) | 0},${(base[1] * k) | 0},${(base[2] * k) | 0})`;
      ctx.beginPath(); ctx.moveTo(x[i] + mx * h0, y[i] + my * h0); ctx.lineTo(x[i + 1] + nx * h1, y[i + 1] + ny * h1); ctx.lineTo(x[i + 1] - nx * h1, y[i + 1] - ny * h1); ctx.lineTo(x[i] - mx * h0, y[i] - my * h0); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.6; ctx.stroke();
      // woven edge lines
      ctx.strokeStyle = "rgba(60,80,0,.28)"; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(x[i] + mx * h0 * 0.8, y[i] + my * h0 * 0.8); ctx.lineTo(x[i + 1] + nx * h1 * 0.8, y[i + 1] + ny * h1 * 0.8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x[i] - mx * h0 * 0.8, y[i] - my * h0 * 0.8); ctx.lineTo(x[i + 1] - nx * h1 * 0.8, y[i + 1] - ny * h1 * 0.8); ctx.stroke();
    }
    // swallow-tail cut at the end
    { const i = N - 1, dx = x[i] - x[i - 1], dy = y[i] - y[i - 1], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, nx = -uy, ny = ux, hw = (wR / 2) * Math.max(0.12, Math.abs(Math.cos(tw[i])));
      ctx.fillStyle = Math.cos(tw[i]) < 0 ? "#96ba28" : "#c8f53c";
      ctx.beginPath(); ctx.moveTo(x[i] + nx * hw, y[i] + ny * hw); ctx.lineTo(x[i] + nx * hw + ux * 12, y[i] + ny * hw + uy * 12); ctx.lineTo(x[i] + ux * 5, y[i] + uy * 5); ctx.lineTo(x[i] - nx * hw + ux * 12, y[i] - ny * hw + uy * 12); ctx.lineTo(x[i] - nx * hw, y[i] - ny * hw); ctx.closePath(); ctx.fill(); }
    // the pinch where it goes between the pages: a short crease line across
    if (clampT > 0.6 && !grab) { const k = clampK; ctx.strokeStyle = "rgba(42,40,35,.35)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x[k] - wR * 0.7, y[k]); ctx.lineTo(x[k] + wR * 0.7, y[k]); ctx.stroke(); }
  };

  /* ---------- loop ---------- */
  const energy = () => { let e = grab ? 100 : clampT < 1 ? 100 : 0; for (let i = 0; i < N; i++) e += Math.abs(x[i] - ox[i]) + Math.abs(y[i] - oy[i]) + Math.abs(twv[i]) * 0.2; return e; };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (RM) { settle(); return; }
    acc += dt; let n = 0; while (acc >= STEP && n < 8) { step(STEP); acc -= STEP; n++; } if (n === 8) acc = 0;
    draw();
    quiet = energy() > 0.25 ? 0 : quiet + 1;
    if (quiet < 10 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  /* ---------- input ---------- */
  marks.forEach((b, i) => on(b, "click", () => flutterTo(i)));
  on(scroller, "scroll", () => { if (RM) settle(); else kick(); }, { passive: true });
  on(jump, "click", () => {
    const top = Math.max(0, paras[mark].offsetTop - 40);
    scroller.scrollTo({ top, behavior: RM ? "auto" : "smooth" });
    marks[mark].focus({ preventScroll: true });
    say(`Back to paragraph ${mark + 1}.`);
  });
  // drag the ribbon itself and drop it beside a paragraph
  const local = (e) => { const r = reader.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const near = (p) => { let best = -1, bd = 18 * 18; for (let i = 1; i < N; i++) { const d = (x[i] - p.x) ** 2 + (y[i] - p.y) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  let pid = null;
  on(reader, "pointerdown", (e) => {
    if (e.button > 0 || e.target.closest("button")) return;
    const p = local(e), i = near(p); if (i < 0) return;
    e.preventDefault(); grab = { i, x: p.x, y: p.y }; pid = e.pointerId;
    try { reader.setPointerCapture(pid); } catch {}
    reader.style.cursor = "grabbing"; kick();
  }, { capture: true });
  on(reader, "pointermove", (e) => {
    const p = local(e);
    if (grab && e.pointerId === pid) { grab.x = p.x; grab.y = p.y; kick(); return; }
    if (e.pointerType === "mouse") reader.style.cursor = near(p) >= 0 ? "grab" : "";
  });
  const up = (e) => {
    if (!grab || (e && e.pointerId !== pid)) return;
    try { reader.releasePointerCapture(pid); } catch {}
    const gy = grab.y + scroller.scrollTop; grab = null; pid = null; reader.style.cursor = "";
    // nearest paragraph to where it was let go
    let best = mark, bd = Infinity; paras.forEach((p, i) => { const d = Math.abs(p.offsetTop + 12 - gy); if (d < bd) { bd = d; best = i; } });
    if (best !== mark) flutterTo(best); else { clampT = 0.2; kick(); }
  };
  on(reader, "pointerup", up); on(reader, "pointercancel", up); on(reader, "lostpointercapture", up);

  /* ---------- layout + lifecycle ---------- */
  const layout = () => {
    if (!reader.getBoundingClientRect().width) return;
    W = reader.clientWidth; H = reader.clientHeight; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.ceil(W * dpr); canvas.height = Math.ceil(H * dpr);
    const pad = parseFloat(getComputedStyle(article).paddingLeft) || 60;
    gx = Math.max(16, pad - 26); wR = W < 520 ? 12 : 15;
    seg = (H * 1.7) / (N - 1);
    for (let i = 0; i < N; i++) { x[i] = ox[i] = gx; y[i] = oy[i] = i * seg; }
    flutterTo(mark, "init");
  };
  const ro = new ResizeObserver(layout); ro.observe(reader);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  layout();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0; clearTimeout(liveT);
    marks.forEach((b) => b.remove());
    if (pid !== null) { try { reader.releasePointerCapture(pid); } catch {} }
  };
}
