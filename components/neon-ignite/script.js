// Neon Ignite — a gas-discharge model per tube.
// Transformer: V' = (V* − V)/τ (τ 0.22 s up, 0.32 s down), V* = 1 while powered (hover / focus / latched).
// Tube i: striking voltage Vs_i, maintaining voltage VM. Dark tube strikes with hazard 9·(V − Vs_i)/s (so letters
// catch at random moments, not in order). Lit tube: cold gas drops out with hazard 6·(1 − warm)·instability;
// in the sag band VM < V < Vs it stutters (dropout + restrike); below VM it goes out. Brightness follows the arc
// state with a fast rise (τ 25 ms) and a phosphor afterglow (τ 90 ms), scaled 0.55 → 1 as the tube warms (≈2 s).
import { clamp, reduced } from "../../js/core.js";

const VM = 0.5;
const WALL = new URL("../../assets/img/concrete-sm.webp", import.meta.url).href;

export default function mount(root) {
  const host = root.querySelector(".ma-neon-ignite");
  if (!host) return () => {};
  const cta = host.querySelector("[data-ni-cta]"), ctaT = host.querySelector("[data-ni-cta-t]");
  const out = { kv: host.querySelector("[data-ni-kv]"), lit: host.querySelector("[data-ni-lit]"), live: host.querySelector("[data-ni-live]"), hint: host.querySelector("[data-ni-hint]") };
  const calm = reduced(), tired = parseInt(host.dataset.tired ?? "6", 10);
  const listeners = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); listeners.push(() => el.removeEventListener(ev, fn, o)); };
  host.style.setProperty("--ni-wall", `url("${WALL}")`);

  const tubes = [...host.querySelectorAll(".ni-l")].map((el, i) => ({
    c: el.querySelector(".c"), h: el.querySelector(".h"),
    vs: 0.72 + Math.random() * 0.23, arc: false, always: el.classList.contains("warm"), b: 0, warm: 0, shown: -1, tired: i === tired,
  }));
  // two circuits: the warm 'kitchen' line is always powered (it strikes once when the sign first comes into view),
  // the lime 'open late' tubes hang off the button's transformer
  let V2 = 0, V = 0, Vt = 0, hover = false, focus = false, latched = host.dataset.latch === "true", wasOn = false;

  const paint = (t) => {
    const b = Math.round(t.b * 100) / 100;
    if (b === t.shown) return; t.shown = b;
    t.c.style.opacity = b; t.h.style.opacity = (b * b).toFixed(3);
  };
  let liveT = 0;
  const say = (m) => { clearTimeout(liveT); liveT = setTimeout(() => { out.live.textContent = m; }, 300); };
  const power = () => {
    Vt = hover || focus || latched ? 1 : 0;
    const now = Vt > 0;
    if (now !== wasOn) { wasOn = now; say(now ? "Sign on." : "Sign off."); }
    kick();
  };

  let raf = 0, last = 0, visible = false, shownKv = "", shownLit = "";
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.04, (t - (last || t)) / 1000) || 1 / 60; last = t;
    let busy = false, lit = 0, sum = 0;
    if (calm) {
      V = Vt; V2 = 1;
      for (const tb of tubes) { const tgt = tb.always ? 1 : V; tb.b += (tgt - tb.b) * Math.min(1, dt / 0.07); tb.arc = V > 0; if (Math.abs(tb.b - tgt) > 0.004) busy = true; else tb.b = tgt; }
    } else {
      V += (Vt - V) * Math.min(1, dt / (Vt > V ? 0.22 : 0.32));
      if (Math.abs(Vt - V) > 0.002) busy = true; else V = Vt;
      V2 += (1 - V2) * Math.min(1, dt / 0.3); if (V2 < 0.998) busy = true; else V2 = 1;
      const VA = V;
      for (const tb of tubes) {
        const V = tb.always ? V2 : VA;
        if (!tb.arc) {
          if (V > tb.vs && Math.random() < 30 * (V - tb.vs + 0.08) * dt) tb.arc = true;
        } else if (V < VM) tb.arc = false;
        else {
          const sag = V < tb.vs ? (tb.vs - V) / (tb.vs - VM) : 0;
          const unstable = (1 - tb.warm) * (tb.tired ? 2.2 : 1) + sag * 2.5;
          if (Math.random() < 6 * unstable * dt) { tb.arc = false; tb.drop = 0.03 + Math.random() * 0.09; }
        }
        if (!tb.arc && tb.drop > 0) { tb.drop -= dt; if (tb.drop <= 0 && V > VM) tb.arc = true; }
        tb.warm = tb.arc ? Math.min(1, tb.warm + dt / (tb.tired ? 4.2 : 2)) : Math.max(0, tb.warm - dt / 6);
        const target = tb.arc ? 0.55 + 0.45 * tb.warm : 0;
        tb.b += (target - tb.b) * Math.min(1, dt / (target > tb.b ? 0.025 : 0.09));
        if (Math.abs(target - tb.b) > 0.004 || (tb.arc && tb.warm < 1) || tb.drop > 0 || (!tb.arc && V > tb.vs) || (tb.arc && V < tb.vs && V > VM)) busy = true;
        if (!busy && Math.abs(target - tb.b) <= 0.004) tb.b = target;
      }
    }
    for (const tb of tubes) { paint(tb); if (tb.arc && tb.b > 0.3) lit++; sum += tb.always ? tb.b * 0.25 : tb.b; }
    host.style.setProperty("--ni-b", (sum / tubes.filter((x) => !x.always).length).toFixed(3));
    const kv = `${(V * 9).toFixed(1)} kV`; if (kv !== shownKv) { shownKv = kv; out.kv.textContent = kv; }
    const ls = `${lit} / ${tubes.length}`; if (ls !== shownLit) { shownLit = ls; out.lit.textContent = ls; }
    if (busy) kick();
  };
  const kick = () => { if (!raf && visible && !document.hidden) { if (performance.now() - last > 100) last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // hover powers the transformer (with a short hold so a quick pass still gives a stutter, not a cut)
  let offT = 0;
  on(cta, "pointerenter", (e) => { if (e.pointerType !== "mouse") return; clearTimeout(offT); hover = true; power(); });
  on(cta, "pointerleave", (e) => { if (e.pointerType !== "mouse") return; clearTimeout(offT); offT = setTimeout(() => { hover = false; power(); }, 380); });
  on(cta, "focus", () => { if (cta.matches(":focus-visible")) { focus = true; power(); } });
  on(cta, "blur", () => { focus = false; power(); });
  on(cta, "click", () => {
    latched = !latched; cta.setAttribute("aria-pressed", String(latched));
    ctaT.textContent = latched ? "Table held · 20:00" : "Reserve a table";
    host.dispatchEvent(new CustomEvent("ni:latch", { detail: { on: latched } }));
    power();
  });
  if (!matchMedia("(pointer: fine)").matches) out.hint.textContent = "Tap the button";
  out.lit.textContent = `0 / ${tubes.length}`;
  if (latched) { cta.setAttribute("aria-pressed", "true"); ctaT.textContent = "Table held · 20:00"; Vt = 1; }

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? kick() : stop(); });
  io.observe(host);
  const onVis = () => (document.hidden ? stop() : kick());
  document.addEventListener("visibilitychange", onVis);

  return () => {
    stop(); clearTimeout(offT); clearTimeout(liveT); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    listeners.forEach((u) => u());
  };
}
