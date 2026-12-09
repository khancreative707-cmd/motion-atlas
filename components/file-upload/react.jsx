// React drag-and-drop uploader. Same class names as style.css (wrap in <div className="ma-file-upload">).
// `upload(file, onProgress)` should return a promise; onProgress(0..1). Defaults to a fake upload.
import { useEffect, useRef, useState } from "react";

const fakeUpload = (file, onProgress) => new Promise((resolve) => {
  let p = 0;
  const id = setInterval(() => { p = Math.min(1, p + 0.03 + Math.random() * 0.06); onProgress(p); if (p >= 1) { clearInterval(id); resolve(); } }, 60);
});

export function Uploader({ upload = fakeUpload, accept = "image/*,application/pdf" }) {
  const [items, setItems] = useState([]); // { id, file, url, p, done }
  const [over, setOver] = useState(false);
  const input = useRef(null);
  const depth = useRef(0);
  const urls = useRef(new Set());

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const add = (files) => [...files].forEach((file) => {
    const id = crypto.randomUUID();
    const url = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
    if (url) urls.current.add(url);
    setItems((xs) => [...xs, { id, file, url, p: 0, done: false }]);
    upload(file, (p) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, p } : x))))
      .then(() => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, p: 1, done: true } : x))));
  });
  const remove = (it) => {
    setItems((xs) => xs.filter((x) => x.id !== it.id));
    if (it.url) { URL.revokeObjectURL(it.url); urls.current.delete(it.url); }
  };

  return (
    <div className="mfu-card">
      <div className={`mfu-drop${over ? " is-over" : ""}`}
        onClick={(e) => !e.target.closest("button") && input.current.click()}
        onDragEnter={(e) => { e.preventDefault(); depth.current++; setOver(true); }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => { depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); }}
        onDrop={(e) => { e.preventDefault(); depth.current = 0; setOver(false); add(e.dataTransfer.files); }}>
        <span className="mfu-glow" aria-hidden="true" />
        <input ref={input} className="mfu-input" type="file" multiple accept={accept} tabIndex={-1} aria-hidden="true" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        <p className="mfu-title">{over ? "Release to upload" : "Drop files to upload, or"} {!over && <button type="button" className="mfu-browse" onClick={() => input.current.click()}>browse</button>}</p>
        <p className="mfu-sub">PNG, JPG, PDF · up to 10 MB each</p>
      </div>
      <ul className="mfu-list" aria-label="Uploads">
        {items.map((it) => (
          <li key={it.id} className="mfu-row is-new">
            <div className={`mfu-item${it.done ? " is-done" : ""}`}>
              <div className="mfu-thumb">{it.url ? <img alt="" src={it.url} /> : it.file.name.split(".").pop().toUpperCase()}</div>
              <div className="mfu-meta">
                <div className="mfu-name">{it.file.name}</div>
                <div className="mfu-info"><span className="mfu-status">{it.done ? "Uploaded" : `${Math.round(it.p * 100)}%`}</span></div>
                <div className="mfu-bar" role="progressbar" aria-label={`Uploading ${it.file.name}`} aria-valuenow={Math.round(it.p * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ "--p": it.p }} /></div>
              </div>
              <button className="mfu-x" type="button" aria-label={`${it.done ? "Remove" : "Cancel upload of"} ${it.file.name}`} onClick={() => remove(it)}>×</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
