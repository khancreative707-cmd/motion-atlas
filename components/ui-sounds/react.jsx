// React: const sfx = useUISounds(); <button onClick={() => sfx.play("click")}>…</button>  — opt-in; call sfx.enable() from a click.
import { useCallback, useEffect, useRef, useState } from "react";

export function useUISounds() {
  const ref = useRef(null);
  const [enabled, setEnabled] = useState(false);
  const tone = (ctx, out, type, f0, f1, t, peak, a, d) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d * 0.7);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + a + d + 0.02);
  };
  const enable = useCallback(async () => {
    if (!ref.current) {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const out = ctx.createGain(); out.gain.value = 0.55; out.connect(ctx.destination);
      ref.current = { ctx, out };
    }
    await ref.current.ctx.resume(); setEnabled(true);
  }, []);
  const disable = useCallback(() => { ref.current?.ctx.suspend(); setEnabled(false); }, []);
  const play = useCallback((name) => {
    const s = ref.current; if (!s || s.ctx.state !== "running") return;
    const t = s.ctx.currentTime + 0.005, T = (...a) => tone(s.ctx, s.out, ...a);
    if (name === "click") T("triangle", 1900, 700, t, 0.32, 0.002, 0.04);
    if (name === "tick") T("sine", 2600, 2600, t, 0.07, 0.001, 0.018);
    if (name === "pop") T("sine", 380, 920, t, 0.32, 0.004, 0.09);
    if (name === "success") [1046.5, 1318.5, 1568].forEach((f, i) => T("sine", f, f, t + i * 0.075, 0.2, 0.005, 0.32));
    if (name === "error") [0, 0.12].forEach((d) => T("sawtooth", 150, 132, t + d, 0.15, 0.005, 0.09));
  }, []);
  useEffect(() => () => { ref.current?.ctx.close(); ref.current = null; }, []);
  return { enabled, enable, disable, play };
}
