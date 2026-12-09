// Tiny regex tokenizer: good enough for docs snippets, not a parser.
const RULES = {
  html: [
    ["com", /<!--[\s\S]*?-->/y],
    ["tag", /<\/?[a-zA-Z][\w-]*/y],
    ["punc", /\/?>/y],
    ["attr", /[a-zA-Z-:]+(?==)/y],
    ["str", /"[^"]*"|'[^']*'/y],
  ],
  css: [
    ["com", /\/\*[\s\S]*?\*\//y],
    ["kw", /@[\w-]+/y],
    ["prop", /[\w-]+(?=\s*:[^:{;]*;)/y],
    ["sel", /[.#]?[a-zA-Z][\w-]*(?::[\w-]+)?(?=[^{};]*\{)/y],
    ["num", /-?\d*\.?\d+(?:ms|s|px|rem|em|%|deg|vh|vw)?/y],
    ["fn", /[a-zA-Z-]+(?=\()/y],
    ["str", /"[^"]*"|'[^']*'/y],
    ["punc", /[{}();:,]/y],
  ],
  js: [
    ["com", /\/\/[^\n]*|\/\*[\s\S]*?\*\//y],
    ["str", /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/y],
    ["kw", /\b(?:import|from|export|default|const|let|var|function|return|if|else|new|await|async|for|of|in|true|false|null|undefined)\b/y],
    ["num", /\b\d*\.?\d+\b/y],
    ["fn", /[a-zA-Z_$][\w$]*(?=\s*\()/y],
    ["punc", /=>|\.\.\.|[{}()[\];,.=]/y],
  ],
};
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function highlight(src, lang) {
  const rules = RULES[lang] || [];
  let out = "", i = 0, plain = "";
  const flush = () => { if (plain) { out += esc(plain); plain = ""; } };
  while (i < src.length) {
    let hit = null;
    for (const [type, re] of rules) {
      re.lastIndex = i;
      const m = re.exec(src);
      if (m && m[0].length) { hit = [type, m[0]]; break; }
    }
    if (hit) {
      flush();
      // keep line breaks outside spans so each line can be wrapped later
      out += hit[1].split("\n").map((part) => (part ? `<span class="t-${hit[0]}">${esc(part)}</span>` : "")).join("\n");
      i += hit[1].length;
    } else {
      // consume a whole word of plain text at once so keywords match on boundaries
      const w = /[\w$-]+|[\s\S]/y; w.lastIndex = i;
      const m = w.exec(src);
      plain += m[0]; i += m[0].length;
    }
  }
  flush();
  return out.split("\n").map((l) => `<span class="cb-ln">${l || " "}</span>`).join("");
}

export default function mount(root) {
  const tabs = [...root.querySelectorAll(".cb-tab")];
  const panels = tabs.map((t) => root.querySelector("#" + t.getAttribute("aria-controls")));
  const ind = root.querySelector(".cb-ind");
  const file = root.querySelector(".cb-file");
  const copy = root.querySelector(".cb-copy");
  const toast = root.querySelector(".cb-toast");
  const toastT = root.querySelector(".cb-toast-t");
  const meta = root.querySelector(".cb-meta");
  const sources = new Map();
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  root.querySelectorAll(".cb-code").forEach((code) => {
    const src = code.textContent;
    sources.set(code, src);
    code.innerHTML = highlight(src, code.dataset.lang);
  });

  let current = Math.max(0, tabs.findIndex((t) => t.getAttribute("aria-selected") === "true"));
  const moveInd = () => {
    const t = tabs[current];
    ind.style.width = t.offsetWidth + "px";
    ind.style.transform = `translateX(${t.offsetLeft}px)`;
  };
  const setMeta = (i) => {
    if (!meta) return;
    const code = panels[i]?.querySelector(".cb-code");
    const n = code ? code.querySelectorAll(".cb-ln").length || code.textContent.split("\n").length : 0;
    meta.textContent = `${tabs[i].textContent.trim()} · ${n} lines`;
  };
  const select = (i, focus = true) => {
    if (i === current) { if (focus) tabs[i].focus(); return; }
    tabs.forEach((t, k) => { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    panels.forEach((p, k) => { p.hidden = k !== i; p.classList.toggle("is-entering", k === i); });
    current = i;
    file.textContent = tabs[i].dataset.file;
    setMeta(i);
    copy.setAttribute("aria-label", `Copy ${tabs[i].textContent.trim()} code`);
    moveInd();
    if (focus) tabs[i].focus();
  };
  const onTabKey = (e) => {
    const m = { ArrowRight: 1, ArrowLeft: -1 };
    let i = null;
    if (e.key in m) i = (current + m[e.key] + tabs.length) % tabs.length;
    else if (e.key === "Home") i = 0;
    else if (e.key === "End") i = tabs.length - 1;
    if (i === null) return;
    e.preventDefault();
    select(i);
  };
  const tabClicks = tabs.map((t, i) => { const f = () => select(i); t.addEventListener("click", f); t.addEventListener("keydown", onTabKey); return f; });

  let toastTimer = 0, copyTimer = 0;
  const showToast = (msg, warn = false) => {
    clearTimeout(toastTimer);
    toast.classList.toggle("is-warn", warn);
    toast.classList.remove("is-on"); void toast.offsetWidth;
    toastT.textContent = msg;
    toast.classList.add("is-on");
    toastTimer = later(() => toast.classList.remove("is-on"), 2000);
  };
  const fallbackCopy = (text) => {
    const ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", "");
    Object.assign(ta.style, { position: "absolute", left: "-9999px", top: "0", opacity: "0" });
    root.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
    return ok;
  };
  const selectCode = (code) => {
    try { const r = document.createRange(); r.selectNodeContents(code); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch {}
  };
  const doCopy = async () => {
    const code = panels[current].querySelector(".cb-code");
    const text = sources.get(code);
    const lang = tabs[current].textContent.trim();
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true; }
    } catch { ok = false; }
    if (!ok) ok = fallbackCopy(text);
    if (ok) {
      copy.classList.add("is-copied");
      copy.setAttribute("aria-label", "Copied");
      clearTimeout(copyTimer);
      copyTimer = later(() => { copy.classList.remove("is-copied"); copy.setAttribute("aria-label", `Copy ${tabs[current].textContent.trim()} code`); }, 1800);
      showToast(`Copied ${lang} to clipboard`);
    } else {
      selectCode(code);
      showToast(/Mac|iPhone|iPad/.test(navigator.platform) ? "Selected — press ⌘C to copy" : "Selected — press Ctrl+C to copy", true);
    }
  };
  copy.addEventListener("click", doCopy);

  const ro = new ResizeObserver(moveInd);
  ro.observe(tabs[0].parentElement);
  setMeta(current);
  ind.style.transition = "none"; moveInd(); void ind.offsetWidth; ind.style.transition = "";

  return () => {
    ro.disconnect();
    timers.forEach(clearTimeout);
    tabs.forEach((t, i) => { t.removeEventListener("click", tabClicks[i]); t.removeEventListener("keydown", onTabKey); });
    copy.removeEventListener("click", doCopy);
  };
}
