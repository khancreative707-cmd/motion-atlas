import { clamp, reduced } from "../../js/core.js";

// Rolodex Contacts — a contact picker that is the desk object. Twenty cards ride a rail around an axle; the
// wheel is a flywheel (drag it, fling it, it coasts on bearing friction) with a soft detent per card.
// Every card hangs loosely in its slot: a little inverted pendulum (gravity tips it away from upright, the
// neighbouring cards prop it near vertical). Behind the top it leans back on the card behind it; once it passes
// the balance point it falls forward into the gap and lands on the pile with a bounce. A hard fling makes them lag.

const DATA = [
  ["Ada Okafor", "Architect", "+44 20 7946 0112", "ada@okafor.studio"],
  ["Bram de Vries", "Luthier", "+31 20 555 0184", "bram@devries.nl"],
  ["Carmen Ruiz", "Studio manager", "+34 91 555 0141", "carmen@ruiz.es"],
  ["Dev Raman", "Sound engineer", "+91 80 5550 2231", "dev@raman.audio"],
  ["Elif Kaya", "Type designer", "+90 212 555 0193", "elif@kaya.type"],
  ["Farah Haddad", "Florist", "+971 4 555 0127", "farah@haddad.ae"],
  ["Gus Lindqvist", "Printer", "+46 8 555 0166", "gus@lindqvist.se"],
  ["Hana Mori", "Ceramicist", "+81 3 5550 0177", "hana@mori.jp"],
  ["Ivo Petrov", "Bike mechanic", "+359 2 555 0108", "ivo@petrov.bg"],
  ["Juno Park", "Photographer", "+82 2 555 0159", "juno@park.kr"],
  ["Kofi Mensah", "Accountant", "+233 30 555 0133", "kofi@mensah.gh"],
  ["Lena Vogel", "Editor", "+49 30 555 0172", "lena@vogel.de"],
  ["Mateo Silva", "Chef", "+351 21 555 0145", "mateo@silva.pt"],
  ["Nadia Karim", "Lawyer", "+44 161 555 0190", "nadia@karim.law"],
  ["Omar Farouk", "Framer", "+20 2 555 0124", "omar@farouk.eg"],
  ["Priya Nair", "Dentist", "+91 484 555 0117", "priya@nair.clinic"],
  ["Rosa Bianchi", "Tailor", "+39 02 555 0161", "rosa@bianchi.it"],
  ["Sol Amari", "Plumber", "+33 1 5550 0138", "sol@amari.fr"],
  ["Tomás Varga", "Translator", "+36 1 555 0150", "tomas@varga.hu"],
  ["Yara Costa", "Vet", "+55 11 5550 0186", "yara@costa.br"],
];
const N = DATA.length;
const D = (Math.PI * 2) / N;   // slot pitch on the rail
const SLOP = 0.2;              // how far a card can swing in its slot (rad)
const G = 26;                  // gravity / card length (1/s²)
const PROP = 3.2;              // neighbours' support near upright, × G
const STEP = 1 / 240;
// lowest a card in front can fall: onto the pile of cards already flipped, a fan that flattens toward the axle
const thMin = (a) => Math.max(-1.45, -1.06 + Math.min(0, a) * 0.4);

let uid = 0;

