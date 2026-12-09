// const { toasts, toast, dismiss } = useToasts();
// toast.success("Saved"); toast.promise(fetchSomething(), { loading: "Deploying…", success: "Deployed" });
// <Toaster toasts={toasts} dismiss={dismiss} />  — render inside a positioned .ma-toasts container.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

let uid = 0;
export function useToasts(duration = 4500) {
  const [toasts, set] = useState([]);
  const dismiss = useCallback((id) => set((ts) => ts.filter((t) => t.id !== id)), []);
  const push = useCallback((type, title, desc) => { const id = ++uid; set((ts) => [{ id, type, title, desc, duration: type === "loading" ? Infinity : duration }, ...ts].slice(0, 5)); return id; }, [duration]);
  const update = useCallback((id, patch) => set((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch, duration } : t))), [duration]);
  const toast = {
    success: (t, d) => push("success", t, d), error: (t, d) => push("error", t, d), info: (t, d) => push("info", t, d),
    promise: (p, m) => { const id = push("loading", m.loading); p.then(() => update(id, { type: "success", title: m.success }), () => update(id, { type: "error", title: m.error || "Failed" })); return p; },
  };
  return { toasts, toast, dismiss };
}

export function Toaster({ toasts, dismiss }) {
  const [expanded, setExpanded] = useState(false);
  const refs = useRef(new Map());
  const [heights, setHeights] = useState({});

  useLayoutEffect(() => {
    const h = {};
    refs.current.forEach((el, id) => { if (el) { const p = el.style.height; el.style.height = "auto"; h[id] = el.offsetHeight; el.style.height = p; } });
    setHeights(h);
  }, [toasts]);

  useEffect(() => {
    if (expanded) return;
    const timers = toasts.filter((t) => Number.isFinite(t.duration)).map((t) => setTimeout(() => dismiss(t.id), t.duration));
    return () => timers.forEach(clearTimeout); // pausing restarts the timer: simple and good enough
  }, [toasts, expanded]);

  const front = heights[toasts[0]?.id] || 0;
  let acc = 0;
  return (
    <section className="ts-region" aria-label="Notifications">
      <ol className="ts-list" style={{ height: front }} onPointerEnter={() => setExpanded(true)} onPointerLeave={() => setExpanded(false)}
        onFocus={() => setExpanded(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setExpanded(false)}>
        {toasts.map((t, i) => {
          const h = heights[t.id] || 0;
          const y = expanded ? -acc : -i * 14;
          if (expanded) acc += h + 10;
          return (
            <li key={t.id} ref={(el) => refs.current.set(t.id, el)} className={`ts-toast${!expanded && i > 0 ? " is-behind" : ""}`} data-type={t.type}
              style={{ transform: `translateY(${y}px) scale(${expanded ? 1 : 1 - i * 0.055})`, height: expanded || i === 0 ? h || "auto" : front, zIndex: 100 - i, opacity: !expanded && i >= 3 ? 0 : 1 }}
              onKeyDown={(e) => e.key === "Escape" && dismiss(t.id)}>
              <span className="ts-ic" aria-hidden="true" />
              <div className="ts-text"><p className="ts-t">{t.title}</p>{t.desc && <p className="ts-d">{t.desc}</p>}</div>
              <button className="ts-x" aria-label="Dismiss notification" onClick={() => dismiss(t.id)}>×</button>
            </li>
          );
        })}
      </ol>
      <div className="ts-sr" aria-live="polite">{toasts[0]?.type !== "error" ? toasts[0]?.title : ""}</div>
      <div className="ts-sr" aria-live="assertive">{toasts[0]?.type === "error" ? toasts[0]?.title : ""}</div>
    </section>
  );
}
