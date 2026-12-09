import { spring, springs, reduced, loopWhileVisible, finePointer, clamp } from "../../js/core.js";

// Drives --rx/--ry (tilt), --mx/--my (glare position), --bx/--by (foil offset) and --o (intensity) with springs.
function rig(card) {
  const st = { x: 0.5, y: 0.5, o: 0 };
  const paint = () => {
    const dx = st.x - 0.5, dy = st.y - 0.5;
    card.style.setProperty("--ry", `${(dx * 26).toFixed(2)}deg`);
    card.style.setProperty("--rx", `${(-dy * 26).toFixed(2)}deg`);
    card.style.setProperty("--mx", `${(st.x * 100).toFixed(1)}%`);
    card.style.setProperty("--my", `${(st.y * 100).toFixed(1)}%`);
    card.style.setProperty("--bx", `${(50 + dx * 90).toFixed(1)}%`);
    card.style.setProperty("--by", `${(50 + dy * 90).toFixed(1)}%`);
    card.style.setProperty("--o", st.o.toFixed(3));
  };
  const opt = { ...springs.gentle, stiffness: 170, damping: 18 };
  const sx = spring(0.5, { ...opt, onUpdate: (v) => { st.x = v; paint(); } });
  const sy = spring(0.5, { ...opt, onUpdate: (v) => { st.y = v; paint(); } });
  const so = spring(0, { ...springs.gentle, onUpdate: (v) => { st.o = v; paint(); } });
  paint();
  return { st, paint, sx, sy, so, stop() { sx.stop(); sy.stop(); so.stop(); } };
}

export default function mount(root) {
  const cards = [...root.querySelectorAll(".ma-holo-card .mhc-card")];
  if (!cards.length) return () => {};
  const rigs = cards.map(rig);
  const offs = [];

  if (reduced()) {
    rigs.forEach((r, i) => { r.st.x = i ? 0.62 : 0.38; r.st.y = 0.35; r.st.o = 0.35; r.paint(); r.card = cards[i]; });
    // still respond, without motion: snap foil to pointer
    cards.forEach((card, i) => {
      const mv = (e) => { const b = card.getBoundingClientRect(); const R = rigs[i]; R.st.x = clamp((e.clientX - b.left) / b.width, 0, 1); R.st.y = clamp((e.clientY - b.top) / b.height, 0, 1); R.st.o = 0.6; R.paint(); };
      card.addEventListener("pointermove", mv); offs.push(() => card.removeEventListener("pointermove", mv));
    });
    return () => offs.forEach((f) => f());
  }

  const active = new Set();
  cards.forEach((card, i) => {
    const R = rigs[i];
    const move = (e) => {
      if (e.pointerType === "touch" && e.type === "pointermove" && !active.has(i)) return;
      const b = card.getBoundingClientRect();
      R.sx.set(clamp((e.clientX - b.left) / b.width, 0, 1));
      R.sy.set(clamp((e.clientY - b.top) / b.height, 0, 1));
      R.so.set(1);
    };
    const enter = (e) => { active.add(i); move(e); };
    const leave = () => { active.delete(i); R.sx.set(0.5); R.sy.set(0.5); R.so.set(0); };
    // keyboard: arrow keys tilt, like rotating a card in hand
    const key = (e) => {
      const d = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.25], ArrowDown: [0, 0.25] }[e.key];
      if (!d) return; e.preventDefault(); active.add(i);
      R.sx.set(clamp(0.5 + d[0], 0, 1)); R.sy.set(clamp(0.5 + d[1], 0, 1)); R.so.set(1);
    };
    const blur = () => leave();
    card.addEventListener("pointerenter", enter);
    card.addEventListener("pointerdown", enter);
    card.addEventListener("pointermove", move);
    card.addEventListener("pointerleave", leave);
    card.addEventListener("pointercancel", leave);
    card.addEventListener("keydown", key);
    card.addEventListener("blur", blur);
    offs.push(() => {
      card.removeEventListener("pointerenter", enter); card.removeEventListener("pointerdown", enter);
      card.removeEventListener("pointermove", move); card.removeEventListener("pointerleave", leave);
      card.removeEventListener("pointercancel", leave); card.removeEventListener("keydown", key); card.removeEventListener("blur", blur);
    });
  });

  // idle shimmer: a slow figure-eight on any card nobody is touching (the only motion on touch devices)
  const host = root.matches?.(".ma-holo-card") ? root : root.querySelector(".ma-holo-card");
  const idleAmp = finePointer() ? 0.12 : 0.22;
  const stopLoop = loopWhileVisible(host, (t) => {
    rigs.forEach((R, i) => {
      if (active.has(i) || Math.abs(R.so.velocity) > 0.01 || R.st.o > 0.05) return;
      const a = t * 0.7 + i * 2.1;
      R.st.x = 0.5 + Math.sin(a) * idleAmp; R.st.y = 0.5 + Math.sin(a * 2) * idleAmp * 0.5;
      R.paint();
    });
  });
  offs.push(stopLoop);

  return () => { offs.forEach((f) => f()); rigs.forEach((r) => r.stop()); cards.forEach((c) => c.removeAttribute("style")); };
}
