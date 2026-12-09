// Adds/removes [data-pressed] so pointer, touch and keyboard share one press state.
export default function mount(root) {
  const targets = [...root.querySelectorAll("[data-press]")];
  const offs = [];
  const on = (el) => el.setAttribute("data-pressed", "");
  const off = (el) => el.removeAttribute("data-pressed");
  for (const el of targets) {
    const down = (e) => { if (e.button > 0) return; on(el); };
    const up = () => off(el);
    const key = (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) on(el); };
    const keyup = (e) => { if (e.key === " " || e.key === "Enter") off(el); };
    const evs = [["pointerdown", down], ["pointerup", up], ["pointerleave", up], ["pointercancel", up], ["keydown", key], ["keyup", keyup], ["blur", up]];
    evs.forEach(([t, f]) => el.addEventListener(t, f));
    offs.push(() => { evs.forEach(([t, f]) => el.removeEventListener(t, f)); off(el); });
  }
  return () => offs.forEach((f) => f());
}
