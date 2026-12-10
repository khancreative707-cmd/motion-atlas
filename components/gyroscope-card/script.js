import { clamp, reduced } from "../../js/core.js";

// Gyroscope Card — a pinned card with a flywheel behind it.
// Tilt angles α (about the horizontal axis, rotateX) and β (about the vertical, rotateY) obey the linearised gyroscope
//   I·α'' + H·β' = τα − K·α − C·α'
//   I·β'' − H·α' = τβ − K·β − C·β'
// where H is the rotor's angular momentum. With H = 0 it is an ordinary damped tilt card; with H large a torque turns
// into a slow precession at right angles (≈ K/H) plus a fast, small nutation (≈ H/I), and an impulse barely tips it.
// Torque comes from the pointer: a gentle lean toward a hovering cursor, a strong one while dragging, and a shove
// from pointer velocity. The rotor spins up with a motor and coasts down on its bearing; when nothing but the rotor
// is moving, it is handed to a CSS animation and the JS loop sleeps.

const I = 1, K = 34, C = 3.4, H_MAX = 34, SPIN_UP = 1.4, SPIN_DOWN = 6, MAX_T = 16, STEP = 1 / 240;
const RPM = 12400, VIS = 540;            // visual rotor speed at full spin (deg/s), slow enough to read

