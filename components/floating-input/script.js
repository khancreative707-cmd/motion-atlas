import { reduced } from "../../js/core.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function mount(root) {
  const el = root.querySelector(".ma-floating-input");
  if (!el) return () => {};
  const offs = [];
  const timers = new Set();
  const on = (t, ev, fn) => { t.addEventListener(ev, fn); offs.push(() => t.removeEventListener(ev, fn)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const live = el.querySelector("[data-mfi-live]");
  const say = (m) => { live.textContent = ""; later(() => (live.textContent = m), 30); };

  const shake = (field) => {
    if (reduced()) return;
    field.classList.remove("is-shake"); void field.offsetWidth; field.classList.add("is-shake");
    later(() => field.classList.remove("is-shake"), 460);
  };

  // email validation
  const emailField = el.querySelector('[data-validate="email"]');
  const email = emailField?.querySelector("input");
  let touched = false;
  const validateEmail = (loud) => {
    const v = email.value.trim();
    const ok = EMAIL.test(v);
    const invalid = !ok && (v.length > 0 || loud);
    emailField.classList.toggle("is-invalid", invalid);
    emailField.classList.toggle("is-valid", ok);
    email.setAttribute("aria-invalid", String(invalid));
    if (invalid && loud) shake(emailField);
    return ok;
  };
  if (email) {
    on(email, "blur", () => { if (email.value.trim()) { touched = true; validateEmail(true); } });
    on(email, "input", () => { if (touched) validateEmail(false); else emailField.classList.toggle("is-valid", EMAIL.test(email.value.trim())); });
  }

  // password visibility + strength
  const pass = el.querySelector("#mfi-pass");
  const eye = el.querySelector(".mfi-eye");
  const bars = [...el.querySelectorAll(".mfi-meter i")];
  const strengthOut = el.querySelector("[data-mfi-strength]");
  const names = ["—", "Weak", "Fair", "Good", "Strong"];
  const colors = ["var(--ma-danger)", "var(--ma-danger)", "var(--ma-warning)", "var(--ma-info)", "var(--ma-success)"];
  if (eye && pass) {
    on(eye, "click", () => {
      const show = pass.type === "password";
      // keep caret position when swapping the type
      const s = pass.selectionStart, e = pass.selectionEnd;
      pass.type = show ? "text" : "password";
      eye.setAttribute("aria-pressed", String(show));
      eye.setAttribute("aria-label", show ? "Hide password" : "Show password");
      if (document.activeElement === pass) try { pass.setSelectionRange(s, e); } catch (_) {}
    });
    on(pass, "input", () => {
      const v = pass.value;
      let score = 0;
      if (v.length >= 6) score++;
      if (v.length >= 10) score++;
      if (/[A-Z]/.test(v) && /[a-z]/.test(v)) score++;
      if (/\d/.test(v) && /[^\w]/.test(v)) score++;
      if (!v) score = 0; else score = Math.max(1, score);
      bars.forEach((b, i) => { b.classList.toggle("on", i < score); b.style.setProperty("--mfi-c", colors[score]); });
      strengthOut.textContent = names[score];
    });
  }

  // textarea autosize
  const area = el.querySelector("textarea");
  const count = el.querySelector("[data-mfi-count]");
  const fit = () => {
    const prev = area.style.height;
    area.style.transition = "none";
    area.style.height = "auto";
    const h = Math.max(54, area.scrollHeight + 2);
    area.style.height = prev || "54px";
    void area.offsetHeight;
    area.style.transition = "";
    area.style.height = `${Math.min(h, 180)}px`;
    area.style.overflowY = h > 180 ? "auto" : "hidden";
    if (count) count.textContent = area.value.length;
  };
  if (area) on(area, "input", fit);

  // submit
  const form = el.querySelector("form");
  const submit = el.querySelector(".mfi-submit");
  on(form, "submit", (e) => {
    e.preventDefault();
    touched = true;
    if (!validateEmail(true)) { email.focus(); say("Please enter a valid email address"); return; }
    submit.textContent = "You're on the list ✓";
    say("Thanks — you're on the list");
    later(() => (submit.textContent = "Join the waitlist"), 2400);
  });

  return () => {
    offs.forEach((f) => f());
    timers.forEach(clearTimeout);
  };
}
