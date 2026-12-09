// React: <AlbumMorph albums={[{id, title, artist, src}]} /> — shared-element morph with the View Transitions API.
// flushSync makes React commit inside the transition callback. Uses style.css class names.
import { useId, useState } from "react";
import { flushSync } from "react-dom";

export function AlbumMorph({ albums }) {
  const uid = useId().replace(/:/g, "");
  const [open, setOpen] = useState(null);
  const vt = (fn) => (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches)
    ? document.startViewTransition(() => flushSync(fn)).finished.catch(() => {})
    : fn();
  const names = (id) => ({ cover: { viewTransitionName: `mvt-cover-${uid}-${id}` }, title: { viewTransitionName: `mvt-title-${uid}-${id}` } });
  const a = albums.find((x) => x.id === open);
  return (
    <div className="ma-view-transitions ma-scene">
      {!a ? (
        <div className="mvt-shelf"><div className="mvt-list">
          {albums.map((al) => (
            <button key={al.id} className="mvt-tile" onClick={() => vt(() => setOpen(al.id))}>
              <span className="mvt-cover" style={names(al.id).cover}><img src={al.src} alt="" loading="lazy" decoding="async" /></span>
              <span className="mvt-title" style={names(al.id).title}>{al.title}</span>
              <span className="mvt-artist">{al.artist}</span>
            </button>
          ))}
        </div></div>
      ) : (
        <section className="mvt-detail">
          <button className="mvt-back" onClick={() => vt(() => setOpen(null))}>library</button>
          <div className="mvt-d-grid">
            <span className="mvt-cover mvt-d-cover" style={names(a.id).cover}><img src={a.src} alt="" decoding="async" /></span>
            <div className="mvt-d-info"><h3 className="mvt-title mvt-d-title" style={names(a.id).title}>{a.title}</h3><span className="mvt-d-artist">{a.artist}</span></div>
          </div>
        </section>
      )}
    </div>
  );
}
