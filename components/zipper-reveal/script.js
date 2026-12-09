import { clamp, reduced } from "../../js/core.js";

// Zipper Reveal — a pocket you unzip. The pull tab drags a slider along interlocking teeth; behind it the two
// fabric edges part into an eye-shaped opening. Each edge is a tensioned string (1D wave equation, explicit
// integration) pushed open by the cloth's own spring and gravity, pinned shut at the sewn stop and wedged shut
// by the slider, so a fast tug ripples the cloth and the hanging tab swings as a damped pendulum.
// Friction holds the slider wherever you let go. The lining is clipped with a plain polygon (no SVG ids).

const N = 48;            // nodes per fabric edge
const C = 1.6;           // wave speed in pocket-widths / s
const DAMP = 4;          // cloth damping (1/s)
const WEDGE = 0.45;      // how steeply the slider's Y lets the edges part (px per px)
const OPEN_TOP = 0.40, OPEN_BOT = 0.46; // max opening of each edge, × pocket height
const PITCH = 7;         // tooth pitch (px)
const MARGIN = 24;       // stop inset from the pocket's ends
const STEP = 1 / 120;
const OPEN_AT = 0.97, CLOSE_AT = 0.9;
const BULGE = 2.2;      // the pocket wants to gape wider than it can; its seams (the cap) stop it

