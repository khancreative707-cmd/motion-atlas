import { reduced } from "../../js/core.js";

// Layouts in a 0..1 unit square: [x, y, w, h, radius(0..1 of min side), hue]
const LAYOUTS = {
  1: [[.12,.16,.16,.16,1,268],[.6,.1,.1,.1,1,300],[.78,.32,.18,.18,1,190],[.3,.42,.12,.12,1,330],[.08,.66,.2,.2,1,230],[.52,.5,.24,.24,1,268],[.42,.8,.09,.09,1,190],[.76,.7,.13,.13,1,300],[.24,.06,.07,.07,1,210]],
  2: null, 3: null, 4: null,
};
// 3x3 grid
LAYOUTS[2] = Array.from({ length: 9 }, (_, i) => { const c = i % 3, r = (i / 3) | 0; return [.14 + c * .25, .14 + r * .25, .22, .22, .22, 250 + c * 20 - r * 10]; });
// bar chart
const H = [.3, .5, .42, .66, .54, .78, .62, .86, .72];
LAYOUTS[3] = H.map((h, i) => [.1 + i * .089, .86 - h, .06, h, .25, 150 + i * 6]);
// checkmark made of dots
const pts = [[.24, .52], [.32, .6], [.4, .68], [.48, .58], [.56, .48], [.64, .38], [.72, .28], [.8, .18], [.44, .72]];
LAYOUTS[4] = pts.map(([x, y], i) => { const s = i === 8 ? 0 : .1; return [x - s / 2, y - s / 2, s, s, 1, 155]; });
LAYOUTS[4][8] = [.5, .5, 0, 0, 1, 155];
const LABELS = { 1: ["capture", "a mess, on purpose"], 2: ["organize", "nine boxes, no notes"], 3: ["measure", "bars don’t lie, much"], 4: ["ship", "tick, done, lunch"] };

export default function mount(root) {
  const demo = root.querySelector(".ma-sticky-story");
  const vp = root.querySelector(".mst-viewport");
  if (!demo || !vp) return () => {};
  const canvas = demo.querySelector(".mst-canvas");
  const bits = [...demo.querySelectorAll(".mst-bit")];
  const steps = [...demo.querySelectorAll(".mst-step")];
  const label = demo.querySelector(".mst-label");
  const aside = demo.querySelector(".mst-aside");
  const count = demo.querySelector(".mst-count b");
  let current = 0;

  const apply = (n) => {
    const size = canvas.clientWidth || 280;
    const L = LAYOUTS[n];
    bits.forEach((b, i) => {
      const [x, y, w, h, r, hue] = L[i];
      const pw = w * size, ph = h * size;
      b.style.setProperty("--i", n % 2 ? i : 8 - i);
      b.style.transform = `translate(${x * size}px, ${y * size}px)`;
      b.style.width = pw + "px"; b.style.height = ph + "px";
      b.style.borderRadius = r * Math.min(pw, ph) / (r === 1 ? 2 : 1) + "px";
      b.style.backgroundColor = n === 4 ? "var(--ma-signal)" : `rgb(242 241 234 / ${(0.62 + ((i * 37) % 9) / 24).toFixed(2)})`;
      b.style.opacity = w === 0 ? "0" : "1";
    });
  };
  const setStep = (n) => {
    if (n === current) return;
    current = n;
    demo.dataset.step = n;
    steps.forEach((s) => s.classList.toggle("is-active", +s.dataset.step === n));
    if (label) {
      label.textContent = LABELS[n][0];
      if (aside) aside.textContent = LABELS[n][1];
      if (!reduced()) [label, aside].filter(Boolean).forEach((el, k) => el.animate([{ opacity: 0, transform: "translateY(6px)", filter: "blur(4px)" }, { opacity: 1, transform: "none", filter: "blur(0)" }], { duration: 460, delay: k * 60, easing: "cubic-bezier(0.23,1,0.32,1)", fill: "backwards" }));
    }
    if (count) count.textContent = String(n).padStart(2, "0");
    apply(n);
  };

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) setStep(+e.target.dataset.step);
  }, { root: vp, rootMargin: "-45% 0px -45% 0px", threshold: 0 });
  steps.forEach((s) => io.observe(s));
  setStep(1);
  const ro = new ResizeObserver(() => apply(current || 1));
  ro.observe(canvas);

  return () => { io.disconnect(); ro.disconnect(); bits.forEach((b) => b.removeAttribute("style")); steps.forEach((s) => s.classList.remove("is-active")); demo.dataset.step = "1"; };
}
