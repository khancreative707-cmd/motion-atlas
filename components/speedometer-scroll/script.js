import { clamp, reduced } from "../../js/core.js";

// Speedometer Scroll — a reading-speed gauge driven by the scroll velocity of its own article.
// Input: words per minute = |scroll px/s| × (words in the article / scrollable px) × 60, measured per frame.
// Movement: an eddy-current speedometer — the drag cup's torque is proportional to speed and fights a hairspring,
// with the needle's own inertia and air damping: θ'' = ωn²(θ_in − θ) − 2ζωn·θ'. Raw per-frame speed is noisy and
// that is fine: the movement IS the filter. A zero peg stops the needle and bounces it back (restitution 0.3).

const WN = 8, ZETA = 0.5, A0 = -125, SPAN = 250, STEP = 1 / 240;
const NS = "http://www.w3.org/2000/svg";
const pol = (r, a) => { const t = (a * Math.PI) / 180; return [r * Math.sin(t), -r * Math.cos(t)]; };
const f2 = (n) => n.toFixed(2);

export default function mount(root) {
  const host = root.querySelector(".ma-speedometer-scroll");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const view = q("[data-ss-view]"), defs = q("[data-ss-defs]"), face = q("[data-ss-face]"), needle = q("[data-ss-needle]"), meter = q("[data-ss-meter]");
  const wpmEl = q("[data-ss-wpm]"), paceEl = q("[data-ss-pace]"), pctEl = q("[data-ss-pct]"), wordsEl = q("[data-ss-words]"), leftEl = q("[data-ss-left]"), readout = q("[data-ss-readout]"), live = q("[data-ss-live]");
  const fig = q("[data-ss-fig]");
  const RM = reduced();
  const MAX = Math.max(200, parseFloat(host.dataset.max) || 1200);
  const [R0, R1] = (host.dataset.read || "180,320").split(",").map(Number);
  const RED = 600;
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
  if (fig) fig.style.backgroundImage = `url("${new URL("../../assets/img/night-sm.webp", import.meta.url).href}")`;

  /* ---------- face, once ---------- */
  const uid = "ss" + Math.random().toString(36).slice(2, 8);
  const ring = mk("linearGradient", { id: uid + "-ring", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
  [["0", "#5c5a52"], [".5", "#1d1d1a"], ["1", "#3a3934"]].forEach(([o, c]) => mk("stop", { offset: o, "stop-color": c }, ring));
  const dialG = mk("radialGradient", { id: uid + "-face", cx: "50%", cy: "35%", r: "70%" }, defs);
  [["0", "#24241f"], ["1", "#0d0d0c"]].forEach(([o, c]) => mk("stop", { offset: o, "stop-color": c }, dialG));
  const hatch = mk("pattern", { id: uid + "-hatch", width: 4, height: 4, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
  mk("rect", { width: 4, height: 4, fill: "#f2f1ea" }, hatch); mk("rect", { width: 2, height: 4, fill: "#0d0d0c" }, hatch);
  const angOf = (w) => A0 + (clamp(w, 0, MAX) / MAX) * SPAN;
  const arc = (r, a0, a1) => { const [x0, y0] = pol(r, a0), [x1, y1] = pol(r, a1); return `M${f2(x0)} ${f2(y0)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${f2(x1)} ${f2(y1)}`; };
  mk("circle", { r: 106, fill: `url(#${uid}-ring)` }, face);
  mk("circle", { r: 99, fill: `url(#${uid}-face)` }, face);
  mk("path", { d: arc(90, angOf(R0), angOf(R1)), class: "ss-band" }, face);
  mk("path", { d: arc(90, angOf(RED), angOf(MAX)), class: "ss-red", stroke: `url(#${uid}-hatch)` }, face);
  const minor = MAX / 60;
  for (let w = 0; w <= MAX + 0.01; w += minor) {
    const a = angOf(w), major = Math.round(w) % 200 === 0, mid = Math.round(w) % 100 === 0;
    const [x0, y0] = pol(87, a), [x1, y1] = pol(major ? 75 : mid ? 79 : 82, a);
    mk("line", { x1: f2(x0), y1: f2(y0), x2: f2(x1), y2: f2(y1), class: "ss-tick" + (major ? " is-major" : "") }, face);
    if (major) { const [tx, ty] = pol(64, a); mk("text", { x: f2(tx), y: f2(ty + 3), "text-anchor": "middle", class: "ss-num" }, face).textContent = String(Math.round(w)); }
  }
  mk("text", { x: 0, y: 32, "text-anchor": "middle", class: "ss-unit" }, face).textContent = "WORDS / MIN";
  mk("text", { x: 0, y: -30, "text-anchor": "middle", class: "ss-brand" }, face).textContent = "pace";

  /* ---------- measure the text ---------- */
  const words = (view.textContent || "").trim().split(/\s+/).length;
  let wpp = 0;                                  // words per scrolled pixel
  const measure = () => { const span = Math.max(1, view.scrollHeight - view.clientHeight * 0.35); wpp = words / span; };

  /* ---------- state ---------- */
  let lastTop = view.scrollTop, inW = 0, th = 0, tv = 0, avg = 0, maxRead = 0;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0;
  let pace = "parked", pendT = 0, said = "parked", sayT = 0;

  const paceOf = (w) => (w < 40 ? "parked" : w < R0 ? "dawdling, nicely" : w <= R1 ? "reading" : w < RED ? "skimming" : "scrolling for the pictures");

  const step = (h) => {
    if (RM) { th += (Math.min(inW, MAX) - th) * (1 - Math.exp(-h / 0.5)); tv = 0; return; }
    tv += (WN * WN * (Math.min(inW, MAX * 1.1) - th) - 2 * ZETA * WN * tv) * h;
    th += tv * h;
    if (th < 0) { th = 0; if (tv < 0) tv = -tv * 0.3; }
    if (th > MAX * 1.04) { th = MAX * 1.04; if (tv > 0) tv = -tv * 0.3; }
  };

  const render = (now) => {
    needle.setAttribute("transform", `rotate(${f2(angOf(th))})`);
    const w = Math.max(0, Math.round(th / 10) * 10);
    wpmEl.textContent = String(w);
    avg = inW;
    const p = paceOf(avg);
    if (p !== pace) { if (pendT === 0) pendT = now; if (now - pendT > 380) { pace = p; pendT = 0; paceEl.textContent = pace; host.classList.toggle("is-red", pace === "scrolling for the pictures"); host.dispatchEvent(new CustomEvent("ss:pace", { bubbles: true, detail: { wpm: Math.round(avg), pace } })); } }
    else pendT = 0;
    if (pace !== said && now - sayT > 3500 && pace !== "parked") { said = pace; sayT = now; if (live) live.textContent = `Pace: ${pace}.`; }
    meter.setAttribute("aria-valuenow", String(w)); meter.setAttribute("aria-valuetext", `${w} words per minute, ${pace}`);
    if (readout) readout.textContent = `${w} wpm · ${pace === "scrolling for the pictures" ? "redline" : pace}`;
  };
  const trip = () => {
    const max = Math.max(1, view.scrollHeight - view.clientHeight);
    const f = clamp(view.scrollTop / max, 0, 1);
    maxRead = Math.max(maxRead, f);
    pctEl.textContent = `${Math.round(f * 100)}%`;
    wordsEl.textContent = String(Math.round(maxRead * words));
    const left = Math.max(0, (1 - f) * words / 200) * 60;            // seconds at a comfortable 200 wpm
    leftEl.textContent = f > 0.985 ? "nothing" : left < 60 ? `${Math.ceil(left / 5) * 5} s` : `${Math.ceil(left / 60)} min`;
  };

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    // input: words that went past this frame, averaged over ~0.8 s — readers scroll in bursts, pace is the mean
    const top = view.scrollTop, d = Math.abs(top - lastTop); lastTop = top;
    const inst = Math.min(MAX * 3, (d / dt) * wpp * 60);
    inW += (inst - inW) * (1 - Math.exp(-dt / 0.8));
    if (d === 0 && inW < 2) inW = 0;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render(t);
    quiet = inW === 0 && th < 0.5 && Math.abs(tv) < 2 ? quiet + 1 : 0;
    if (quiet > 6 && pace === "parked") { th = 0; tv = 0; render(t); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  on(view, "scroll", () => { trip(); kick(); }, { passive: true });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(() => { measure(); trip(); }); ro.observe(view);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { lastTop = view.scrollTop; kick(); } });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) { lastTop = view.scrollTop; kick(); } });

  measure(); trip(); render(performance.now());

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    face.replaceChildren(); defs.replaceChildren();
    host.classList.remove("is-red");
  };
}
