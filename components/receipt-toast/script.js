// Thermal Receipts — notifications that print, hang, sway and tear.
// Feed: stepper-motor steps (one text line per step, with overshoot + head jitter). Strip: damped pendulum hung from the slot.
// Tear: drag tension opens the perforation from the far corner; past the limit the piece (and everything older below it)
// becomes a free body with gravity, quadratic-ish air drag, flutter lift and a leaf-like flip, then lands on the spike.
import { clamp, reduced, loopWhileVisible } from "../../js/core.js";

const STEP = 18;          // px per motor step = one line
const STEP_MS = 62;
const TEAR = 92;          // px of drag tension that rips the perforation
const MAX_HANGING = 4;
const TEETH = 22;

const pad = (n, w = 2) => String(n).padStart(w, "0");
function now() {
  const d = new Date();
  return { time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, date: `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}` };
}
function jag(top) {
  const pts = [];
  if (top) {
    for (let i = 0; i <= TEETH; i++) pts.push(`${((i / TEETH) * 100).toFixed(3)}% ${i % 2 ? "0px" : "5px"}`);
    pts.push("100% 100%", "0% 100%");
  } else {
    pts.push("0% 0%", "100% 0%");
    for (let i = TEETH; i >= 0; i--) pts.push(`${((i / TEETH) * 100).toFixed(3)}% ${i % 2 ? "calc(100% - 5px)" : "100%"}`);
  }
  return `polygon(${pts.join(",")})`;
}

// receipt templates: arrays of [class, left, right?]
let seq = { order: 418, payout: 220, refund: 32 };
function template(kind) {
  const { time, date } = now();
  if (kind === "payout") {
    const n = ++seq.payout;
    return { label: `Payout P-${n}, 12,400 rupees on its way`, lines: [
      ["h c", "Atlas Payouts"], ["c", "settlement desk"], ["rule"],
      ["", `Payout #P-${n}`, time], ["", date, "NEFT"], ["rule"],
      ["", "To", "HDFC ••0918"], ["", "Orders", "x 14"], ["", "Fees", "-312.00"], ["rule"],
      ["big", "Amount", "12,400.00"], ["c stamp", "<span>Sent</span>"], ["c lower", "on its way, like a good dog."]] };
  }
  if (kind === "refund") {
    const n = ++seq.refund;
    return { label: `Refund R-0${n}, 24.00 returned`, lines: [
      ["h c", "Atlas Supply Co."], ["c", "returns · counter 02"], ["rule"],
      ["", `Refund #R-0${n}`, time], ["", date, "card ••42"], ["rule"],
      ["", "1x Ceramic cup", "-24.00"], ["", "Reason", "two cups now"], ["rule"],
      ["big", "Returned", "24.00"], ["c lower", "back in 3–5 days. sorry, cup."]] };
  }
  const n = ++seq.order;
  return { label: `New order 0${n}, total 90.50, paid`, lines: [
    ["h c", "Atlas Supply Co."], ["c", "tumkur · counter 02"], ["rule"],
    ["", `Order #0${n}`, time], ["", date, "card ••42"], ["rule"],
    ["", "1x Linen tote", "38.00"], ["", "2x Ceramic cup", "48.00"], ["", "1x Oat flat white", "4.50"], ["rule"],
    ["big", "Total", "90.50"], ["c stamp", "<span>Paid</span>"], ["c lower", "thank you, beautifully."], ["bar"]] };
}
function build(kind) {
  const t = template(kind);
  const el = document.createElement("div");
  el.className = "rt-receipt";
  el.dataset.kind = kind;
  el.tabIndex = 0;
  el.setAttribute("role", "listitem");
  el.setAttribute("aria-label", t.label + ". Press Delete to tear off.");
  let html = '<div class="rt-perf" aria-hidden="true"></div>';
  for (const [cls, a = "", b] of t.lines) {
    const c = cls.split(" ").filter(Boolean).map((x) => x).join(" ");
    html += `<div class="rt-l ${c}" aria-hidden="true">${cls.includes("rule") || cls.includes("bar") ? "" : `<span>${a}</span>${b !== undefined ? `<span>${b}</span>` : ""}`}</div>`;
  }
  el.innerHTML = html;
  return { el, label: t.label };
}

