// React morphing navbar + mega menu. Same class names as style.css (wrap in <div className="ma-morphing-navbar">).
// Pass a scroll container ref to morph against it, or omit to use the window.
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export function useMorphProgress(scrollRef, range = 140) {
  useEffect(() => {
    const target = scrollRef?.current || window;
    const host = scrollRef?.current || document.documentElement;
    let raf = 0;
    const read = () => {
      raf = 0;
      const y = scrollRef?.current ? scrollRef.current.scrollTop : window.scrollY;
      const p = Math.min(1, Math.max(0, y / range));
      host.style.setProperty("--p", (1 - Math.pow(1 - p, 3)).toFixed(4));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(read); };
    target.addEventListener("scroll", on, { passive: true }); read();
    return () => { target.removeEventListener("scroll", on); cancelAnimationFrame(raf); };
  }, [scrollRef, range]);
}

export function MorphingNav({ menus /* { products: <ul/>, resources: <ul/> } */, links = [], scrollRef }) {
  useMorphProgress(scrollRef);
  const [open, setOpen] = useState(null);
  const megaRef = useRef(null), headerRef = useRef(null), panelRefs = useRef({});
  useLayoutEffect(() => {
    const mega = megaRef.current;
    if (!open) { mega.style.height = "0px"; return; }
    const p = panelRefs.current[open];
    const ro = new ResizeObserver(() => (mega.style.height = `${p.offsetHeight}px`));
    ro.observe(p);
    return () => ro.disconnect();
  }, [open]);
  useEffect(() => {
    const out = (e) => open && !headerRef.current.contains(e.target) && setOpen(null);
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, [open]);
  return (
    <header className="mmn-header" ref={headerRef} onKeyDown={(e) => e.key === "Escape" && setOpen(null)}
      onBlur={(e) => !headerRef.current.contains(e.relatedTarget) && setOpen(null)}>
      <nav className="mmn-nav" aria-label="Main">
        <a className="mmn-logo" href="/"><span className="mmn-mark" aria-hidden="true" /><span className="mmn-word">Lumen</span></a>
        <ul className="mmn-links">
          {Object.keys(menus).map((k) => (
            <li key={k}><button type="button" className="mmn-trigger" aria-expanded={open === k} aria-controls="mmn-mega" onClick={() => setOpen(open === k ? null : k)}>{k[0].toUpperCase() + k.slice(1)}</button></li>
          ))}
          {links.map((l) => <li key={l.href}><a className="mmn-link" href={l.href}>{l.label}</a></li>)}
        </ul>
        <a className="mmn-cta" href="/start">Get started</a>
      </nav>
      <div id="mmn-mega" ref={megaRef} className={`mmn-mega${open ? " is-open" : ""}`}>
        <div className="mmn-mega-in">
          {Object.entries(menus).map(([k, content]) => (
            <div key={k} ref={(n) => (panelRefs.current[k] = n)} className={`mmn-panel${open === k ? " is-active" : ""}`} inert={open !== k ? "" : undefined}>{content}</div>
          ))}
        </div>
      </div>
    </header>
  );
}
