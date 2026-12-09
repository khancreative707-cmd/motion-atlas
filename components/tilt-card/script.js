import { spring, springs, reduced, finePointer, loopWhileVisible, clamp } from "../../js/core.js";

export default function mount(root) {
  const card = root.querySelector(".mtc-card");
  if (!card) return () => {};
  if (reduced()) { card.style.transform = ""; return () => {}; }
  const read = root.querySelector(".mtc-read");
  let lastRead = "";
  const max = parseFloat(card.dataset.max || 14);
  const glare = parseFloat(card.dataset.glare || 0.55);
  let rx = 0, ry = 0, gx = 50, gy = 50, ga = 0;
  const render = () => {
    card.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    card.style.setProperty("--mtc-gx", gx + "%");
    card.style.setProperty("--mtc-gy", gy + "%");
    card.style.setProperty("--mtc-ga", ga.toFixed(3));
    const t = `rx ${rx.toFixed(1)}° · ry ${ry.toFixed(1)}°`;
    if (read && t !== lastRead) { lastRead = t; read.textContent = t; }
  };
  const cfg = { ...springs.bouncy, damping: 18 };
  const sx = spring(0, { ...cfg, onUpdate: (v) => { rx = v; render(); } });
  const sy = spring(0, { ...cfg, onUpdate: (v) => { ry = v; render(); } });
  const sa = spring(0, { ...springs.gentle, onUpdate: (v) => { ga = v; render(); } });
  const offs = [];

  if (finePointer()) {
    const move = (e) => {
      const r = card.getBoundingClientRect();
      const px = clamp((e.clientX - r.left) / r.width, 0, 1), py = clamp((e.clientY - r.top) / r.height, 0, 1);
      sx.set((0.5 - py) * 2 * max); sy.set((px - 0.5) * 2 * max);
      gx = px * 100; gy = py * 100; sa.set(glare);
    };
    const leave = () => { sx.set(0); sy.set(0); sa.set(0); };
    const focus = () => { sx.set(max * 0.35); sy.set(-max * 0.35); gx = 25; gy = 15; sa.set(glare * 0.6); };
    card.addEventListener("pointermove", move);
    card.addEventListener("pointerleave", leave);
    card.addEventListener("focus", focus);
    card.addEventListener("blur", leave);
    offs.push(() => { card.removeEventListener("pointermove", move); card.removeEventListener("pointerleave", leave); card.removeEventListener("focus", focus); card.removeEventListener("blur", leave); });
  } else {
    // touch: slow Lissajous sway, no gyroscope needed
    const stop = loopWhileVisible(card, (t) => {
      rx = Math.sin(t * 0.9) * max * 0.45;
      ry = Math.cos(t * 0.6) * max * 0.6;
      gx = 50 + Math.cos(t * 0.6) * 40; gy = 50 - Math.sin(t * 0.9) * 40; ga = glare * 0.8;
      render();
    });
    offs.push(stop);
  }
  return () => { offs.forEach((f) => f()); sx.stop(); sy.stop(); sa.stop(); card.style.transform = ""; if (read) read.textContent = "rx 0.0° · ry 0.0°"; ["--mtc-gx", "--mtc-gy", "--mtc-ga"].forEach((p) => card.style.removeProperty(p)); };
}
