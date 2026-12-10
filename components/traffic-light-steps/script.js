import { clamp, reduced } from "../../js/core.js";

// Traffic Light Checkout — three signal heads on a span wire sequence a checkout.
// Lamps are incandescent filaments: dT/dt = (P − T⁴)/C_HEAT when powered, −(T⁴ + 0.06·T)/C_COOL when not (the linear
// term keeps a slow afterglow tail), brightness = T³, and the colour shifts warmer as T drops. Heads are pendulums
// hung from the wire: θᵢ'' = −(g/L)·sin θᵢ − c·θᵢ' + κ·(θᵢ₋₁ − 2θᵢ + θᵢ₊₁) + gust, kicked by each relay change.

const NS = "http://www.w3.org/2000/svg";
const HX = [150, 450, 750], HY = 58, LAMP_Y = [44, 96, 148], LR = 21;
const C_HEAT = 0.07, C_COOL = 0.16, GL = 15, DAMP = 1.3, KAP = 6, STEP = 1 / 240;
const COLS = { red: [255, 72, 52], amber: [255, 176, 32], green: [208, 255, 65] };
const KEYS = ["red", "amber", "green"];
const NAMES = ["bag", "address", "pay"];
const fmt = (n) => "₹" + n.toLocaleString("en-IN");

