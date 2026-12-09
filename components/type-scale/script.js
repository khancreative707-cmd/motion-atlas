import { loopWhileVisible, reduced } from "../../js/core.js";

// Fluid type specimen: container-width slider (cqi clamps), live px readouts,
// variable-font axis playground with per-axis support detection, and a tabular-nums counter.
export default function mount(root) {
  const el = root.querySelector(".ma-type-scale");
  if (!el) return () => {};
  const offs = [];
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  const fill = (input) => {
    const p = ((input.value - input.min) / (input.max - input.min)) * 100;
    input.style.setProperty("--p", `${p}%`);
  };

  // ---- container width ----
  const spec = el.querySelector(".mts-spec");
  const width = el.querySelector('[data-ctl="width"]');
  const widthOut = el.querySelector(".mts-width-out");
  const rows = [...el.querySelectorAll(".mts-row")].map((r) => ({ s: r.querySelector(".mts-s, .mts-num"), out: r.querySelector(".mts-meta i") }));
  const readout = () => {
    widthOut.textContent = `${Math.round(spec.getBoundingClientRect().width)}px`;
    rows.forEach(({ s, out }, i) => {
      if (!s || !out || i === rows.length - 1) return;
      const fs = parseFloat(getComputedStyle(s).fontSize);
      out.textContent = `${fs.toFixed(fs < 20 ? 1 : 0)}px`;
    });
  };
  const onWidth = () => { spec.style.width = `${width.value}%`; fill(width); };
  on(width, "input", onWidth);
  onWidth();
  const ro = new ResizeObserver(readout);
  ro.observe(spec);
  offs.push(() => ro.disconnect());
  readout();

  // ---- variable axes ----
  const word = el.querySelector(".mts-var-word");
  const code = el.querySelector(".mts-fvs");
  const axes = [...el.querySelectorAll(".mts-axis")].map((a) => ({ a, name: a.dataset.axis, input: a.querySelector("input"), out: a.querySelector("output"), chip: a.querySelector(".mts-chip") }));
  const vals = {};
  const applyAxes = () => {
    axes.forEach(({ name, input, out }) => { vals[name] = +input.value; word.style.setProperty(`--${name}`, input.value); out.textContent = input.value; fill(input); });
    const fv = axes.filter(({ a }) => !a.dataset.css).map(({ name }) => `"${name}" ${vals[name]}`).join(", ");
    code.textContent = `font-variation-settings: ${fv}; font-style: ${vals.ital ? "italic" : "normal"}; letter-spacing: ${(vals.trak / 1000).toFixed(3)}em; font-size: ${vals.size}cqi;`;
    word.style.fontStyle = vals.ital ? "italic" : "normal";
  };
  axes.forEach(({ input }) => on(input, "input", applyAxes));
  applyAxes();

  // Detect which axes the loaded font really has by measuring advance-width changes at each axis' extremes.
  const probe = document.createElement("span");
  probe.textContent = "Wonky Aa Motion Wwgy 0123";
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText = `position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;font-size:40px;font-weight:400;font-family:${getComputedStyle(word).fontFamily}`;
  el.append(probe);
  offs.push(() => probe.remove());
  const w = (fvs) => { probe.style.fontVariationSettings = fvs; return probe.getBoundingClientRect().width; };
  const check = () => axes.forEach(({ a, name, input, chip }) => {
    if (a.dataset.css) { a.dataset.live = "css"; return; }
    const yes = Math.abs(w(`"${name}" ${input.min}`) - w(`"${name}" ${input.max}`)) > 0.5;
    a.dataset.live = yes ? "yes" : "no";
    chip.textContent = yes ? "live" : name === "wght" ? "stepped" : "n/a";
    chip.title = yes ? `The font has a real ${name} axis` : `This font has no ${name} axis here; the setting is harmless and applies on fonts that do`;
    if (yes) input.removeAttribute("aria-description"); else input.setAttribute("aria-description", "Not supported by the current font");
  });
  check();
  // re-check once webfonts finish loading (Fraunces may arrive after mount)
  let alive = true;
  offs.push(() => { alive = false; });
  document.fonts?.ready?.then(() => { if (alive) { check(); readout(); } });

  // ---- tabular counter ----
  const tab = el.querySelector(".mts-tab"), prop = el.querySelector(".mts-prop");
  const fmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  let n = 1284903.27, acc = 0, prevT = 0;
  const paint = () => { const s = fmt.format(n); tab.textContent = s; prop.textContent = s; };
  paint();
  if (!reduced()) {
    offs.push(loopWhileVisible(el, (t) => {
      acc += t - prevT; prevT = t;
      if (acc < 0.085) return;
      acc = 0;
      n += Math.random() * 137.31 + (Math.random() < 0.08 ? 2111.1 : 1);
      paint();
    }));
  }

  return () => offs.forEach((f) => f());
}