export default function mount(root) {
  const host = root.querySelector(".ma-rolodex-contacts");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const list = q("[data-rx-list]"), wheel = q("[data-rx-wheel]");
  const nameEl = q("[data-rx-name]"), roleEl = q("[data-rx-role]"), readout = q("[data-rx-readout]"), live = q("[data-rx-live]"), pickBtn = q("[data-rx-pick]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const pfx = `rx${++uid}-`;

  // build the cards
  const cards = DATA.map(([name, role, tel, mail], i) => {
    const el = document.createElement("div");
    el.className = "rx-c"; el.id = pfx + i; el.setAttribute("role", "option"); el.setAttribute("aria-selected", "false");
    el.setAttribute("aria-label", `${name}, ${role}`);
    const first = i === 0 || DATA[i - 1][0][0] !== name[0];
    el.innerHTML = `<div class="rx-face">${first ? `<span class="rx-tab" style="left:${14 + ((name.charCodeAt(0) - 65) % 6) * 30}px">${name[0]}</span>` : ""}
      <p class="rx-name"></p><span class="rx-crole"></span><span class="rx-lines"><span></span><span></span></span><span class="rx-shade"></span></div>
      <div class="rx-backf"><span class="rx-shade"></span></div>`;
    el.querySelector(".rx-name").textContent = name; el.querySelector(".rx-crole").textContent = role;
    const ls = el.querySelectorAll(".rx-lines span"); ls[0].textContent = tel; ls[1].textContent = mail;
    wheel.appendChild(el);
    return { el, shades: el.querySelectorAll(".rx-shade"), d: 0, w: 0, vis: true };
  });

  let phi = 0, omega = 0, prevOmega = 0, target = null, drag = null, sel = -1;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, R = 34, liveT = 0, hoverDy = 0;
  const say = (t) => { if (!live) return; clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 120); };
  const wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

  // rest lean for a slot angle (used at mount and for reduced motion)
  const restLean = (a) => {
    // solve G sinθ − PROP·G·θ·e^{−(θ/.2)²} = 0 approximately: near upright it stands, past the prop it lies on its stop
    if (Math.abs(a) < 0.09) return -a * 0.6;
    return a > 0 ? SLOP : a > -D * 0.5 ? -SLOP : thMin(a) - a;
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    if (drag) {
      const want = drag.phi0 + (drag.y - drag.y0) / drag.k;
      const nw = (want - phi) / h * 0.35;
      omega = clamp(nw, -40, 40);
    } else if (target !== null) {
      // keyboard / letter jumps: a critically damped haul to the slot
      const err = target - phi;
      omega += (120 * err - 2 * Math.sqrt(120) * omega) * h;
      if (Math.abs(err) < 0.0008 && Math.abs(omega) < 0.01) { phi = target; omega = 0; target = null; }
    } else {
      // flywheel: bearing friction + a detent that seats the nearest card upright
      const s = Math.sin((phi / D) * Math.PI * 2);
      omega += (-(D / (Math.PI * 2)) * 260 * s - 2.1 * omega - 0.06 * omega * Math.abs(omega)) * h;
    }
    const alpha = (omega - prevOmega) / h; prevOmega = omega;
    phi += omega * h;
    for (let i = 0; i < N; i++) {
      const c = cards[i];
      const a = wrap(i * D - phi), th = a + c.d;
      // inverted pendulum in a slot: gravity tips it away from upright, neighbours prop it near vertical,
      // wheel angular acceleration drags it back (it lags a fling)
      const prop = a > -D * 0.5 ? PROP * G * th * Math.exp(-(th / 0.2) * (th / 0.2)) : 0;   // nothing in front to lean on once it is past the top
      c.w += (G * Math.sin(th) - prop - 3 * c.w + alpha * 0.9) * h;
      c.d += c.w * h;
      // behind: it leans back on the card behind (small slop); in front: it falls into the gap and lies on the pile
      const lo = a > -D * 0.5 ? -SLOP : thMin(a) - a;   // only once it is past the top is it free to fall
      if (c.d > SLOP) { c.d = SLOP; if (c.w > 0) c.w = -c.w * 0.32; }
      else if (c.d < lo) {
        if (lo - c.d < 0.04) { c.d = lo; if (c.w < 0) c.w = -c.w * 0.28; }
        else c.w = Math.max(c.w, (lo - c.d) * 12);   // turning back: the card behind scoops it up off the pile
      }
    }
  };

  /* ---------- render ---------- */
  const render = () => {
    for (let i = 0; i < N; i++) {
      const c = cards[i], a = wrap(i * D - phi);
      const show = a > -1.45 && a < 1.55;
      if (show !== c.vis) { c.vis = show; c.el.style.visibility = show ? "" : "hidden"; }
      if (!show) continue;
      const th = a + c.d;
      c.el.style.transform = `rotateX(${a.toFixed(4)}rad) translateY(${-R}px) rotateX(${c.d.toFixed(4)}rad)`;
      // light from above-front: cards lying back catch it, cards tipping toward you go dim
      const dark = th > 0 ? clamp(th * 0.34, 0, 0.42) : clamp(0.05 + -th * 0.12, 0, 0.26);
      const o = dark.toFixed(3);
      if (c.so !== o) { c.so = o; c.shades[0].style.opacity = o; if (c.shades[1]) c.shades[1].style.opacity = (dark * 0.6).toFixed(3); }
    }
    const s = ((Math.round(phi / D) % N) + N) % N;
    if (s !== sel) {
      if (sel >= 0) { cards[sel].el.classList.remove("is-on"); cards[sel].el.setAttribute("aria-selected", "false"); }
      sel = s;
      const c = cards[s];
      c.el.classList.add("is-on"); c.el.setAttribute("aria-selected", "true");
      list.setAttribute("aria-activedescendant", c.el.id);
      nameEl.textContent = DATA[s][0]; roleEl.textContent = `${DATA[s][1]} · ${DATA[s][2]}`;
      if (readout) readout.textContent = `${String(s + 1).padStart(2, "0")} / ${N}`;
      say(`${DATA[s][0]}, ${DATA[s][1]}`);
    }
  };

  /* ---------- loop ---------- */
  const settled = () => {
    if (drag || target !== null || Math.abs(omega) > 0.004) return false;
    if (Math.abs(wrap(phi - Math.round(phi / D) * D)) > 0.001) return false;
    for (const c of cards) if (c.vis && Math.abs(c.w) > 0.01) return false;
    return true;
  };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (RM) {
      if (drag) phi = drag.phi0 + (drag.y - drag.y0) / drag.k;
      else { phi = target !== null ? target : Math.round(phi / D) * D; target = null; }
      omega = 0;
      for (let i = 0; i < N; i++) { cards[i].d = restLean(wrap(i * D - phi)); cards[i].w = 0; }
    } else {
      acc += dt;
      while (acc >= STEP) { step(STEP); acc -= STEP; }
    }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet < 10 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  const goTo = (i) => {
    // shortest way round to slot i
    const cur = Math.round(phi / D);
    let di = (((i - cur) % N) + N) % N; if (di > N / 2) di -= N;
    target = (cur + di) * D; kick();
  };

  /* ---------- input ---------- */
  const k = () => Math.max(60, list.getBoundingClientRect().height * 0.42); // px of drag per radian
  on(list, "pointerdown", (e) => {
    if (e.button > 0) return;
    list.focus({ preventScroll: true, focusVisible: false });
    target = null;
    drag = { id: e.pointerId, y0: e.clientY, y: e.clientY, phi0: phi, k: k(), t: performance.now(), v: 0, moved: 0, x0: e.clientX };
    try { list.setPointerCapture(e.pointerId); } catch {}
    list.classList.add("is-drag"); kick();
  });
  on(list, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now(), dts = Math.max(0.004, (now - drag.t) / 1000);
    drag.v = drag.v * 0.5 + ((e.clientY - drag.y) / dts) * 0.5;
    drag.moved = Math.max(drag.moved, Math.abs(e.clientY - drag.y0));
    drag.y = e.clientY; drag.t = now; kick();
  });
  const up = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag; drag = null;
    try { list.releasePointerCapture(d.id); } catch {}
    list.classList.remove("is-drag");
    if (d.moved < 4) {
      // a tap: the upper half (the cards standing behind) flips forward one, the lower half flips back
      const r = list.getBoundingClientRect();
      goTo(((Math.round(phi / D) + (d.y0 < r.top + r.height * 0.42 ? 1 : -1)) % N + N) % N);
    } else {
      omega = clamp(d.v / d.k, -28, 28);   // fling: the wheel keeps the hand's speed and coasts
    }
    kick();
  };
  on(list, "pointerup", up); on(list, "pointercancel", up); on(list, "lostpointercapture", up);
  on(list, "wheel", (e) => {
    e.preventDefault();
    target = null; omega += clamp(e.deltaY, -120, 120) * 0.035; kick();
  }, { passive: false });
  on(list, "keydown", (e) => {
    const cur = ((Math.round((target ?? phi) / D) % N) + N) % N;
    let n = null;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") n = cur + 1;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") n = cur - 1;
    else if (e.key === "PageDown") n = cur + 5;
    else if (e.key === "PageUp") n = cur - 5;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = N - 1;
    else if (/^[a-z]$/i.test(e.key)) {
      const L = e.key.toUpperCase();
      let idx = DATA.findIndex((d) => d[0][0] >= L);
      if (idx < 0) idx = N - 1;
      n = idx;
    } else if (e.key === "Enter") { e.preventDefault(); pick(); return; }
    if (n === null) return;
    e.preventDefault();
    if (n < 0 || n >= N) n = ((n % N) + N) % N;
    if (e.key.startsWith("Arrow") && target !== null) { target += (n - cur === 1 || n - cur === 1 - N ? D : -D); kick(); return; }
    goTo(n);
  });
  const pick = () => {
    const d = DATA[sel];
    host.dispatchEvent(new CustomEvent("rx:pick", { bubbles: true, detail: { name: d[0], role: d[1], tel: d[2], email: d[3] } }));
    pickBtn.textContent = "Opening…"; say(`Messaging ${d[0]}.`);
    clearTimeout(pickT); pickT = setTimeout(() => { pickBtn.textContent = "Message"; }, 1300);
  };
  let pickT = 0;
  on(pickBtn, "click", pick);

  /* ---------- lifecycle ---------- */
  const layout = () => {
    const cw = parseFloat(getComputedStyle(host).getPropertyValue("--rx-cw")) || 270;
    R = Math.round(cw * 0.13);
    render();
  };
  const ro = new ResizeObserver(layout); ro.observe(host);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });

  for (let i = 0; i < N; i++) cards[i].d = restLean(wrap(i * D - phi));
  layout();
  // a small welcome flick so it reads as a wheel (skipped for reduced motion)
  if (!RM) { phi = -D * 2.4; for (let i = 0; i < N; i++) cards[i].d = restLean(wrap(i * D - phi)); omega = 9; kick(); }

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT); clearTimeout(pickT);
    if (drag) { try { list.releasePointerCapture(drag.id); } catch {} drag = null; }
    cards.forEach((c) => c.el.remove());
  };
}