export default function mount(root) {
  const host = root.querySelector(".ma-traffic-light-steps");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const art = q("[data-tl-art]"), svg = q("[data-tl-svg]");
  const steps = [...host.querySelectorAll(".tl-step")], notes = [...host.querySelectorAll("[data-tl-note]")];
  const decB = q("[data-tl-dec]"), incB = q("[data-tl-inc]"), qtyEl = q("[data-tl-qty]"), priceEl = q("[data-tl-price]"), totalEl = q("[data-tl-total]");
  const confirmB = q("[data-tl-confirm]"), pin = q("[data-tl-pin]"), payB = q("[data-tl-pay]");
  const readout = q("[data-tl-readout]"), meta = q("[data-tl-meta]"), live = q("[data-tl-live]");
  const RM = reduced();
  const CHECK = Math.max(200, parseInt(host.dataset.checkMs, 10) || 900);
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const mk = (tag, attrs, parent = art) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
  host.querySelectorAll("[data-img]").forEach((el) => { el.style.backgroundImage = `url("${new URL(`../../assets/img/${el.dataset.img}-sm.webp`, import.meta.url).href}")`; });

  /* ---------- span + heads ---------- */
  mk("path", { d: `M-10 30 Q450 ${HY + 18} 910 30`, class: "tl-wire" });
  const heads = HX.map((x, i) => {
    const g = mk("g", { class: "tl-headg" });
    mk("path", { d: "M-4 0 h8 v14 h-8 Z", class: "tl-hanger" }, g);
    mk("rect", { x: -36, y: 14, width: 72, height: 162, rx: 14, class: "tl-house" }, g);
    mk("rect", { x: -36, y: 14, width: 72, height: 162, rx: 14, class: "tl-house-hl" }, g);
    const lamps = KEYS.map((k, j) => {
      const cy = LAMP_Y[j] + 0 + 0;
      const halo = mk("circle", { cy: cy + 6, r: LR * 2.3, class: "tl-halo" }, g);
      const lens = mk("circle", { cy: cy + 6, r: LR, class: "tl-lens" }, g);
      mk("circle", { cx: -6, cy: cy, r: LR * 0.42, class: "tl-glint" }, g);
      mk("path", { d: `M${-LR - 5} ${cy - 10} Q0 ${cy - LR - 14} ${LR + 5} ${cy - 10} L${LR + 2} ${cy - 15} Q0 ${cy - LR - 8} ${-LR - 2} ${cy - 15} Z`, class: "tl-visor" }, g);
      return { k, halo, lens, T: 0, P: 0, col: "" };
    });
    mk("text", { x: 0, y: 196, "text-anchor": "middle", class: "tl-num" }, g).textContent = "0" + (i + 1);
    return { x, g, lamps, th: 0, w: 0 };
  });

  /* ---------- state ---------- */
  const state = ["red", "red", "red"];
  let qty = 2, pinOk = false, paid = false, checkT = [0, 0, 0];
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0;
  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };

  const power = () => heads.forEach((h, i) => h.lamps.forEach((l) => { l.P = l.k === state[i] ? 1 : 0; if (RM) l.T = l.P; }));
  const set = (i, s, why) => {
    if (state[i] === s) return;
    state[i] = s; power();
    if (!RM) heads[i].w += (s === "green" ? 0.55 : s === "amber" ? 0.35 : -0.45);
    // anything after a step that's no longer green goes back to red
    if (s !== "green") for (let j = i + 1; j < 3; j++) { if (state[j] !== "red") { state[j] = "red"; clearTimeout(checkT[j]); if (!RM) heads[j].w -= 0.3; } }
    power(); ui();
    say(`Step ${i + 1}, ${NAMES[i]}: ${s}${why ? ". " + why : ""}.`);
    host.dispatchEvent(new CustomEvent("tl:change", { bubbles: true, detail: { step: i, state: s } }));
    if (i === 0 && s === "green" && pinOk) later(() => check(1, () => pinOk, () => `delivers to ${pin.value} in 2 days`), RM ? 0 : 350);
    if (state[2] !== "green") paid = false;
    if (state.every((x) => x === "green")) host.dispatchEvent(new CustomEvent("tl:complete", { bubbles: true }));
    kick();
  };
  const check = (i, ok, okWhy, ms = CHECK) => {
    clearTimeout(checkT[i]); timers.delete(checkT[i]);
    set(i, "amber", "checking");
    checkT[i] = later(() => { if (ok()) set(i, "green", okWhy()); else set(i, "red", "that didn't check out"); }, RM ? 120 : ms);
  };

  const ui = () => {
    const total = qty * 620;
    qtyEl.textContent = String(qty); priceEl.textContent = fmt(total); totalEl.textContent = fmt(total + (pinOk ? 0 : 0));
    const ready = [true, state[0] === "green", state[0] === "green" && state[1] === "green"];
    pin.disabled = !ready[1]; payB.disabled = !ready[2] || state[2] !== "red";
    confirmB.disabled = state[0] !== "red";
    confirmB.textContent = state[0] === "green" ? "Confirmed" : state[0] === "amber" ? "Checking stock…" : "Looks right";
    payB.textContent = paid && state[2] === "green" ? "Paid" : state[2] === "amber" ? "Authorising…" : `Pay ${fmt(total)} with UPI`;
    const txt = [
      { red: "confirm the bag to start", amber: "checking stock…", green: `${qty} in stock · packed tonight` },
      { red: ready[1] ? (pin.value.length ? "six digits, please" : "your turn: where should it go?") : "waiting for the bag", amber: "checking delivery…", green: `delivers to ${pin.value} in 2 days` },
      { red: ready[2] ? "your turn: pay when ready" : "waiting for an address", amber: "authorising with your bank…", green: "paid · receipt sent" },
    ];
    steps.forEach((el, i) => {
      el.dataset.state = state[i]; el.classList.toggle("is-turn", ready[i] && state[i] !== "green");
      el.setAttribute("aria-label", `Step ${i + 1}, ${NAMES[i]}: ${state[i] === "amber" ? "checking" : state[i]}`);
      notes[i].textContent = txt[i][state[i]];
    });
    const g = state.filter((s) => s === "green").length;
    if (meta) meta.textContent = `${g} / 3 green`;
    if (readout) readout.textContent = state.map((s, i) => `${i + 1} ${s}`).join(" · ");
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    heads.forEach((hd, i) => {
      const L = i > 0 ? heads[i - 1].th : 0, R = i < 2 ? heads[i + 1].th : 0;
      hd.w += (-GL * Math.sin(hd.th) - DAMP * hd.w + KAP * (L - 2 * hd.th + R) + (gust ? gust(i) : 0)) * h;
      for (const l of hd.lamps) {
        const T4 = l.T ** 4;
        l.T += (l.P ? (1 - T4) / C_HEAT : -(T4 + 0.06 * l.T) / C_COOL) * h;
        l.T = clamp(l.T, 0, 1);
      }
    });
    heads.forEach((hd) => (hd.th += hd.w * h));
  };
  let gust = null;
  const render = () => {
    heads.forEach((hd) => {
      hd.g.setAttribute("transform", `translate(${hd.x} ${HY + 18 * (1 - ((hd.x - 450) / 460) ** 2) - 18}) rotate(${((hd.th * 180) / Math.PI).toFixed(2)})`);
      for (const l of hd.lamps) {
        const b = l.T ** 3, base = COLS[l.k], warm = 1 - l.T;            // cooler filament → redder, dimmer
        const lit = [base[0], base[1] * (1 - 0.35 * warm), base[2] * (1 - 0.7 * warm)];
        const off = [38, 37, 33];
        const c = lit.map((v, j) => Math.round(off[j] + (v - off[j]) * Math.min(1, b * 1.15 + 0.06)));
        const col = `rgb(${c[0]},${c[1]},${c[2]})`;
        if (col !== l.col) { l.col = col; l.lens.setAttribute("fill", col); l.halo.setAttribute("fill", `rgb(${lit.map(Math.round).join(",")})`); }
        l.halo.setAttribute("opacity", (b * 0.32).toFixed(3));
      }
    });
  };
  const settled = () => heads.every((hd) => Math.abs(hd.th) < 0.0015 && Math.abs(hd.w) < 0.004 && hd.lamps.every((l) => Math.abs(l.T - l.P) < 0.004)) && !gust;

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 4) { heads.forEach((hd) => { hd.th = hd.w = 0; hd.lamps.forEach((l) => (l.T = l.P)); }); render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  function kick() {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  }

  /* ---------- input ---------- */
  const changeQty = (d) => {
    const n = clamp(qty + d, 1, 9); if (n === qty) return; qty = n;
    if (state[0] !== "red") set(0, "red", "bag changed, confirm again"); else ui();
  };
  on(decB, "click", () => changeQty(-1)); on(incB, "click", () => changeQty(1));
  on(confirmB, "click", () => check(0, () => true, () => `${qty} in stock`));
  on(pin, "input", () => {
    pin.value = pin.value.replace(/\D/g, "").slice(0, 6);
    pinOk = /^[1-9]\d{5}$/.test(pin.value);
    if (pinOk) check(1, () => pinOk, () => `delivers to ${pin.value} in 2 days`);
    else if (state[1] !== "red") set(1, "red", "pincode changed");
    else ui();
  });
  on(payB, "click", () => { paid = true; check(2, () => true, () => "paid, receipt sent", CHECK * 1.4); });
  let lastPx = null;
  on(svg, "pointermove", (e) => {
    if (RM) return;
    const r = svg.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 900;
    if (lastPx !== null) {
      const vx = clamp(x - lastPx, -60, 60);
      heads.forEach((hd) => { const f = Math.exp(-(((x - hd.x) / 110) ** 2)); hd.w += vx * f * 0.006; });
      kick();
    }
    lastPx = x;
  });
  on(svg, "pointerleave", () => { lastPx = null; });

  host.__tl = { set: (i, s) => set(clamp(i | 0, 0, 2), s), get state() { return [...state]; }, get swing() { return heads.map((hd) => +hd.th.toFixed(3)); } };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });
  power(); heads.forEach((hd) => hd.lamps.forEach((l) => (l.T = l.P))); render(); ui();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    art.replaceChildren();
    host.querySelectorAll("[data-img]").forEach((el) => { el.style.backgroundImage = ""; });
    steps.forEach((el) => { delete el.dataset.state; el.classList.remove("is-turn"); });
    delete host.__tl;
  };
}
