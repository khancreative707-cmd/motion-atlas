// <PlayPause playing={playing} onClick={() => setPlaying(p => !p)} />
// Morph any two equal-length point lists with a spring; copy mix/poly from script.js (or import them).
import { useEffect, useRef } from "react";
import { spring } from "./core";

const PLAY = [[[7, 4], [13.5, 8], [13.5, 16], [7, 20]], [[13.5, 8], [20, 12], [20, 12], [13.5, 16]]];
const PAUSE = [[[6, 5], [10, 5], [10, 19], [6, 19]], [[14, 5], [18, 5], [18, 19], [14, 19]]];
const mix = (a, b, t) => a.map((p, i) => [p[0] + (b[i][0] - p[0]) * t, p[1] + (b[i][1] - p[1]) * t]);
const poly = (pts) => "M" + pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join("L") + "Z";

export function useMorph(target, render, opts = { stiffness: 260, damping: 20 }) {
  const s = useRef(null);
  useEffect(() => { s.current = spring(target, { ...opts, onUpdate: render }); s.current.jump(target); return () => s.current.stop(); }, []);
  useEffect(() => { s.current?.set(target); }, [target]);
}

export function PlayPause({ playing, onClick }) {
  const a = useRef(null), b = useRef(null);
  useMorph(playing ? 1 : 0, (t) => {
    a.current?.setAttribute("d", poly(mix(PLAY[0], PAUSE[0], t)));
    b.current?.setAttribute("d", poly(mix(PLAY[1], PAUSE[1], t)));
  });
  return (
    <button type="button" className="pm-btn pm-play" aria-pressed={playing} aria-label={playing ? "Pause" : "Play"} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path ref={a} d={poly(PLAY[0])} /><path ref={b} d={poly(PLAY[1])} /></svg>
    </button>
  );
}
