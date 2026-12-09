import { spring, clamp, reduced } from "../../js/core.js";

export default function mount(root) {
  const frame = root.querySelector(".ba-frame");
  const handle = root.querySelector(".ba-handle");
  const tagL = root.querySelector(".ba-tag-l");
  const tagR = root.querySelector(".ba-tag-r");
  const valL = root.querySelector(".ba-val-l");
  const valR = root.querySelector(".ba-val-r");
  if (!frame || !handle) return () => {};

  let target = 50, touched = false;
  const timers = [];
  const render = (v) => {
    frame.style.setProperty("--pos", v.toFixed(2) + "%");
    tagL.classList.toggle("is-hidden", v < 16);
    tagR.classList.toggle("is-hidden", v > 84);
    if (valL) { const r = Math.round(v); valL.textContent = String(r).padStart(2, "0"); valR.textContent = String(100 - r).padStart(2, "0"); }
  };
  const pos = spring(50, { stiffness: 520, damping: 42, onUpdate: render });
  const setValue = (v, immediate = false) => {
    target = clamp(v, 0, 100);
    const r = Math.round(target);
    handle.setAttribute("aria-valuenow", String(r));
    handle.setAttribute("aria-valuetext", `${r}% raw, ${100 - r}% graded`);
    immediate ? pos.jump(target) : pos.set(target);
  };
  const fromEvent = (e) => {
    const r = frame.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * 100;
  };

  let dragging = false, pid = null;
  const down = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    touched = true;
    dragging = true; pid = e.pointerId;
    frame.setPointerCapture?.(pid);
    frame.classList.add("is-dragging");
    setValue(fromEvent(e));
    handle.focus({ preventScroll: true });
  };
  const move = (e) => { if (dragging && e.pointerId === pid) setValue(fromEvent(e)); };
  const up = (e) => {
    if (!dragging || e.pointerId !== pid) return;
    dragging = false;
    frame.classList.remove("is-dragging");
    try { frame.releasePointerCapture(pid); } catch {}
  };
  const key = (e) => {
    const step = e.shiftKey ? 10 : 2;
    const map = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step, PageDown: -10, PageUp: 10 };
    if (e.key in map) setValue(target + map[e.key]);
    else if (e.key === "Home") setValue(0);
    else if (e.key === "End") setValue(100);
    else return;
    touched = true;
    e.preventDefault();
  };

  frame.addEventListener("pointerdown", down);
  frame.addEventListener("pointermove", move);
  frame.addEventListener("pointerup", up);
  frame.addEventListener("pointercancel", up);
  handle.addEventListener("keydown", key);

  // A one-time "peek" the first time the frame is seen, so people know it moves.
  let io = null;
  if (!reduced() && "IntersectionObserver" in window) {
    io = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      io.disconnect(); io = null;
      timers.push(setTimeout(() => { if (!touched) setValue(34); }, 350));
      timers.push(setTimeout(() => { if (!touched) setValue(50); }, 1000));
    }, { threshold: 0.5 });
    io.observe(frame);
  }
  render(50);

  return () => {
    io?.disconnect();
    timers.forEach(clearTimeout);
    pos.stop();
    frame.removeEventListener("pointerdown", down);
    frame.removeEventListener("pointermove", move);
    frame.removeEventListener("pointerup", up);
    frame.removeEventListener("pointercancel", up);
    handle.removeEventListener("keydown", key);
  };
}
