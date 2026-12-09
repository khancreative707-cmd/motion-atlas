import { clamp, reduced } from "../../js/core.js";

export default function mount(root) {
  const host = root.querySelector(".ma-neumorphism");
  if (!host) return () => {};
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const lcdLabel = host.querySelector(".mnm-lcd-label"), lcdVal = host.querySelector(".mnm-lcd-val");
  const ledA = host.querySelector(".mnm-led-a");
  let lcdTimer = 0;
  const flash = () => { if (reduced() || !ledA) return; ledA.classList.remove("is-flash"); void ledA.offsetWidth; ledA.classList.add("is-flash"); };

  // --- knob: rotate by dragging around its centre (or vertically), arrows/PageUp/Home/End on keyboard
  const knob = host.querySelector(".mnm-knob");
  let value = +knob.getAttribute("aria-valuenow") || 0;
  const setValue = (v) => {
    value = Math.round(clamp(v, 0, 100));
    knob.style.setProperty("--v", (value / 100).toFixed(3));
    knob.setAttribute("aria-valuenow", String(value));
    clearTimeout(lcdTimer); lcdLabel.textContent = "CUTOFF"; lcdVal.textContent = String(value).padStart(2, "0");
  };
  let drag = null;
  const angle = (e) => { const r = knob.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
  on(knob, "pointerdown", (e) => { knob.setPointerCapture(e.pointerId); knob.classList.add("is-drag"); drag = { a: angle(e), y: e.clientY, v: value }; e.preventDefault(); });
  on(knob, "pointermove", (e) => {
    if (!drag) return;
    const a = angle(e); let d = a - drag.a; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
    drag.a = a;
    // rotational drag (270deg = full range) blended with vertical drag for small knobs
    const dy = drag.y - e.clientY; drag.y = e.clientY;
    drag.v = clamp(drag.v + (d / (Math.PI * 1.5)) * 100 + dy * 0.25, 0, 100);
    setValue(drag.v);
  });
  const end = () => { drag = null; knob.classList.remove("is-drag"); };
  on(knob, "pointerup", end); on(knob, "pointercancel", end);
  on(knob, "keydown", (e) => {
    const step = { ArrowUp: 2, ArrowRight: 2, ArrowDown: -2, ArrowLeft: -2, PageUp: 10, PageDown: -10 }[e.key];
    if (step) { e.preventDefault(); setValue(value + step); }
    else if (e.key === "Home") { e.preventDefault(); setValue(0); }
    else if (e.key === "End") { e.preventDefault(); setValue(100); }
  });
  on(knob, "wheel", (e) => { if (document.activeElement !== knob) return; e.preventDefault(); setValue(value - Math.sign(e.deltaY) * 2); }, { passive: false });

  // --- pads: latch on/off, the LCD shows the pad name briefly
  host.querySelectorAll(".mnm-key").forEach((k) => on(k, "click", () => {
    const p = k.getAttribute("aria-pressed") !== "true";
    k.setAttribute("aria-pressed", String(p));
    lcdLabel.textContent = k.dataset.name || "PAD"; lcdVal.textContent = p ? "ON" : "OFF";
    flash(); clearTimeout(lcdTimer); lcdTimer = setTimeout(() => setValue(value), 1100);
  }));
  const sw = host.querySelector(".mnm-switch");
  on(sw, "click", () => { sw.setAttribute("aria-checked", String(sw.getAttribute("aria-checked") !== "true")); flash(); });

  return () => { clearTimeout(lcdTimer); offs.forEach((f) => f()); };
}
