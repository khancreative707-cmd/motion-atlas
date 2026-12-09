import { spring, springs, springToLinear, clamp, reduced } from "../../js/core.js";

/** Simulate a 0 → 1 step with the same integrator as core.js spring (60fps, 4 sub-steps). */
function simulate({ stiffness, damping, mass }) {
  const xs = [0]; let x = 0, v = 0; const dt = 1 / 60, n = 4, h = dt / n;
  for (let i = 0; i < 300; i++) {
    for (let k = 0; k < n; k++) { const f = -stiffness * (x - 1) - damping * v; v += (f / mass) * h; x += v * h; }
    xs.push(x);
    if (i > 20 && Math.abs(v) < 0.002 && Math.abs(x - 1) < 0.001) break;
  }
  let last = 0;
  xs.forEach((p, i) => { if (Math.abs(p - 1) > 0.01) last = i; });
  const max = Math.max(...xs), min = Math.min(...xs);
  return { xs, settle: (last + 1) / 60, overshoot: Math.max(0, max - 1), min, max };
}

export default function mount(root) {
  const el = root.querySelector(".ma-spring-lab");
  if (!el) return () => {};
  const track = el.querySelector(".msl-track");
  const ball = el.querySelector(".msl-ball");
  const core = el.querySelector(".msl-ball-core");
  const marker = el.querySelector(".msl-target");
  const canvas = el.querySelector(".msl-plot");
  const wrap = el.querySelector(".msl-plot-wrap");
  const settleOut = el.querySelector(".msl-settle"), overOut = el.querySelector(".msl-over");
  const code = el.querySelector(".msl-code");
  const copyBtn = el.querySelector(".msl-copy"), copyLabel = el.querySelector(".msl-copy-label");
  const presetBtns = [...el.querySelectorAll("[data-preset]")];
  const inputs = Object.fromEntries([...el.querySelectorAll("[data-param]")].map((i) => [i.dataset.param, i]));
  const outs = Object.fromEntries([...el.querySelectorAll(".msl-out")].map((o) => [o.dataset.for, o]));
  const ctx = canvas.getContext("2d");
  const offs = [];
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  const timers = [];

  let params = { ...springs.snappy };
  let sim = simulate(params);
  let colors = {};
  let playStart = -1;
  let x = 0, target = 0;

  // ---------- geometry ----------
  const range = () => {
    const w = track.clientWidth, b = ball.offsetWidth, pad = 14;
    return { min: pad, max: Math.max(pad, w - pad - b), b };
  };
  const render = (v) => {
    x = v;
    const vel = s ? s.velocity : 0;
    const k = reduced() ? 0 : clamp(Math.abs(vel) / 4200, 0, 0.24);
    ball.style.transform = `translate3d(${v}px, 0, 0)`;
    core.style.transform = `scale(${1 + k}, ${1 - k * 0.6})`;
    drawPlot();
  };
  const make = (from) => spring(from, { ...params, onUpdate: render, onRest: () => { playStart = -1; core.style.transform = ""; drawPlot(); } });
  let s = null;
  s = make(0);

  const moveTo = (px) => {
    const { min, max } = range();
    target = clamp(px, min, max);
    const pct = Math.round(((target - min) / Math.max(1, max - min)) * 100);
    track.setAttribute("aria-valuenow", String(pct));
    marker.style.transform = `translate3d(${target + range().b / 2}px, 0, 0)`;
    playStart = performance.now();
    s.set(target);
  };
  const moveToPct = (p) => { const { min, max } = range(); moveTo(min + (max - min) * p); };

  // ---------- plot ----------
  const readColors = () => {
    const cs = getComputedStyle(el);
    const g = (n, f) => cs.getPropertyValue(n).trim() || f;
    colors = { brand: g("--ma-fg", "#f2f1ea"), dot: g("--ma-signal", "#d0ff41"), accent: g("--ma-fg-subtle", "#8a877b"), grid: g("--ma-border", "rgba(255,255,255,.08)"), strong: g("--ma-border-strong", "rgba(255,255,255,.16)"), text: g("--ma-fg-subtle", "#888"), font: g("--ma-font-mono", "monospace") };
  };
  const size = () => {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = wrap.clientWidth, h = wrap.clientHeight;
    canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    readColors();
    drawPlot();
  };
  function drawPlot() {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h || !colors.brand) return;
    ctx.clearRect(0, 0, w, h);
    const L = 34, R = 14, T = 40, B = 24;
    const span = Math.max(0.6, Math.min(5, sim.settle * 1.15));
    const yMin = Math.min(-0.08, sim.min - 0.05), yMax = Math.max(1.15, sim.max + 0.08);
    const X = (t) => L + (t / span) * (w - L - R);
    const Y = (v) => T + (1 - (v - yMin) / (yMax - yMin)) * (h - T - B);
    ctx.font = `10px ${colors.font}`;
    ctx.textBaseline = "middle";
    // time grid
    const stepT = span > 2.5 ? 0.5 : span > 1.2 ? 0.25 : 0.1;
    ctx.lineWidth = 1;
    for (let t = 0; t <= span + 1e-6; t += stepT) {
      ctx.strokeStyle = colors.grid; ctx.beginPath(); ctx.moveTo(X(t), T - 8); ctx.lineTo(X(t), h - B); ctx.stroke();
      ctx.fillStyle = colors.text; ctx.textAlign = "center";
      ctx.fillText(`${Math.round(t * 1000)}`, X(t), h - B + 12);
    }
    // value guides: 0 and target (1)
    ctx.textAlign = "right";
    [[0, "0"], [1, "1"]].forEach(([v, lab]) => {
      ctx.strokeStyle = v === 1 ? colors.strong : colors.grid;
      ctx.setLineDash(v === 1 ? [4, 4] : []);
      ctx.beginPath(); ctx.moveTo(L, Y(v)); ctx.lineTo(w - R, Y(v)); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = colors.text; ctx.fillText(lab, L - 8, Y(v));
    });
    ctx.textAlign = "right"; ctx.fillText("ms", L - 8, h - B + 12);
    // curve
    const pts = sim.xs.map((v, i) => [X(Math.min(span, i / 60)), Y(v)]);
    const end = [X(span), Y(1)];
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    pts.forEach(([px, py]) => ctx.lineTo(px, py));
    ctx.lineTo(end[0], end[1]);
    const grad = ctx.createLinearGradient(0, T, 0, h - B);
    ctx.save();
    ctx.lineTo(end[0], Y(0)); ctx.lineTo(pts[0][0], Y(0)); ctx.closePath();
    try { grad.addColorStop(0, colors.brand); grad.addColorStop(1, "transparent"); } catch (_) { grad.addColorStop(0, "#f2f1ea"); grad.addColorStop(1, "rgba(0,0,0,0)"); }
    ctx.globalAlpha = 0.07; ctx.fillStyle = grad; ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    pts.forEach(([px, py]) => ctx.lineTo(px, py));
    ctx.lineTo(end[0], end[1]);
    ctx.strokeStyle = colors.brand; ctx.lineWidth = 1.75; ctx.lineJoin = "round"; ctx.stroke();
    // settle marker
    const sx = X(Math.min(span, sim.settle));
    ctx.strokeStyle = colors.accent; ctx.globalAlpha = 0.6; ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(sx, T - 8); ctx.lineTo(sx, h - B); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    // playhead
    if (playStart >= 0) {
      const e = (performance.now() - playStart) / 1000;
      if (e <= span) {
        const i = Math.min(sim.xs.length - 1, Math.round(e * 60));
        const px = X(e), py = Y(sim.xs[i] ?? 1);
        ctx.strokeStyle = colors.strong; ctx.beginPath(); ctx.moveTo(px, T - 8); ctx.lineTo(px, h - B); ctx.stroke();
        ctx.fillStyle = colors.dot; ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#171714"; ctx.lineWidth = 1.25; ctx.stroke(); ctx.lineWidth = 1;
      }
    }
  }

  // ---------- params ----------
  const fillRange = (i) => i.style.setProperty("--p", `${((i.value - i.min) / (i.max - i.min)) * 100}%`);
  const syncUI = () => {
    Object.entries(inputs).forEach(([k, i]) => { i.value = params[k]; outs[k].textContent = String(params[k]); fillRange(i); });
    const match = Object.entries(springs).find(([, p]) => p.stiffness === params.stiffness && p.damping === params.damping && p.mass === params.mass);
    presetBtns.forEach((b) => b.setAttribute("aria-checked", String(!!match && b.dataset.preset === match[0])));
    sim = simulate(params);
    settleOut.textContent = `${Math.round(sim.settle * 1000)}ms`;
    overOut.textContent = `${(sim.overshoot * 100).toFixed(sim.overshoot < 0.1 ? 1 : 0)}%`;
    const { easing, duration } = springToLinear(params);
    code.textContent = `transition: transform ${duration}ms ${easing};`;
    copyBtn.dataset.css = code.textContent;
  };
  const rebuild = () => {
    const vel = s.velocity, moving = Math.abs(target - s.value) > 0.5 || Math.abs(vel) > 1;
    s.stop();
    s = make(s.value);
    if (moving) s.set(target, { velocity: vel });
  };
  const applyParams = (p, kick) => {
    params = { stiffness: +p.stiffness, damping: +p.damping, mass: +p.mass };
    syncUI(); rebuild(); drawPlot();
    if (kick) { const { min, max } = range(); moveToPct(x > (min + max) / 2 ? 0.12 : 0.85); }
  };

  on(el.querySelector(".msl-presets"), "click", (e) => {
    const b = e.target.closest("[data-preset]");
    if (b) applyParams(springs[b.dataset.preset], true);
  });
  on(el.querySelector(".msl-presets"), "keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = Math.max(0, presetBtns.findIndex((b) => b === document.activeElement));
    const b = presetBtns[(i + (e.key === "ArrowRight" ? 1 : presetBtns.length - 1)) % presetBtns.length];
    b.focus(); applyParams(springs[b.dataset.preset], true);
  });
  Object.values(inputs).forEach((i) => on(i, "input", () => applyParams({ ...params, [i.dataset.param]: +i.value }, false)));
  Object.values(inputs).forEach((i) => on(i, "change", () => { const { min, max } = range(); moveToPct(x > (min + max) / 2 ? 0.12 : 0.85); }));

  // ---------- track ----------
  on(track, "pointerdown", (e) => {
    const r = track.getBoundingClientRect();
    track.classList.add("is-used");
    moveTo(e.clientX - r.left - range().b / 2);
  });
  on(track, "keydown", (e) => {
    const { min, max } = range(), stepPx = (max - min) / 10;
    const map = { ArrowRight: stepPx, ArrowUp: stepPx, ArrowLeft: -stepPx, ArrowDown: -stepPx };
    if (e.key in map) { e.preventDefault(); track.classList.add("is-used"); moveTo(target + map[e.key]); }
    else if (e.key === "Home") { e.preventDefault(); moveTo(min); }
    else if (e.key === "End") { e.preventDefault(); moveTo(max); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); moveTo(target > (min + max) / 2 ? min : max); }
  });

  // ---------- copy ----------
  const copy = async (text) => {
    try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch (_) { /* fallback */ }
    try {
      const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", "");
      ta.style.cssText = "position:absolute;left:-9999px;opacity:0"; el.append(ta); ta.select();
      const ok = document.execCommand && document.execCommand("copy"); ta.remove(); return !!ok;
    } catch (_) { return false; }
  };
  on(copyBtn, "click", async () => {
    const ok = await copy(copyBtn.dataset.css || code.textContent);
    copyBtn.classList.toggle("is-done", ok);
    copyLabel.textContent = ok ? "Copied to clipboard" : "Select the code above";
    timers.push(setTimeout(() => { copyBtn.classList.remove("is-done"); copyLabel.textContent = "Copy CSS linear()"; }, 1600));
  });

  // ---------- boot ----------
  const ro = new ResizeObserver(() => {
    size();
    const { min, max } = range();
    if (target < min || target > max || target === 0) { s.jump(clamp(target || min, min, max)); target = s.value; }
    marker.style.transform = `translate3d(${target + range().b / 2}px, 0, 0)`;
  });
  ro.observe(wrap); ro.observe(track);
  offs.push(() => ro.disconnect());
  const mo = new MutationObserver(() => { readColors(); drawPlot(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  offs.push(() => mo.disconnect());

  syncUI();
  s.jump(range().min); target = range().min;
  size();
  if (!reduced()) timers.push(setTimeout(() => moveToPct(0.78), 450));
  else moveToPct(0.78);

  return () => {
    offs.forEach((f) => f());
    timers.forEach(clearTimeout);
    s.stop();
  };
}