export default function mount(root) {
  const host = root.querySelector(".ma-gyroscope-card");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const area = q("[data-gc-area]"), tile = q("[data-gc-tile]"), shadow = q("[data-gc-shadow]"), photo = q("[data-gc-photo]");
  const rotorWrap = q(".gc-rotor"), rotor = q("[data-gc-rotor]"), sheen = q("[data-gc-sheen]");
  const rpmEl = q("[data-gc-rpm]"), stateEl = q("[data-gc-state]"), bar = q("[data-gc-bar]"), readout = q("[data-gc-readout]"), live = q("[data-gc-live]");
  const toggle = q("[data-gc-toggle]"), nudgeBtn = q("[data-gc-nudge]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  photo.style.backgroundImage = `url("${new URL("../../assets/img/forest-sm.webp", import.meta.url).href}")`;

  let pinned = host.dataset.pinned !== "false";
  let spin = pinned ? 1 : 0, a = 0, av = 0, b = 0, bv = 0, phase = 0;
  let ta = 0, tb = 0;                          // steady torque from the pointer
  let hover = null, drag = null, raf = 0, last = 0, acc = 0, visible = true, quiet = 0, shownRpm = -1, shownState = "", cssOn = false;

  const say = (t) => { if (live) live.textContent = t; };
  const stateText = () => (spin > 0.85 ? "pinned, and it won't be pushed" : spin > 0.3 ? (pinned ? "spinning up, steadying" : "coasting down, getting wobbly") : spin > 0.02 ? "barely spinning" : "loose — it leans where you lean");

  const setCss = (onNow) => {
    if (onNow === cssOn) return;
    cssOn = onNow;
    if (onNow) {
      const dur = 360 / (VIS * spin);
      rotorWrap.style.setProperty("--gc-dur", dur.toFixed(3) + "s");
      rotorWrap.style.setProperty("--gc-delay", (-(((phase % 360) + 360) % 360) / 360 * dur).toFixed(3) + "s");
      rotor.style.transform = "";
      rotorWrap.classList.add("is-css");
    } else {
      rotorWrap.classList.remove("is-css");
      rotor.style.transform = `rotate(${phase.toFixed(1)}deg)`;
    }
  };

  const render = () => {
    tile.style.transform = `rotateX(${a.toFixed(3)}deg) rotateY(${b.toFixed(3)}deg)`;
    shadow.style.transform = `translate(${(b * 1.4).toFixed(2)}px, 0) scaleX(${(1 - Math.abs(b) * 0.01).toFixed(3)})`;
    sheen.style.setProperty("--gc-sa", `${(120 + b * 3 - a * 3).toFixed(1)}deg`);
    sheen.style.setProperty("--gc-so", (0.35 + Math.min(0.5, Math.hypot(a, b) * 0.04)).toFixed(3));
    if (!cssOn) rotor.style.transform = `rotate(${phase.toFixed(1)}deg)`;
    bar.style.setProperty("--gc-spin", spin.toFixed(3));
    const rpm = Math.round((spin * RPM) / 100) * 100;
    if (rpm !== shownRpm) { shownRpm = rpm; rpmEl.textContent = rpm.toLocaleString("en-US").replace(/,/g, " "); if (readout) readout.textContent = `${rpmEl.textContent} rpm · ${pinned ? "pinned" : "loose"}`; }
    const st = stateText();
    if (st !== shownState) { shownState = st; stateEl.textContent = st; }
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    // motor / bearing
    if (pinned) spin = Math.min(1, spin + h / SPIN_UP * (1.15 - spin));
    else spin = Math.max(0, spin - h / SPIN_DOWN * (0.3 + spin));
    if (pinned && spin > 0.999) spin = 1;
    if (!pinned && spin < 0.002) spin = 0;
    phase += VIS * spin * h;
    if (RM) { a = 0; b = 0; av = bv = 0; return; }
    const H = H_MAX * spin;
    let tA = ta, tB = tb;
    if (hover && !drag) { tA += -hover.y * 70; tB += hover.x * 70; }
    if (drag) { tA += -drag.y * 240; tB += drag.x * 240; }
    const aa = (tA - K * a - C * av - H * bv) / I;
    const ba = (tB - K * b - C * bv + H * av) / I;
    av += aa * h; bv += ba * h;
    a += av * h; b += bv * h;
    ta *= Math.exp(-h * 18); tb *= Math.exp(-h * 18);   // shoves are short
    if (Math.abs(a) > MAX_T) { a = Math.sign(a) * MAX_T; av *= -0.3; }
    if (Math.abs(b) > MAX_T) { b = Math.sign(b) * MAX_T; bv *= -0.3; }
  };
  const tiltQuiet = () => !hover && !drag && Math.abs(a) < 0.02 && Math.abs(b) < 0.02 && Math.abs(av) < 0.05 && Math.abs(bv) < 0.05 && Math.abs(ta) < 0.01 && Math.abs(tb) < 0.01;
  const spinSteady = () => spin === 0 || spin === 1;

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = tiltQuiet() && spinSteady() ? quiet + 1 : 0;
    if (quiet > 4) {
      a = b = av = bv = 0; render();
      if (spin === 1 && !RM) setCss(true);
      return;
    }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    quiet = 0;
    setCss(false);
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  /* ---------- input ---------- */
  const rel = (e) => { const r = tile.getBoundingClientRect(); return { x: clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2), -1.4, 1.4), y: clamp((e.clientY - (r.top + r.height / 2)) / (r.height / 2), -1.4, 1.4) }; };
  let lastMove = null;
  on(area, "pointermove", (e) => {
    const p = rel(e);
    if (drag && e.pointerId === drag.id) { drag.x = p.x; drag.y = p.y; }
    else if (e.pointerType === "mouse") hover = p;
    // a fast sweep is a shove
    const now = performance.now();
    if (lastMove && e.pointerType === "mouse") {
      const dt = Math.max(8, now - lastMove.t) / 1000;
      const vx = (e.clientX - lastMove.x) / dt, vy = (e.clientY - lastMove.y) / dt;
      tb += clamp(vx * 0.12, -300, 300); ta += clamp(-vy * 0.12, -300, 300);
    }
    lastMove = { x: e.clientX, y: e.clientY, t: now };
    kick();
  });
  on(area, "pointerleave", () => { hover = null; lastMove = null; kick(); });
  on(tile, "pointerdown", (e) => {
    if (e.button > 0) return;
    host.classList.remove("is-kbd");
    const p = rel(e);
    drag = { id: e.pointerId, x: p.x, y: p.y };
    try { tile.setPointerCapture(e.pointerId); } catch {}
    tile.classList.add("is-drag");
    kick();
  });
  const release = (e) => { if (!drag || (e && e.pointerId !== drag.id)) return; try { tile.releasePointerCapture(drag.id); } catch {} drag = null; tile.classList.remove("is-drag"); if (e && e.pointerType !== "mouse") hover = null; kick(); };
  on(tile, "pointerup", release); on(tile, "pointercancel", release); on(tile, "lostpointercapture", release);

  const shove = (dx, dy) => { tb += dx * 1300; ta += -dy * 1300; kick(); };
  on(tile, "keydown", (e) => {
    const m = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!m) return;
    e.preventDefault(); host.classList.add("is-kbd");
    shove(m[0], m[1]);
  });
  on(nudgeBtn, "click", () => shove(0.2, -1));

  const setPinned = (p) => {
    pinned = p;
    host.classList.toggle("is-pinned", p);
    toggle.setAttribute("aria-pressed", String(p));
    toggle.textContent = p ? "Unpin" : "Pin it";
    q("[data-gc-pin]").textContent = p ? "pinned" : "loose";
    if (RM) spin = p ? 1 : 0;
    say(p ? "Pinned. The card is gyro-stabilised." : "Unpinned. The rotor is coasting down.");
    host.dispatchEvent(new CustomEvent("gc:pin", { bubbles: true, detail: { pinned: p } }));
    kick();
  };
  on(toggle, "click", () => setPinned(!pinned));

  host.__gc = { pin: (p) => setPinned(!!p), shove };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (!visible) { setCss(false); cancelAnimationFrame(raf); raf = 0; }
    else kick();
  });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });

  host.classList.toggle("is-pinned", pinned);
  toggle.setAttribute("aria-pressed", String(pinned)); toggle.textContent = pinned ? "Unpin" : "Pin it";
  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    rotorWrap.classList.remove("is-css");
    host.classList.remove("is-kbd", "is-pinned");
    delete host.__gc;
  };
}
