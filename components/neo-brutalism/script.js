// Neo-brutalism is mostly CSS; this wires the switches and the like counter.
export default function mount(root) {
  const host = root.querySelector(".ma-neo-brutalism");
  if (!host) return () => {};
  const offs = [];
  const on = (el, ev, fn) => { el.addEventListener(ev, fn); offs.push(() => el.removeEventListener(ev, fn)); };
  host.querySelectorAll(".mnb-toggle").forEach((t) => on(t, "click", () => t.setAttribute("aria-checked", String(t.getAttribute("aria-checked") !== "true"))));
  const like = host.querySelector(".mnb-like");
  const count = host.querySelector(".mnb-count");
  if (like && count) on(like, "click", () => {
    const pressed = like.getAttribute("aria-pressed") !== "true";
    like.setAttribute("aria-pressed", String(pressed));
    count.textContent = String(+count.textContent + (pressed ? 1 : -1));
  });
  // keyboard presses get the same slam as a pointer press
  host.querySelectorAll(".mnb-btn").forEach((b) => {
    on(b, "keydown", (e) => { if (e.key === " " || e.key === "Enter") b.classList.add("is-pressed"); });
    on(b, "keyup", () => b.classList.remove("is-pressed"));
    on(b, "blur", () => b.classList.remove("is-pressed"));
  });
  return () => offs.forEach((f) => f());
}
