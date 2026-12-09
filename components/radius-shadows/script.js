// Radius + elevation: generates the superellipse clip-path and switches the light direction.
let uid = 0;

/** Superellipse |x|^n + |y|^n = 1 as an objectBoundingBox path (0..1 coords). */
export function squirclePath(n = 5, steps = 72) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const c = Math.cos(t), s = Math.sin(t);
    const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
    const y = Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
    pts.push(`${(0.5 + x * 0.5).toFixed(4)} ${(0.5 + y * 0.5).toFixed(4)}`);
  }
  return `M${pts.join(" L")} Z`;
}

export default function mount(root) {
  const el = root.querySelector(".ma-radius-shadows");
  if (!el) return () => {};

  // unique clipPath id so several instances can coexist on one page
  const clip = el.querySelector("clipPath");
  const path = el.querySelector(".mrs-squircle-path");
  const shape = el.querySelector(".mrs-squircle");
  const id = `ma-radius-shadows-squircle-${++uid}`;
  clip.id = id;
  shape.style.clipPath = `url(#${id})`;

  const n = el.querySelector(".mrs-n input");
  const nOut = el.querySelector(".mrs-n output");
  const draw = () => { path.setAttribute("d", squirclePath(+n.value)); nOut.textContent = n.value; };
  n.addEventListener("input", draw);
  draw();

  const group = el.querySelector(".mrs-light");
  const btns = [...group.querySelectorAll("button")];
  const readout = el.querySelector(".mrs-readout");
  const setDir = (b) => {
    el.dataset.light = b.dataset.dir;
    if (readout) readout.textContent = b.dataset.dir === "overhead" ? "overhead" : `from ${b.dataset.dir.replace("-", " ")}`;
    btns.forEach((x) => x.setAttribute("aria-checked", String(x === b)));
  };
  const onClick = (e) => { const b = e.target.closest("button"); if (b) setDir(b); };
  const onKey = (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = btns.findIndex((b) => b.getAttribute("aria-checked") === "true");
    const b = btns[(i + (e.key === "ArrowRight" ? 1 : btns.length - 1)) % btns.length];
    setDir(b); b.focus(); e.preventDefault();
  };
  group.addEventListener("click", onClick);
  group.addEventListener("keydown", onKey);

  return () => {
    n.removeEventListener("input", draw);
    group.removeEventListener("click", onClick);
    group.removeEventListener("keydown", onKey);
  };
}
