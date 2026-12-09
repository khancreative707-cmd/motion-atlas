// <CodeBlock files={[{ label: "HTML", file: "x.html", lang: "html", code: "<div>…</div>" }]} />
// Render inside <div className="ma-code-block"> so style.css applies.
// highlight() is the same tokenizer as script.js — copy it from there.
import { useId, useLayoutEffect, useRef, useState } from "react";
import { highlight } from "./highlight";

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const ta = Object.assign(document.createElement("textarea"), { value: text });
  ta.style.cssText = "position:fixed;opacity:0"; document.body.append(ta); ta.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch {}
  ta.remove(); return ok;
}

export function CodeBlock({ files }) {
  const id = useId();
  const [cur, setCur] = useState(0);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState("");
  const tabRefs = useRef([]), ind = useRef(null);

  useLayoutEffect(() => {
    const t = tabRefs.current[cur];
    if (t && ind.current) { ind.current.style.width = t.offsetWidth + "px"; ind.current.style.transform = `translateX(${t.offsetLeft}px)`; }
  }, [cur]);

  const onKeyDown = (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const n = (cur + d + files.length) % files.length;
    setCur(n); tabRefs.current[n].focus();
  };
  const onCopy = async () => {
    const ok = await copyText(files[cur].code);
    setToast(ok ? `Copied ${files[cur].label} to clipboard` : "Select the code and press ⌘C / Ctrl+C");
    if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1800); }
    setTimeout(() => setToast(""), 2000);
  };

  return (
    <>
      <div className="cb-window">
        <div className="cb-bar">
          <div className="cb-tabs" role="tablist" aria-label="Source files">
            {files.map((f, i) => (
              <button key={f.label} ref={(el) => (tabRefs.current[i] = el)} role="tab" className="cb-tab" id={`${id}-t${i}`} aria-controls={`${id}-p${i}`}
                aria-selected={i === cur} tabIndex={i === cur ? 0 : -1} onClick={() => setCur(i)} onKeyDown={onKeyDown}>{f.label}</button>
            ))}
            <span className="cb-ind" ref={ind} aria-hidden="true" />
          </div>
          <span className="cb-file" aria-hidden="true">{files[cur].file}</span>
          <button className={`cb-copy${copied ? " is-copied" : ""}`} aria-label={copied ? "Copied" : `Copy ${files[cur].label} code`} onClick={onCopy}>
            <svg className="cb-ic" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
              <g className="cb-ic-copy" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="7" y="7" width="9.5" height="9.5" rx="2.2" /><path d="M13 7V5.2A2.2 2.2 0 0 0 10.8 3H5.2A2.2 2.2 0 0 0 3 5.2v5.6A2.2 2.2 0 0 0 5.2 13H7" /></g>
              <path className="cb-ic-check" d="M4.5 10.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" pathLength="1" />
            </svg>
          </button>
        </div>
        {files.map((f, i) => (
          <div key={f.label} className={`cb-panel${i === cur ? " is-entering" : ""}`} role="tabpanel" id={`${id}-p${i}`} aria-labelledby={`${id}-t${i}`} tabIndex={0} hidden={i !== cur}>
            <pre className="cb-pre"><code className="cb-code" dangerouslySetInnerHTML={{ __html: highlight(f.code, f.lang) }} /></pre>
          </div>
        ))}
        <div className="cb-foot" aria-hidden="true"><span className="cb-meta">{files[cur].label} · {files[cur].code.split("\n").length} lines</span><span>UTF-8 · LF · Spaces 2</span><span className="cb-ready"><i />Ready</span></div>
      </div>
      <div className={`cb-toast${toast ? " is-on" : ""}`} role="status" aria-live="polite"><span className="cb-toast-t">{toast}</span></div>
    </>
  );
}
