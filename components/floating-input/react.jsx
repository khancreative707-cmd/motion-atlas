// React floating-label fields. Same class names as style.css (wrap in <div className="ma-floating-input">).
import { useId, useLayoutEffect, useRef, useState } from "react";

export function FloatingField({ label, type = "text", error, valid, ...props }) {
  const id = useId();
  const [shake, setShake] = useState(false);
  const prevErr = useRef(error);
  useLayoutEffect(() => {
    if (error && !prevErr.current && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShake(true); const t = setTimeout(() => setShake(false), 460); return () => clearTimeout(t);
    }
    prevErr.current = error;
  }, [error]);
  return (
    <div className={`mfi-field${error ? " is-invalid" : ""}${valid ? " is-valid" : ""}${shake ? " is-shake" : ""}`}>
      <input id={id} className="mfi-input" type={type} placeholder=" " aria-invalid={!!error} aria-describedby={`${id}-msg`} {...props} />
      <label className="mfi-label" htmlFor={id}>{label}</label>
      <span className="mfi-ring" aria-hidden="true" />
      <p className="mfi-msg" id={`${id}-msg`} aria-live="polite"><span>{error}</span></p>
    </div>
  );
}

export function PasswordField({ label = "Password", ...props }) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div className="mfi-field mfi-has-btn">
      <input id={id} className="mfi-input" type={show ? "text" : "password"} placeholder=" " {...props} />
      <label className="mfi-label" htmlFor={id}>{label}</label>
      <span className="mfi-ring" aria-hidden="true" />
      <button type="button" className="mfi-eye" aria-controls={id} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow((s) => !s)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path className="mfi-slash" d="M4 4l16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" pathLength="1" />
        </svg>
      </button>
    </div>
  );
}

export function AutoTextarea({ label, max = 180, ...props }) {
  const id = useId();
  const ref = useRef(null);
  const fit = () => {
    const a = ref.current; a.style.height = "auto";
    const h = Math.max(54, a.scrollHeight + 2);
    a.style.height = `${Math.min(h, max)}px`; a.style.overflowY = h > max ? "auto" : "hidden";
  };
  return (
    <div className="mfi-field mfi-area">
      <textarea ref={ref} id={id} className="mfi-input" rows={1} placeholder=" " onInput={fit} {...props} />
      <label className="mfi-label" htmlFor={id}>{label}</label>
      <span className="mfi-ring" aria-hidden="true" />
    </div>
  );
}

// Example:
// const [email, setEmail] = useState(""); const [blurred, setBlurred] = useState(false);
// const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
// <FloatingField label="Work email" type="email" value={email} onChange={e=>setEmail(e.target.value)}
//   onBlur={()=>setBlurred(true)} valid={ok} error={blurred && !ok ? "Enter an email like name@company.com" : ""} />
