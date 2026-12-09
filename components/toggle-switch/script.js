export default function mount(root) {
  const el = root.querySelector(".ma-toggle-switch");
  if (!el) return () => {};
  const offs = [];
  const on = (t, ev, fn) => { t.addEventListener(ev, fn); offs.push(() => t.removeEventListener(ev, fn)); };
  const badge = el.querySelector("[data-mts-count]");
  const cardSwitches = [...el.querySelectorAll(".mts-card .mts-switch")];
  const count = () => { if (badge) badge.textContent = `${cardSwitches.filter((s) => s.getAttribute("aria-checked") === "true").length} on`; };

  el.querySelectorAll(".mts-switch").forEach((s) => {
    on(s, "click", () => {
      if (s.disabled) return;
      s.setAttribute("aria-checked", String(s.getAttribute("aria-checked") !== "true"));
      count();
    });
    // keyboard squish: Space/Enter hold shows the same press state as the pointer
    on(s, "keydown", (e) => { if (e.key === " " || e.key === "Enter") s.classList.add("is-pressed"); });
    on(s, "keyup", () => s.classList.remove("is-pressed"));
    on(s, "blur", () => s.classList.remove("is-pressed"));
  });
  count();
  return () => offs.forEach((f) => f());
}
