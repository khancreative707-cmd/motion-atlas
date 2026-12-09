// const [open, setOpen] = useState(false);
// <button onClick={() => setOpen(true)}>Edit profile</button>
// <Modal open={open} onClose={() => setOpen(false)} title="Edit profile">…</Modal>
// Render inside a positioned .ma-modal container so style.css applies.
import { useEffect, useId, useRef, useState } from "react";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';

export function Modal({ open, onClose, title, description, role = "dialog", dismissOnBackdrop = true, children, footer }) {
  const [state, setState] = useState(open ? "open" : "closed");
  const dlg = useRef(null), returnTo = useRef(null);
  const titleId = useId(), descId = useId();

  useEffect(() => {
    if (open) { returnTo.current = document.activeElement; setState("open"); }
    else if (state === "open") setState("closing");
  }, [open]);

  useEffect(() => {
    if (state !== "open") return;
    const el = dlg.current;
    (el.querySelector("[data-autofocus]") || el.querySelector(FOCUSABLE) || el).focus();
  }, [state]);

  if (state === "closed") return null;
  const finish = () => { if (state === "closing") { setState("closed"); returnTo.current?.focus(); } };
  const nudge = () => { const d = dlg.current; d.classList.remove("is-nudge"); void d.offsetWidth; d.classList.add("is-nudge"); };

  return (
    <div className="md-layer" data-state={state}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
        if (e.key === "Tab") {
          const f = [...dlg.current.querySelectorAll(FOCUSABLE)];
          if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
          else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
        }
      }}>
      <div className="md-backdrop" onClick={dismissOnBackdrop ? onClose : nudge} />
      <div ref={dlg} className={`md-dialog${role === "alertdialog" ? " md-confirm" : ""}`} role={role} aria-modal="true"
        aria-labelledby={titleId} aria-describedby={description ? descId : undefined} onAnimationEnd={finish}>
        <h2 className="md-title" id={titleId}>{title}</h2>
        {description && <p className="md-desc" id={descId}>{description}</p>}
        {children}
        {footer && <footer className="md-foot">{footer}</footer>}
      </div>
    </div>
  );
}

// Confirm variant: Cancel gets data-autofocus, backdrop nudges instead of closing.
export function ConfirmDialog({ open, onCancel, onConfirm, title, description, confirmLabel = "Delete" }) {
  return (
    <Modal open={open} onClose={onCancel} title={title} description={description} role="alertdialog" dismissOnBackdrop={false}
      footer={<>
        <button className="md-btn md-ghost" data-autofocus onClick={onCancel}>Cancel</button>
        <button className="md-btn md-danger" onClick={onConfirm}>{confirmLabel}</button>
      </>} />
  );
}
