export default function mount(root) {
  const el = root.querySelector(".ma-checkbox-radio");
  if (!el) return () => {};
  const offs = [];
  const on = (t, ev, fn) => { t.addEventListener(ev, fn); offs.push(() => t.removeEventListener(ev, fn)); };

  // parent / child tri-state
  const parent = el.querySelector("#mcr-all");
  const kids = (parent?.getAttribute("aria-controls") || "").split(/\s+/).filter(Boolean).map((id) => el.querySelector(`#${id}`)).filter(Boolean);
  const count = el.querySelector("[data-mcr-count]");
  const sync = () => {
    const n = kids.filter((k) => k.checked).length;
    parent.checked = n === kids.length;
    parent.indeterminate = n > 0 && n < kids.length;
    if (count) count.textContent = n === 0 ? "None selected" : n === kids.length ? "All selected" : `${n} of ${kids.length} selected`;
  };
  if (parent) {
    on(parent, "change", () => { kids.forEach((k) => (k.checked = parent.checked)); sync(); });
    kids.forEach((k) => on(k, "change", sync));
    sync();
  }

  // radio cards: sliding selection
  const cards = el.querySelector(".mcr-cards");
  const slider = el.querySelector(".mcr-slider");
  const foot = el.querySelector("[data-mcr-plan]");
  const radios = [...el.querySelectorAll('.mcr-cards input[type="radio"]')];
  const place = () => {
    const r = radios.find((x) => x.checked);
    if (!r || !slider) return;
    const card = r.closest(".mcr-card");
    slider.style.setProperty("--y", `${card.offsetTop}px`);
    slider.style.setProperty("--h", `${card.offsetHeight}px`);
  };
  radios.forEach((r) => on(r, "change", () => {
    place();
    if (foot) foot.textContent = `${r.closest(".mcr-card").querySelector("b").textContent} selected · billed monthly`;
  }));
  // place without animating first
  if (slider) {
    slider.style.transition = "none";
    place();
    void slider.offsetHeight;
    slider.style.transition = "";
    slider.classList.add("is-ready");
  }
  const ro = new ResizeObserver(place);
  if (cards) ro.observe(cards);

  return () => { offs.forEach((f) => f()); ro.disconnect(); };
}
