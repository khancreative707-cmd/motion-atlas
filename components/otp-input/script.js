import { reduced } from "../../js/core.js";

export default function mount(root) {
  const el = root.querySelector(".ma-otp-input");
  if (!el) return () => {};
  const CODE = el.dataset.code || "246810";
  const group = el.querySelector(".mot-boxes");
  const boxes = [...el.querySelectorAll(".mot-box")];
  const status = el.querySelector("[data-mot-status]");
  const offs = [];
  const timers = new Set();
  const on = (t, ev, fn) => { t.addEventListener(ev, fn); offs.push(() => t.removeEventListener(ev, fn)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const clearTimers = () => { timers.forEach(clearTimeout); timers.clear(); };
  boxes.forEach((b, i) => b.style.setProperty("--i", i));

  const setStatus = (msg, kind = "") => { status.textContent = msg || "\u00a0"; status.className = `mot-status${kind ? " is-" + kind : ""}`; };
  const value = () => boxes.map((b) => b.value).join("");
  const busy = () => group.dataset.state === "checking" || group.dataset.state === "success";
  const focusAt = (i) => { const b = boxes[Math.max(0, Math.min(boxes.length - 1, i))]; b.focus(); b.select(); };

  const pop = (b) => { b.classList.remove("is-filled"); void b.offsetWidth; b.classList.add("is-filled"); };
  const setBox = (i, d) => { const b = boxes[i]; if (!b) return; b.value = d; if (d) pop(b); };

  const reset = (focus = true) => {
    clearTimers();
    boxes.forEach((b) => { b.value = ""; b.classList.remove("is-filled"); b.removeAttribute("aria-invalid"); b.readOnly = false; });
    group.dataset.state = "idle"; group.removeAttribute("aria-busy");
    setStatus("");
    if (focus) focusAt(0);
  };

  const check = () => {
    if (value().length < boxes.length || busy()) return;
    group.dataset.state = "checking"; group.setAttribute("aria-busy", "true");
    setStatus("Verifying…");
    later(() => {
      group.removeAttribute("aria-busy");
      if (value() === CODE) {
        group.dataset.state = "success";
        boxes.forEach((b) => (b.readOnly = true));
        const last = boxes[boxes.length - 1]; try { last.setSelectionRange(1, 1); } catch (_) {}
        setStatus("Verified — welcome back.", "success");
      } else {
        group.dataset.state = "error";
        boxes.forEach((b) => b.setAttribute("aria-invalid", "true"));
        setStatus("That code didn’t match. Try again.", "error");
        later(() => {
          boxes.forEach((b) => { b.value = ""; b.removeAttribute("aria-invalid"); });
          group.dataset.state = "idle";
          focusAt(0);
        }, 900);
      }
    }, reduced() ? 250 : 650);
  };

  const fill = (start, digits) => {
    let i = start;
    for (const d of digits) { if (i >= boxes.length) break; setBox(i++, d); }
    focusAt(Math.min(i, boxes.length - 1));
    check();
  };

  boxes.forEach((b, i) => {
    on(b, "focus", () => { if (!b.readOnly) b.select(); });
    on(b, "input", () => {
      if (group.dataset.state === "error") group.dataset.state = "idle";
      const digits = b.value.replace(/\D/g, "");
      if (!digits) { b.value = ""; return; }
      if (digits.length > 1) { b.value = ""; fill(i, digits); return; } // autofill / IME
      setBox(i, digits);
      if (i < boxes.length - 1) focusAt(i + 1);
      check();
    });
    on(b, "keydown", (e) => {
      if (b.readOnly) { if (e.key === "ArrowLeft") focusAt(i - 1); if (e.key === "ArrowRight") focusAt(i + 1); return; }
      if (e.key === "Backspace") {
        if (b.value) { b.value = ""; e.preventDefault(); }
        else if (i > 0) { e.preventDefault(); boxes[i - 1].value = ""; focusAt(i - 1); }
      } else if (e.key === "Delete") { e.preventDefault(); b.value = ""; }
      else if (e.key === "ArrowLeft") { e.preventDefault(); focusAt(i - 1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); focusAt(i + 1); }
      else if (e.key === "Home") { e.preventDefault(); focusAt(0); }
      else if (e.key === "End") { e.preventDefault(); focusAt(boxes.length - 1); }
      else if (e.key.length === 1 && /\d/.test(e.key) && b.value) { b.value = ""; } // overwrite
      else if (e.key.length === 1 && !/\d/.test(e.key) && !e.metaKey && !e.ctrlKey) e.preventDefault();
    });
    on(b, "paste", (e) => {
      if (b.readOnly) return;
      const text = (e.clipboardData || window.clipboardData)?.getData("text") || "";
      const digits = text.replace(/\D/g, "");
      if (!digits) return;
      e.preventDefault();
      fill(i, digits);
    });
  });

  // demo helpers
  const pasteBtn = el.querySelector("[data-mot-paste]");
  on(pasteBtn, "click", () => {
    reset(false);
    const step = reduced() ? 0 : 70;
    [...CODE].forEach((d, i) => later(() => { setBox(i, d); boxes[i].focus(); if (i === CODE.length - 1) check(); }, i * step));
  });
  on(el.querySelector("[data-mot-reset]"), "click", () => reset(true));

  return () => { offs.forEach((f) => f()); clearTimers(); };
}
