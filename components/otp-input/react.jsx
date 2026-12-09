// React OTP input — same class names as style.css (wrap in <div className="ma-otp-input">).
import { useRef, useState } from "react";

export function OtpInput({ length = 6, onComplete }) {
  const [digits, setDigits] = useState(Array(length).fill(""));
  const [state, setState] = useState("idle"); // idle | checking | success | error
  const refs = useRef([]);
  const focusAt = (i) => { const b = refs.current[Math.max(0, Math.min(length - 1, i))]; b?.focus(); b?.select(); };

  const commit = async (next) => {
    setDigits(next);
    if (next.every(Boolean)) {
      setState("checking");
      const ok = await onComplete?.(next.join(""));
      setState(ok ? "success" : "error");
      if (!ok) setTimeout(() => { setDigits(Array(length).fill("")); setState("idle"); focusAt(0); }, 900);
    }
  };
  const fill = (start, str) => {
    const next = [...digits]; let i = start;
    for (const d of str.replace(/\D/g, "")) if (i < length) next[i++] = d;
    focusAt(i); commit(next);
  };
  const onKey = (i) => (e) => {
    const next = [...digits];
    if (e.key === "Backspace") { e.preventDefault(); if (next[i]) next[i] = ""; else if (i > 0) { next[i - 1] = ""; focusAt(i - 1); } setDigits(next); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); focusAt(i - 1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); focusAt(i + 1); }
    else if (/^\d$/.test(e.key)) { e.preventDefault(); next[i] = e.key; if (i < length - 1) focusAt(i + 1); commit(next); }
  };

  return (
    <div className="mot-boxes" role="group" aria-label="Verification code" data-state={state} aria-busy={state === "checking"}>
      {digits.map((d, i) => (
        <input key={i} ref={(n) => (refs.current[i] = n)} className={`mot-box${d ? " is-filled" : ""}`} style={{ "--i": i }}
          type="text" inputMode="numeric" maxLength={1} autoComplete={i === 0 ? "one-time-code" : "off"} aria-label={`Digit ${i + 1} of ${length}`}
          value={d} readOnly={state === "success"} aria-invalid={state === "error" || undefined}
          onChange={(e) => e.target.value.length > 1 && fill(i, e.target.value)}
          onKeyDown={onKey(i)} onFocus={(e) => e.target.select()}
          onPaste={(e) => { e.preventDefault(); fill(i, e.clipboardData.getData("text")); }} />
      ))}
    </div>
  );
}
// <OtpInput onComplete={async (code) => (await fetch("/verify", {method:"POST", body: code})).ok} />
