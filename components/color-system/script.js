// Color system: live semantic-token swatches, hue re-tint and theme picker, scoped to the demo root.
export default function mount(root) {
  const demo = root.querySelector(".ma-color-system");
  if (!demo) return () => {};
  const swatches = [...demo.querySelectorAll(".mcs-sw")];
  const themeBtns = [...demo.querySelectorAll("[data-theme-pick]")];
  const hue = demo.querySelector(".mcs-hue input");
  const hueOut = demo.querySelector(".mcs-hue-out");
  const toast = demo.querySelector(".mcs-toast");
  const hueOuts = [...demo.querySelectorAll("[data-hue-out]")];
  const hueName = demo.querySelector("[data-hue-name]");
  // Nearest named hue for the plate caption (a small editorial touch).
  const NAMES = [[0, "Rose"], [25, "Vermilion"], [50, "Clay"], [75, "Amber"], [100, "Citron"], [125, "Lime"], [148, "Moss"], [165, "Jade"], [195, "Lagoon"], [215, "Ice"], [245, "Cobalt"], [285, "Iris"], [320, "Orchid"], [345, "Rose"], [360, "Rose"]];
  const nameFor = (h) => NAMES.reduce((a, b) => (Math.abs(b[0] - h) < Math.abs(a[0] - h) ? b : a))[1];
  let toastTimer = 0, flashTimer = 0, raf = 0;

  // start on the page theme so the demo matches its surroundings
  const pageTheme = document.documentElement.dataset.theme;
  if (["dark", "light", "dim", "contrast"].includes(pageTheme)) demo.dataset.theme = pageTheme;

  const tidy = (v) => v.trim().replace(/(\d*\.\d{3})\d+/g, "$1").replace(/\s+/g, " ");

  // Read every token's computed value from the demo root (where data-theme + --ma-hue live).
  const readValues = () => {
    raf = 0;
    const cs = getComputedStyle(demo);
    for (const sw of swatches) {
      const v = tidy(cs.getPropertyValue(sw.dataset.var));
      const el = sw.querySelector(".mcs-val");
      if (el && el.textContent !== v) el.textContent = v || "—";
    }
  };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(readValues); };

  const setTheme = (t) => {
    demo.dataset.theme = t;
    themeBtns.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.themePick === t)));
    schedule();
  };
  themeBtns.forEach((b) => { if (b.dataset.themePick === demo.dataset.theme) setTheme(b.dataset.themePick); });

  const onTheme = (e) => {
    const b = e.target.closest("[data-theme-pick]");
    if (b) setTheme(b.dataset.themePick);
  };
  const onThemeKey = (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const i = themeBtns.findIndex((b) => b.getAttribute("aria-checked") === "true");
    const n = themeBtns[(i + (e.key === "ArrowRight" ? 1 : themeBtns.length - 1)) % themeBtns.length];
    setTheme(n.dataset.themePick); n.focus(); e.preventDefault();
  };
  const themes = demo.querySelector(".mcs-themes");
  themes.addEventListener("click", onTheme);
  themes.addEventListener("keydown", onThemeKey);

  const onHue = () => {
    demo.style.setProperty("--ma-hue", hue.value);
    hueOut.textContent = `${hue.value}°`;
    hueOuts.forEach((o) => (o.textContent = `${hue.value}°`));
    if (hueName) hueName.textContent = nameFor(+hue.value);
    schedule();
  };
  hue.addEventListener("input", onHue);

  const showToast = (name, ok) => {
    toast.innerHTML = ok
      ? `<span class="mcs-tick" aria-hidden="true"><svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.5l2.2 2.2L9.5 3.5"/></svg></span>Copied <code>var(${name})</code>`
      : `Select &amp; copy <code>var(${name})</code>`;
    toast.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-on"), 1600);
  };

  const copy = async (text) => {
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    } catch (_) { /* fall through */ }
    try {
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", "");
      ta.style.cssText = "position:absolute;left:-9999px;top:0;opacity:0";
      demo.append(ta); ta.select();
      const ok = document.execCommand && document.execCommand("copy");
      ta.remove();
      return !!ok;
    } catch (_) { return false; }
  };

  const onSwatch = async (e) => {
    const sw = e.target.closest(".mcs-sw");
    if (!sw) return;
    const name = sw.dataset.var;
    const ok = await copy(`var(${name})`);
    swatches.forEach((s) => s.classList.remove("is-copied"));
    sw.classList.add("is-copied");
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => sw.classList.remove("is-copied"), 1200);
    showToast(name, ok);
  };
  const groups = demo.querySelector(".mcs-groups");
  groups.addEventListener("click", onSwatch);

  // values also change when the page theme flips outside the demo
  const mo = new MutationObserver(schedule);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  readValues();

  return () => {
    themes.removeEventListener("click", onTheme);
    themes.removeEventListener("keydown", onThemeKey);
    hue.removeEventListener("input", onHue);
    groups.removeEventListener("click", onSwatch);
    mo.disconnect();
    cancelAnimationFrame(raf);
    clearTimeout(toastTimer); clearTimeout(flashTimer);
  };
}