export default function mount(root) {
  const host = root.querySelector(".ma-zipper-reveal");
  if (!host) return () => {};
  const pocket = host.querySelector("[data-zr-pocket]");
  const lining = host.querySelector(".zr-lining");
  const svg = host.querySelector(".zr-teeth");
  const tapeT = svg.querySelector(".zr-tape-t"), tapeB = svg.querySelector(".zr-tape-b");
  const toothT = svg.querySelector(".zr-tooth-t"), toothB = svg.querySelector(".zr-tooth-b");
  const stop = svg.querySelector(".zr-stop");
  const slider = host.querySelector(".zr-slider");
  const pull = host.querySelector(".zr-pull");
  const readout = host.querySelector("[data-zr-readout]");
  const live = host.querySelector("[data-zr-live]");
  const zipBtn = host.querySelector("[data-zr-zip]");
  const copyBtn = host.querySelector("[data-zr-copy]");
  const codeEl = host.querySelector("[data-zr-code]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 0, H = 0, L = 1, y0 = 0, dx = 1, Atop = 0, Abot = 0;
  const ut = new Float32Array(N), vt = new Float32Array(N), ub = new Float32Array(N), vb = new Float32Array(N);
  let s = clamp(parseFloat(pocket.dataset.value) || 0, 0, 1), target = s, sv = 0, rate = 0;
  let theta = 0, omega = 0;
  let drag = null, open = false, raf = 0, last = 0, acc = 0, visible = true, quiet = 0, copyTimer = 0;

  const xAt = (i) => MARGIN + i * dx;
  const sliderX = () => MARGIN + s * L;

  // resting shape for the current slider position (used at mount, on resize and for reduced motion)
  const solveRest = () => {
    const sx = sliderX();
    for (let i = 0; i < N; i++) {
      const x = xAt(i);
      const base = x >= sx ? 0 : (4 * (x - MARGIN) * (sx - x)) / (L * L);
      const wedge = Math.max(0, sx - x) * WEDGE;
      ut[i] = Math.min(base * Atop * BULGE, wedge, Atop); ub[i] = Math.min(base * Abot * BULGE, wedge, Abot);
      vt[i] = vb[i] = 0;
    }
  };

  const layout = () => {
    const r = pocket.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const scale = H ? r.height / H : 1;
    W = r.width; H = r.height; y0 = H / 2;
    L = Math.max(40, W - MARGIN * 2); dx = L / (N - 1);
    Atop = Math.min(OPEN_TOP * H, y0 - 8); Abot = Math.min(OPEN_BOT * H, y0 - 6);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stop.setAttribute("d", `M${MARGIN - 7} ${y0 - 6}h5v12h-5zM${MARGIN + L + 2} ${y0 - 6}h5v12h-5z`);
    if (RM || !raf) solveRest();
    else for (let i = 0; i < N; i++) { ut[i] *= scale; ub[i] *= scale; }
    render();
  };

  /* ---------- physics ---------- */
  const K = C * C * (N - 1) * (N - 1); // c² / dx², independent of the pocket's size
  const accel = new Float32Array(N);
  const stepSide = (u, v, A, sx, h) => {
    const p = 8 * A * C * C * BULGE; // unconstrained, a fully open edge would peak at BULGE × A; the cap flattens it
    // Jacobi pass: every node's acceleration from the same snapshot (an in-place sweep blows up)
    for (let i = 1; i < N - 1; i++) accel[i] = K * (u[i - 1] - 2 * u[i] + u[i + 1]) + p - DAMP * v[i];
    for (let i = 1; i < N - 1; i++) {
      const x = xAt(i);
      if (x >= sx) { u[i] = 0; v[i] = 0; continue; }
      v[i] += accel[i] * h; u[i] += v[i] * h;
      const lim = Math.min((sx - x) * WEDGE, A);
      if (u[i] > lim) { u[i] = lim; if (v[i] > 0) v[i] = 0; }
      if (u[i] < 0) { u[i] = 0; if (v[i] < 0) v[i] = 0; }
    }
    u[0] = u[N - 1] = 0; v[0] = v[N - 1] = 0;
  };

  const step = (h) => {
    // slider: friction-coupled follower (drag is snappy, keyboard/button travel is a calm glide)
    const prevV = sv;
    const want = (target - s) * rate;
    sv = clamp(want, -2.4, 2.4);
    s = clamp(s + sv * h, 0, 1);
    if (Math.abs(target - s) < 1e-4) { s = target; sv = 0; }
    const ax = ((sv - prevV) / h) * L; // slider acceleration in px/s²
    // hanging pull tab: damped pendulum driven by the slider's acceleration
    const len = 30, g = 2000;
    omega += (-(g / len) * Math.sin(theta) - 3.2 * omega - (ax / len) * Math.cos(theta) * 0.6) * h;
    theta = clamp(theta + omega * h, -1.25, 1.25);
    const sx = sliderX();
    stepSide(ut, vt, Atop, sx, h);
    stepSide(ub, vb, Abot, sx, h);
  };

  /* ---------- render ---------- */
  const interp = (u, x) => {
    const f = clamp((x - MARGIN) / dx, 0, N - 1), i = Math.min(N - 2, Math.floor(f)), t = f - i;
    return u[i] * (1 - t) + u[i + 1] * t;
  };
  let shownPct = -1;
  const render = () => {
    if (!W) return;
    const sx = sliderX();
    let dT = "", dB = "", poly = "", back = "";
    for (let i = 0; i < N; i++) {
      const x = xAt(i).toFixed(1), yt = y0 - ut[i], yb = y0 + ub[i];
      dT += (i ? "L" : "M") + x + " " + yt.toFixed(1);
      dB += (i ? "L" : "M") + x + " " + yb.toFixed(1);
      const gap = Math.max(0, (yb - yt) / 2 - 3.5);
      poly += (i ? "," : "") + x + "px " + (y0 - gap).toFixed(1) + "px";
      back = "," + x + "px " + (y0 + gap).toFixed(1) + "px" + back;
    }
    tapeT.setAttribute("d", dT); tapeB.setAttribute("d", dB);
    lining.style.clipPath = `polygon(${poly}${back})`;
    // teeth: meshed (straddling the line) ahead of the slider, riding each edge behind it
    let tT = "", tB = "";
    const count = Math.floor(L / PITCH);
    for (let j = 0; j < count; j++) {
      const xt = MARGIN + (j + 0.25) * PITCH, xb = xt + PITCH / 2;
      const a = interp(ut, xt), b = interp(ub, xb);
      const yt = xt >= sx ? y0 - 5 : y0 - a - 6.5;
      const yb = xb >= sx ? y0 - 1.5 : y0 + b - 1;
      tT += `M${(xt - 2.1).toFixed(1)} ${yt.toFixed(1)}h4.2v6.5h-4.2z`;
      tB += `M${(xb - 2.1).toFixed(1)} ${yb.toFixed(1)}h4.2v6.5h-4.2z`;
    }
    toothT.setAttribute("d", tT); toothB.setAttribute("d", tB);
    slider.style.transform = `translate(${sx.toFixed(1)}px, ${y0.toFixed(1)}px)`;
    pull.style.transform = `rotate(${(-theta).toFixed(3)}rad)`;
    const pct = Math.round(s * 100);
    if (pct !== shownPct) {
      shownPct = pct;
      slider.setAttribute("aria-valuenow", String(pct));
      slider.setAttribute("aria-valuetext", pct === 0 ? "Zipped shut" : `${pct}% unzipped`);
      if (readout) readout.textContent = pct === 0 ? "zipped shut" : pct === 100 ? "wide open" : `${pct}% unzipped`;
      if (zipBtn) zipBtn.textContent = s >= 0.5 ? "Zip it up" : "Unzip it";
      syncOpen();
    }
  };

  const say = (t) => { if (live && live.textContent !== t) live.textContent = t; };
  const syncOpen = () => {
    if (!open && s >= OPEN_AT) {
      open = true;
      lining.classList.add("is-open"); lining.removeAttribute("aria-hidden"); if (copyBtn) copyBtn.tabIndex = 0;
      say(codeEl ? `Unzipped. Invite code ${codeEl.textContent.trim()} revealed.` : "Unzipped. Contents revealed.");
      pocket.dispatchEvent(new CustomEvent("zr:open", { bubbles: true }));
    } else if (open && s < CLOSE_AT) {
      open = false;
      if (lining.contains(document.activeElement)) slider.focus({ preventScroll: true });
      lining.classList.remove("is-open"); lining.setAttribute("aria-hidden", "true"); if (copyBtn) copyBtn.tabIndex = -1;
      say("");
      pocket.dispatchEvent(new CustomEvent("zr:close", { bubbles: true }));
    }
    if (shownPct === 0 && !open) say("Zipped shut.");
  };

  /* ---------- loop: runs only while something moves, visible and in a visible tab ---------- */
  const settled = () => {
    if (drag || sv !== 0 || target !== s || Math.abs(theta) > 0.002 || Math.abs(omega) > 0.01) return false;
    for (let i = 0; i < N; i++) if (Math.abs(vt[i]) > 0.4 || Math.abs(vb[i]) > 0.4) return false;
    return true;
  };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (RM) {
      s = target; sv = 0; theta = omega = 0; solveRest(); render();
      return;
    }
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet < 20 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(frame);
  };
  const glideTo = (v) => { target = clamp(v, 0, 1); rate = 5; kick(); };

  /* ---------- input ---------- */
  const fromPointer = (e) => (e.clientX - pocket.getBoundingClientRect().left - MARGIN) / L;
  on(slider, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    slider.focus({ preventScroll: true });
    drag = { id: e.pointerId, off: fromPointer(e) - s };
    try { slider.setPointerCapture(e.pointerId); } catch {}
    slider.classList.add("is-drag");
    rate = 22; kick();
  });
  on(slider, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    target = clamp(fromPointer(e) - drag.off, 0, 1); kick();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    drag = null; slider.classList.remove("is-drag");
    target = clamp(s + sv * 0.03, 0, 1); // a hair of coast, then friction holds it
    if (target > 0.94) { target = 1; rate = 6; } else if (target < 0.04) { target = 0; rate = 6; } // runs home to a stop
    kick();
  };
  on(slider, "pointerup", release); on(slider, "pointercancel", release); on(slider, "lostpointercapture", release);

  on(slider, "keydown", (e) => {
    const k = e.key;
    let v = null;
    if (k === "ArrowRight" || k === "ArrowUp") v = target + 0.04;
    else if (k === "ArrowLeft" || k === "ArrowDown") v = target - 0.04;
    else if (k === "PageUp") v = target + 0.2;
    else if (k === "PageDown") v = target - 0.2;
    else if (k === "Home") v = 0;
    else if (k === "End") v = 1;
    else if (k === "Enter" || k === " ") v = s >= 0.5 ? 0 : 1;
    if (v === null) return;
    e.preventDefault();
    target = clamp(v, 0, 1); rate = k.startsWith("Arrow") ? 14 : 5; kick();
  });
  on(zipBtn, "click", () => glideTo(s >= 0.5 ? 0 : 1));

  on(copyBtn, "click", () => {
    if (!open || !codeEl) return;
    const code = codeEl.textContent.trim();
    const done = (msg) => {
      copyBtn.textContent = msg; say(msg === "Copied" ? `Copied ${code}` : "");
      clearTimeout(copyTimer); copyTimer = setTimeout(() => { copyBtn.textContent = "Copy code"; }, 1600);
    };
    const fallback = () => {
      const sel = window.getSelection?.(); const r = document.createRange();
      r.selectNodeContents(codeEl); sel?.removeAllRanges(); sel?.addRange(r);
      done("Selected — ⌘/Ctrl C");
    };
    try {
      const p = navigator.clipboard?.writeText(code);
      if (p) p.then(() => done("Copied"), fallback); else fallback();
    } catch { fallback(); }
  });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(() => layout());
  ro.observe(pocket);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });

  layout();
  render();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(copyTimer);
    if (drag) { try { slider.releasePointerCapture(drag.id); } catch {} drag = null; }
  };
}
