// <YoYoRefresh latency={1600} onRefresh={() => refetch()} ref={api} />   then  api.current.refresh()
// Same markup + class names as demo.html so style.css works unchanged. Yo-yo physics, pull handling and the feed live in the
// vanilla mount() from script.js (copy it next to this file as ./yo-yo-refresh.js and swap its load() for your fetch).
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import mountYoYo from "./yo-yo-refresh.js";

export const YoYoRefresh = forwardRef(function YoYoRefresh({ latency = 1600, onRefresh }, apiRef) {
  const ref = useRef(null);
  const cb = useRef(onRefresh);
  cb.current = onRefresh;
  useImperativeHandle(apiRef, () => ({ refresh: () => ref.current?.querySelector(".ma-yo-yo-refresh")?.__yy?.refresh() }), []);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountYoYo(el);
    const host = el.querySelector(".ma-yo-yo-refresh");
    const h = () => cb.current?.();
    host.addEventListener("yy:refresh", h);
    return () => { host.removeEventListener("yy:refresh", h); cleanup(); };
  }, [latency]);
  return (
    <div ref={ref}>
      <div className="ma-yo-yo-refresh ma-scene" data-yy data-latency={latency}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 641<span className="yy-long"> — Yo-yo refresh</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-yy-meta>on the finger</span></div>
        <div className="yy-card">
          <div className="yy-side">
            <p className="yy-eyebrow">Feed · studio journal</p>
            <h3 className="yy-title">Pull for news. <em>It always comes back.</em></h3>
            <dl className="yy-stats">
              <div><dt>spin</dt><dd data-yy-rpm>0 rpm</dd></div>
              <div><dt>string</dt><dd data-yy-str>0 cm</dd></div>
              <div><dt>last pull</dt><dd data-yy-last>never</dd></div>
            </dl>
            <div className="yy-actions">
              <button type="button" className="yy-btn yy-btn-main" data-yy-refresh>Refresh</button>
              <label className="yy-slow"><input type="checkbox" data-yy-slow /> <span>slow network</span></label>
            </div>
            <div className="yy-caption">
              <span className="yy-cap"><b>Yo-yo refresh</b> · <i>sleeps on the job, on purpose</i></span>
              <span className="ma-label">pull · or press R</span>
            </div>
          </div>
          <div className="yy-phone">
            <div className="yy-bar"><span className="yy-ring" aria-hidden="true" /><span className="ma-label">journal</span><span className="ma-label yy-count" data-yy-count>4 posts</span></div>
            <div className="yy-scroll" data-yy-scroll tabIndex={0} aria-label="Journal feed. Pull down from the top or press R to refresh">
              <ol className="yy-list" data-yy-list aria-busy="false" />
            </div>
            <canvas className="yy-canvas" data-yy-canvas aria-hidden="true" />
          </div>
          <p className="yy-sr" aria-live="polite" data-yy-live />
        </div>
      </div>
    </div>
  );
});