export default function mount(root) {
  const host = root.querySelector(".ma-receipt-toast");
  if (!host) return () => {};
  const bay = host.querySelector(".rt-bay"), win = host.querySelector(".rt-window"), strip = host.querySelector(".rt-strip"), feed = host.querySelector(".rt-feed");
  const fly = host.querySelector(".rt-fly"), slips = host.querySelector(".rt-slips"), status = host.querySelector("[data-rt-status]");
  const outHang = host.querySelector("[data-rt-hanging]"), outSpike = host.querySelector("[data-rt-spiked]"), live = host.querySelector("[data-rt-live]");
  host.style.setProperty("--rt-jag-bottom", jag(false));
  host.style.setProperty("--rt-jag-top", jag(true));
  const calm = reduced();

  // ---- state ---------------------------------------------------------------
  let offset = 0, offsetV = 0, offsetTarget = 0, jx = 0;     // feed position (spring) + head jitter
  let phi = 0, phiV = 0, phiTarget = 0;                       // pendulum angle (rad)
  let printing = null, queue = [], stepAt = 0, spiked = 0;
  const pieces = [];
  let drag = null, dead = false;

  const counts = () => {
    if (outHang) outHang.textContent = pad(feed.children.length);
    if (outSpike) outSpike.textContent = pad(spiked);
  };

  // ---- printing ------------------------------------------------------------
  const print = (kind) => {
    if (dead) return;
    if (printing || drag) { if (queue.length < 4) queue.push(kind); return; }
    const { el, label } = build(kind);
    feed.prepend(el);
    const h = el.offsetHeight;
    if (calm) {
      el.querySelectorAll(".rt-l").forEach((l) => l.classList.add("is-inked"));
      offset = offsetTarget = 0;
      done(label);
      return;
    }
    // the new receipt starts hidden inside the printer; everything older is pushed down with it
    offset -= h; offsetTarget = offset;
    printing = { el, h, label, lines: [...el.querySelectorAll(".rt-l")], remaining: h };
    host.classList.add("is-printing");
    if (status) status.textContent = "printing";
    stepAt = performance.now() + 120;
  };
  const done = (label) => {
    printing = null;
    host.classList.remove("is-printing");
    if (status) status.textContent = "ready";
    if (live) live.textContent = label;
    // too much paper hanging: the oldest falls off on its own
    while (!drag && feed.children.length > MAX_HANGING) release([feed.lastElementChild], { vx: (Math.random() - 0.5) * 120, vy: 60 }, true);
    counts();
    if (queue.length) setTimeout(() => print(queue.shift()), 260);
  };

  // ---- tearing -------------------------------------------------------------
  // detach `els` (contiguous, oldest last) into a free-flying piece
  const release = (els, vel, quiet = false) => {
    const br = bay.getBoundingClientRect();
    const first = els[0].getBoundingClientRect();
    const piece = document.createElement("div");
    piece.className = "rt-piece";
    const paper = document.createElement("div");
    paper.className = "rt-piece-paper";
    const shade = document.createElement("div");
    shade.className = "rt-piece-shade";
    els.forEach((e) => { e.tabIndex = -1; e.removeAttribute("role"); e.style.transform = ""; paper.append(e); });
    piece.append(paper, shade);
    piece.style.width = strip.offsetWidth + "px";
    fly.append(piece);
    const w = piece.offsetWidth, h = piece.offsetHeight;
    const b = {
      el: piece, shade, w, h, n: els.length,
      x: first.left - br.left + first.width / 2, y: first.top - br.top + h / 2,
      vx: vel.vx, vy: vel.vy, a: phi + (vel.a0 || 0), va: (vel.vx / 900) * 2.4 + (Math.random() - 0.5) * 0.6, t: 0,
      fq: 3.2 + Math.random() * 1.4, ph: Math.random() * 6.28, quiet,
    };
    pieces.push(b);
    if (calm) { piece.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: "forwards" }).onfinish = () => land(b); placePiece(b); }
    counts();
  };
  const land = (b) => {
    const i = pieces.indexOf(b); if (i >= 0) pieces.splice(i, 1);
    b.el.remove();
    for (let k = 0; k < b.n; k++) {
      spiked++;
      const s = document.createElement("i");
      s.className = "rt-slip is-new";
      const idx = slips.children.length;
      s.style.bottom = 10 + Math.min(idx, 9) * 6 + "px";
      s.style.rotate = (Math.random() - 0.5) * 18 + "deg";
      slips.append(s);
      if (slips.children.length > 10) slips.firstElementChild.remove(), [...slips.children].forEach((c, j) => (c.style.bottom = 10 + j * 6 + "px"));
    }
    counts();
  };
  const placePiece = (b) => {
    const flip = Math.sin(b.t * b.fq * 0.55 + b.ph) * (b.quiet ? 0.5 : 0.95);
    b.el.style.transform = `translate3d(${(b.x - b.w / 2).toFixed(1)}px,${(b.y - b.h / 2).toFixed(1)}px,0) rotate(${b.a.toFixed(4)}rad) rotateY(${flip.toFixed(3)}rad)`;
    b.shade.style.opacity = (Math.abs(Math.sin(flip)) * 0.7).toFixed(3);
  };

  const onDown = (e) => {
    const r = e.target.closest(".rt-receipt");
    if (!r || !feed.contains(r) || (e.button !== undefined && e.button > 0)) return;
    if (printing && r === printing.el) return; // can't tear what's still in the printer
    e.preventDefault();
    // group the grabbed receipt with everything older below it
    const group = document.createElement("div");
    group.className = "rt-group";
    const tail = []; let n = r; while (n) { tail.push(n); n = n.nextElementSibling; }
    feed.insertBefore(group, r); tail.forEach((t) => group.append(t));
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, group, r, tail, vx: 0, vy: 0, lx: e.clientX, ly: e.clientY, lt: performance.now(), t: 0 };
    host.classList.add("is-dragging");
    try { win.setPointerCapture(e.pointerId); } catch {}
  };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag, tnow = performance.now(), dt = Math.max(8, tnow - d.lt) / 1000;
    d.vx = 0.6 * d.vx + 0.4 * ((e.clientX - d.lx) / dt);
    d.vy = 0.6 * d.vy + 0.4 * ((e.clientY - d.ly) / dt);
    d.lx = e.clientX; d.ly = e.clientY; d.lt = tnow;
    d.dx = e.clientX - d.x0; d.dy = e.clientY - d.y0;
    d.t = clamp(Math.max(Math.abs(d.dx), d.dy * 0.9) / TEAR, 0, 1.2);
    if (d.t >= 1) return tear();
    styleGroup(d);
  };
  const styleGroup = (d) => {
    const dir = d.dx >= 0 ? 1 : -1, t = Math.min(d.t, 1), ease = t * t;
    d.group.style.transformOrigin = dir > 0 ? "0 0" : "100% 0";
    d.group.style.transform = `translate(${(d.dx * 0.08).toFixed(1)}px,${(ease * 7).toFixed(1)}px) rotate(${(dir * ease * 3.2).toFixed(2)}deg)`;
    d.r.style.setProperty("--t", t.toFixed(2));
    phiTarget = clamp(d.dx / 900, -0.14, 0.14);
  };
  const unwrap = (d) => {
    d.tail.forEach((t) => feed.insertBefore(t, d.group));
    d.group.remove();
    d.r.style.removeProperty("--t");
  };
  const tear = (kb) => {
    const d = drag; drag = null;
    host.classList.remove("is-dragging");
    phiTarget = 0;
    const vx = kb ? kb.vx : clamp(d.vx, -1600, 1600), vy = kb ? kb.vy : clamp(d.vy, -500, 1400);
    const dir = (kb ? kb.vx : d.dx) >= 0 ? 1 : -1;
    unwrap(d);
    // recoil: the strip that stays snaps back the other way
    phiV -= dir * 0.9;
    if (live) live.textContent = `Torn off: ${d.tail.length} receipt${d.tail.length > 1 ? "s" : ""}`;
    release(d.tail, { vx: vx * 0.9 + dir * 140, vy: Math.min(vy, 600) - 80, a0: dir * 0.06 });
    if (queue.length && !printing) setTimeout(() => print(queue.shift()), 200);
  };
  const onUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    const fast = Math.hypot(d.vx, Math.max(0, d.vy)) > 850 && d.t > 0.3;
    if (fast) return tear();
    drag = null;
    host.classList.remove("is-dragging");
    phiTarget = 0;
    d.group.style.transition = "transform .45s cubic-bezier(.34,1.56,.64,1)";
    d.group.style.transform = "";
    phiV += clamp(d.dx / 900, -0.14, 0.14) * -2;
    setTimeout(() => { if (d.group.isConnected) unwrap(d); }, 460);
    if (queue.length && !printing) setTimeout(() => print(queue.shift()), 480);
  };
  const onKey = (e) => {
    const r = e.target.closest?.(".rt-receipt");
    if (!r || !feed.contains(r) || drag || (printing && printing.el === r)) return;
    if (e.key === "Delete" || e.key === "Backspace" || e.key === "Enter") {
      e.preventDefault();
      const group = document.createElement("div"); group.className = "rt-group";
      const tail = []; let n = r; while (n) { tail.push(n); n = n.nextElementSibling; }
      feed.insertBefore(group, r); tail.forEach((t) => group.append(t));
      drag = { group, r, tail, dx: 1 };
      const next = r.previousElementSibling;
      tear({ vx: 520, vy: -60 });
      (next || host.querySelector("[data-rt-print]")).focus({ preventScroll: true });
    }
  };
  const onClick = (e) => { const b = e.target.closest("[data-rt-print]"); if (b) print(b.dataset.rtPrint); };

  // ---- the loop --------------------------------------------------------------
  let last = performance.now();
  const stopLoop = loopWhileVisible(host, () => {
    const t = performance.now(), dt = Math.min(0.033, (t - last) / 1000); last = t;
    // motor steps
    if (printing && t >= stepAt) {
      const s = Math.min(STEP, printing.remaining);
      printing.remaining -= s; offsetTarget += s;
      jx = (Math.random() - 0.5) * 1.6;
      phiV += (Math.random() - 0.5) * 0.05;
      stepAt = t + STEP_MS + Math.random() * 18;
      if (printing.remaining <= 0) { const p = printing; stepAt = Infinity; setTimeout(() => { if (printing === p) done(p.label); }, 220); }
    }
    // stiff, slightly underdamped feed: each step lands with a tiny overshoot
    if (!calm) {
      const f = -900 * (offset - offsetTarget) - 34 * offsetV;
      offsetV += f * dt; offset += offsetV * dt;
      jx *= Math.pow(0.002, dt);
      // pendulum: gravity restoring + air damping, longer strip = slower swing
      const L = Math.max(120, strip.offsetHeight + offset) / 1000;
      const k = 9.8 / L * 0.9;
      phiV += (-k * (phi - phiTarget) - 1.6 * phiV) * dt; phi += phiV * dt;
    }
    strip.style.transform = `rotate(${phi.toFixed(4)}rad)`;
    feed.style.transform = `translate3d(${jx.toFixed(2)}px,${offset.toFixed(2)}px,0) rotateX(5deg)`;
    // ink appears as each line clears the print head (bottom of the receipt first)
    if (printing) for (const l of printing.lines) if (!l.classList.contains("is-inked") && offset + l.offsetTop + l.offsetHeight > 2) l.classList.add("is-inked");
    // free bodies
    if (!calm) for (let i = pieces.length - 1; i >= 0; i--) {
      const b = pieces[i];
      b.t += dt;
      const flip = Math.sin(b.t * b.fq * 0.55 + b.ph);
      b.vy += 1500 * dt;
      b.vy -= b.vy * Math.abs(b.vy) * 0.0045 * dt * (0.55 + 0.45 * Math.abs(Math.cos(flip)));      // broad face = more drag
      b.vx += (Math.sin(b.t * b.fq + b.ph) * 760 - Math.sin(2 * b.a) * Math.abs(b.vy) * 1.1) * dt; // flutter lift
      b.vx -= b.vx * 1.3 * dt;
      b.va += (Math.cos(b.t * b.fq + b.ph) * 5 - b.a * 2.2) * dt; b.va -= b.va * 1.4 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
      placePiece(b);
      const H = bay.clientHeight, W = bay.clientWidth;
      if (b.y - b.h / 2 > H + 20 || b.x < -b.w || b.x > W + b.w) land(b);
    }
  });

  win.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  host.addEventListener("click", onClick);
  feed.addEventListener("keydown", onKey);

  // print the first two so the strip is never empty
  const timers = [];
  const io = new IntersectionObserver(([en]) => {
    if (!en.isIntersecting) return;
    io.disconnect();
    timers.push(setTimeout(() => { print("payout"); print("order"); }, calm ? 0 : 300));
  });
  io.observe(host);
  counts();

  return () => {
    dead = true; stopLoop(); io.disconnect(); timers.forEach(clearTimeout); queue = []; printing = null;
    win.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    host.removeEventListener("click", onClick);
    feed.removeEventListener("keydown", onKey);
    feed.textContent = ""; fly.textContent = ""; slips.textContent = "";
    host.classList.remove("is-printing", "is-dragging");
  };
}
