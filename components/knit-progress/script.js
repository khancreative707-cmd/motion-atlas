import { clamp, reduced } from "../../js/core.js";

// Knit Progress — progress knitted onto a swatch, stitch by stitch, knitted flat (rows go back and forth).
// The fabric is a verlet net of loop nodes. The newest row of loops lives on the left needle (pinned); knitting a
// stitch pulls a new loop through and slides the old loop it came from off the needle, so that old node is
// released and drops one stitch-height on its constraints with a little bounce. Every row therefore settles
// stitch by stitch, and the whole swatch lengthens and swings as it grows. The right needle's tip chases each
// stitch on a spring and wraps the yarn with a small loop; each new stitch springs open (1 − e^(−8t)·cos 14t).
// The working yarn is a verlet rope to a ball on the floor: each stitch uses yarn, the rope goes taut, and only
// past the ball's static friction does it pay out — the ball spins by exactly the yarn it gives and gets tugged
// a little toward the work. "Frog it" rips the stitches back out in reverse and the loops jump back on the needle.

const COLS = 12, ROWS = 10, TOTAL = COLS * ROWS, STEP = 1 / 120, ROPE = 18;
const YARN = ["#ece6d5", "#d9d1bc"], STRIPE = ["#d0ff41", "#bde632"], STRIPE_ROWS = new Set([5]);

export default function mount(root) {
  const host = root.querySelector(".ma-knit-progress");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-kp-stage]"), canvas = q("[data-kp-canvas]"), bar = q("[data-kp-bar]"), pctEl = q("[data-kp-pct]");
  const go = q("[data-kp-go]"), frog = q("[data-kp-frog]"), readout = q("[data-kp-readout]"), live = q("[data-kp-live]");
  const ctx = canvas.getContext("2d");
  const RM = reduced();

  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0, clock = 0;
  let W = 0, H = 0, dpr = 1, sw = 22, sh = 17, x0 = 0, ny = 70, floorY = 0;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 80); };

  // progress state
  let progress = 0, running = false, rate = 0.08, stall = 0, frogging = false, done = 0, knitT = 0, milestone = 0;
  const born = new Float32Array(TOTAL).fill(-1);
  // fabric: node rows 0..ROWS, each COLS+1 nodes
  const rows = [];
  const mkRow = () => ({ x: new Float32Array(COLS + 1), y: new Float32Array(COLS + 1), ox: new Float32Array(COLS + 1), oy: new Float32Array(COLS + 1), pin: new Uint8Array(COLS + 1) });
  const needleX = (c) => x0 + c * sw;
  // the needle passes through the middle of its loops: the newest row's loop tops sit just above it, loops still
  // waiting to be knitted (and the loops just knitted off them) hang just below — so the fabric never steps
  const pinY = (ri) => (rows[ri + 1] ? ny + sh * 0.5 : ny - sh * 0.5);
  const pinRow = (r) => { for (let c = 0; c <= COLS; c++) { r.x[c] = r.ox[c] = needleX(c); r.y[c] = r.oy[c] = ny - sh * 0.5; r.pin[c] = 1; } };
  // needle tip, yarn, ball
  const tip = { x: 0, y: 0, vx: 0, vy: 0 };
  const rope = { x: new Float32Array(ROPE + 1), y: new Float32Array(ROPE + 1), ox: new Float32Array(ROPE + 1), oy: new Float32Array(ROPE + 1), L: 200 };
  const ball = { x: 0, vx: 0, r: 26, spin: 0, wob: 0 };
  let grab = null;

  const ballMin = () => Math.max(ball.r + 6, Math.min(W * 0.55, 190));   // keep clear of the big percentage
  const stitchPos = (s) => { const r = Math.floor(s / COLS) + 1, k = s % COLS, col = r % 2 ? k : COLS - 1 - k; return { r, col }; };

  const knitOne = () => {
    const s = done, { r, col } = stitchPos(s);
    if (s % COLS === 0) { rows[r] = rows[r] || mkRow(); pinRow(rows[r]); }
    const prev = rows[r - 1];
    // the old loops slide off the needle (both corners of this stitch)
    prev.pin[col] = 0; prev.pin[col + 1] = 0;
    // a row only drops once its neighbour loop is free too: corners shared with unknit stitches stay on
    const k = s % COLS, dir = r % 2 ? 1 : -1;
    if (k < COLS - 1) { const shared = dir > 0 ? col + 1 : col; prev.pin[shared] = 1; }
    born[s] = clock; done++;
    rope.L -= sw * 0.35;               // a stitch eats some yarn
    tip.vy -= 90;                       // and the tip dips through the loop
  };
  const unknitOne = () => {
    done--; const s = done, { r, col } = stitchPos(s);
    born[s] = -1;
    const prev = rows[r - 1];
    prev.pin[col] = 1; prev.pin[col + 1] = 1;
    if (s % COLS === 0) rows[r] = null;
    rope.L += sw * 0.35;
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    clock += h;
    // simulated export
    if (running && !frogging) {
      if (stall > 0) stall -= h;
      else { rate += (0.09 - rate) * h * 0.8 + (Math.random() - 0.5) * 0.06; rate = clamp(rate, 0.02, 0.2); progress = Math.min(1, progress + rate * h); if (Math.random() < h * 0.35) stall = 0.3 + Math.random() * 0.7; }
      if (progress >= 1) { running = false; }
    }
    // the knitter: a stitch at a time, faster when behind
    const target = frogging ? 0 : Math.floor(progress * TOTAL + 1e-6);
    knitT -= h;
    if (knitT <= 0 && done !== target) {
      const behind = Math.abs(target - done);
      if (target > done) { knitOne(); knitT = frogging ? 0 : clamp(0.16 - behind * 0.012, 0.045, 0.16); }
      else { unknitOne(); knitT = 0.028; }
      if (frogging && done === 0) { frogging = false; progress = 0; syncButtons(); say("Frogged. Back to the cast-on row."); }
    }
    // needle tip chases the active stitch with a little wrap loop
    const s = Math.min(done, TOTAL - 1), { col } = stitchPos(s);
    const age = clamp((clock - (born[Math.max(0, done - 1)] || 0)) / 0.12, 0, 1);
    const tx = needleX(col + 0.5) + Math.cos(age * Math.PI * 2) * 5 * (1 - age) + 14, ty = ny + 10 + Math.sin(age * Math.PI * 2) * 5 * (1 - age);
    const k = 260;
    tip.vx += (k * (tx - tip.x) - 2 * 0.62 * Math.sqrt(k) * tip.vx) * h; tip.vy += (k * (ty - tip.y) - 2 * 0.62 * Math.sqrt(k) * tip.vy) * h;
    tip.x += tip.vx * h; tip.y += tip.vy * h;

    // fabric
    const g = 900;
    for (let ri = 0; ri <= ROWS; ri++) {
      const R = rows[ri]; if (!R) continue;
      for (let c = 0; c <= COLS; c++) {
        if (R.pin[c]) { const py = pinY(ri); R.ox[c] = R.x[c]; R.oy[c] = R.y[c]; R.x[c] += (needleX(c) - R.x[c]) * 0.35; R.y[c] += (py - R.y[c]) * 0.35; continue; }
        const vx = (R.x[c] - R.ox[c]) * 0.985, vy = (R.y[c] - R.oy[c]) * 0.985;
        R.ox[c] = R.x[c]; R.oy[c] = R.y[c]; R.x[c] += vx; R.y[c] += vy + g * h * h;
      }
    }
    for (let it = 0; it < 6; it++) {
      for (let ri = 0; ri <= ROWS; ri++) {
        const R = rows[ri]; if (!R) continue;
        const U = rows[ri + 1];
        for (let c = 0; c <= COLS; c++) {
          // horizontal
          if (c > 0) solve(R, c - 1, R, c, sw * 0.98, 1);
          // vertical to the row above (newer row), if that loop exists
          if (U) solve(R, c, U, c, sh, 1);
          // knitted fabric can't fold over itself: a loop always hangs below the loop it was pulled through,
          // and to the right of its left neighbour
          if (U && !R.pin[c] && R.y[c] < U.y[c] + sh * 0.6) R.y[c] = U.y[c] + sh * 0.6;
          if (c > 0 && !R.pin[c] && R.x[c] < R.x[c - 1] + sw * 0.55) R.x[c] = R.x[c - 1] + sw * 0.55;
        }
      }
      if (grab && grab.row !== undefined) { const R = rows[grab.row]; if (R && !R.pin[grab.c]) { R.x[grab.c] += (grab.x - R.x[grab.c]) * 0.4; R.y[grab.c] += (grab.y - R.y[grab.c]) * 0.4; } }
    }

    // ball on the floor: rolling friction, dragged by hand or tugged by the yarn
    if (grab && grab.ball) { const nv = (grab.x - ball.x) / h; ball.vx = ball.vx * 0.6 + nv * 0.4; ball.x = clamp(grab.x, ballMin(), W - ball.r - 6); }
    else { ball.vx *= Math.exp(-3.2 * h); ball.x += ball.vx * h; }
    if (ball.x < ballMin() || ball.x > W - ball.r - 6) { ball.x = clamp(ball.x, ballMin(), W - ball.r - 6); ball.vx *= -0.4; }
    ball.spin += (ball.vx * h) / ball.r;
    ball.wob *= Math.exp(-6 * h);
    // yarn rope from the needle tip to the top of the ball
    const bx = ball.x - ball.r * 0.2, by = floorY - ball.r * 1.7;
    for (let i = 1; i < ROPE; i++) { const vx = (rope.x[i] - rope.ox[i]) * 0.97, vy = (rope.y[i] - rope.oy[i]) * 0.97; rope.ox[i] = rope.x[i]; rope.oy[i] = rope.y[i]; rope.x[i] += vx; rope.y[i] += vy + 900 * h * h; }
    const seg = rope.L / ROPE;
    let pull = 0;
    for (let it = 0; it < 8; it++) {
      rope.x[0] = tip.x - 18; rope.y[0] = tip.y + 3; rope.x[ROPE] = bx; rope.y[ROPE] = by;
      for (let i = 1; i <= ROPE; i++) {
        const dx = rope.x[i] - rope.x[i - 1], dy = rope.y[i] - rope.y[i - 1], d = Math.hypot(dx, dy) || 1e-4;
        if (d <= seg) continue;
        const kk = (d - seg) / d, wa = i === 1 ? 0 : i === ROPE ? 1 : 0.5;
        rope.x[i - 1] += dx * kk * wa; rope.y[i - 1] += dy * kk * wa;
        if (i < ROPE) { rope.x[i] -= dx * kk * (1 - wa); rope.y[i] -= dy * kk * (1 - wa); }
        else pull = d - seg;
      }
      for (let i = 1; i < ROPE; i++) if (rope.y[i] > floorY - 1.5) { rope.y[i] = floorY - 1.5; rope.ox[i] = rope.x[i] - (rope.x[i] - rope.ox[i]) * 0.5; }
    }
    // tension past static friction: the ball pays out yarn (spinning) and gets tugged toward the work
    const chord = Math.hypot(bx - tip.x + 18, by - tip.y);
    if (rope.L < chord * 1.02 || pull > 1.2) {
      const pay = Math.max(pull * 0.8, chord * 1.02 - rope.L) * 0.5;
      rope.L += pay; ball.spin -= pay / ball.r * Math.sign(ball.x - tip.x || 1); ball.wob = Math.min(1, ball.wob + pay * 0.06);
      if (!grab || !grab.ball) ball.vx += Math.sign(tip.x - ball.x) * pay * 9;
    }
    // too much slack (ball rolled closer): wind a little back on
    if (rope.L > chord * 1.5 + 60) rope.L -= (rope.L - chord * 1.5 - 60) * 0.05;
  };
  const solve = (A, a, B, b, L, _) => {
    const pa = A.pin[a], pb = B.pin[b]; if (pa && pb) return;
    const dx = B.x[b] - A.x[a], dy = B.y[b] - A.y[a], d = Math.hypot(dx, dy) || 1e-4, k = (d - L) / d;
    const wa = pa ? 0 : pb ? 1 : 0.5, wb = 1 - wa;
    A.x[a] += dx * k * wa; A.y[a] += dy * k * wa; B.x[b] -= dx * k * wb; B.y[b] -= dy * k * wb;
  };

  /* ---------- render ---------- */
  const bil = (A, B, C, D, u, v) => {   // A top-left, B top-right, C bottom-right, D bottom-left
    const tx = A.x + (B.x - A.x) * u, ty = A.y + (B.y - A.y) * u, bx = D.x + (C.x - D.x) * u, by = D.y + (C.y - D.y) * u;
    return [tx + (bx - tx) * v, ty + (by - ty) * v];
  };
  const LEG = 9;
  const leg = (A, B, C, D, side, sc, cols) => {
    // a knit V leg: a fat leaf from the top corner area to the bottom centre, in the cell's own (u,v)
    const u0 = side < 0 ? 0.06 : 0.94, v0 = 0.02, u1 = 0.5, v1 = 1.08, w = 0.36;
    const pts = [];
    for (let i = 0; i <= LEG; i++) {
      const t = i / LEG, u = u0 + (u1 - u0) * t, v = v0 + (v1 - v0) * t, off = w * Math.sin(Math.PI * t) * 0.5;
      pts.push([u + off * 0.8, v + off * 0.35 * side]);
    }
    for (let i = LEG; i >= 0; i--) {
      const t = i / LEG, u = u0 + (u1 - u0) * t, v = v0 + (v1 - v0) * t, off = w * Math.sin(Math.PI * t) * 0.5;
      pts.push([u - off * 0.8, v - off * 0.35 * side]);
    }
    ctx.beginPath();
    pts.forEach(([u, v], i) => { const uu = 0.5 + (u - 0.5) * sc, vv = 1 - (1 - v) * sc; const [x, y] = bil(A, B, C, D, uu, vv); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.closePath();
    ctx.fillStyle = side < 0 ? cols[0] : cols[1]; ctx.fill();
    ctx.strokeStyle = "rgba(20,18,12,.4)"; ctx.lineWidth = 0.8; ctx.stroke();
    // ply highlight
    const [hx0, hy0] = bil(A, B, C, D, 0.5 + (u0 + (u1 - u0) * 0.25 - 0.5) * sc, 1 - (1 - (v0 + (v1 - v0) * 0.25)) * sc), [hx1, hy1] = bil(A, B, C, D, 0.5 + (u0 + (u1 - u0) * 0.72 - 0.5) * sc, 1 - (1 - (v0 + (v1 - v0) * 0.72)) * sc);
    ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(hx0, hy0); ctx.lineTo(hx1, hy1); ctx.stroke();
  };
  const P = (R, c) => ({ x: R.x[c], y: R.y[c] });
  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // ball shadow + floor line
    ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.beginPath(); ctx.ellipse(ball.x, floorY + 2, ball.r * 1.05, 5, 0, 0, Math.PI * 2); ctx.fill();
    // yarn
    ctx.beginPath(); ctx.moveTo(rope.x[0], rope.y[0]);
    for (let i = 1; i < ROPE; i++) { const mx = (rope.x[i] + rope.x[i + 1]) / 2, my = (rope.y[i] + rope.y[i + 1]) / 2; ctx.quadraticCurveTo(rope.x[i], rope.y[i], mx, my); }
    ctx.lineTo(rope.x[ROPE], rope.y[ROPE]);
    ctx.strokeStyle = "rgba(60,52,36,.45)"; ctx.lineWidth = 3.6; ctx.stroke(); ctx.strokeStyle = "#d9d1bc"; ctx.lineWidth = 2.2; ctx.stroke();
    // stitches, oldest rows first (newer rows overlap the bottoms of older loops)
    for (let r = 1; r <= ROWS; r++) {
      const T = rows[r], B = rows[r - 1]; if (!T || !B) continue;
      const cols = STRIPE_ROWS.has(r) ? STRIPE : YARN;
      for (let c = 0; c < COLS; c++) {
        const s = (r - 1) * COLS + (r % 2 ? c : COLS - 1 - c);
        if (born[s] < 0) continue;
        const t = clock - born[s];
        const sc = RM ? 1 : clamp(1 - Math.exp(-8 * t) * Math.cos(14 * t), 0, 1.15);
        const A = P(T, c), Bq = P(T, c + 1), C = P(B, c + 1), D = P(B, c);
        leg(A, Bq, C, D, -1, sc, cols); leg(A, Bq, C, D, 1, sc, cols);
      }
    }
    // cast-on edge
    const R0 = rows[0];
    if (done > 0) { ctx.beginPath(); for (let c = 0; c <= COLS; c++) { const y = R0.y[c] + sh * 0.25; c ? ctx.lineTo(R0.x[c], y) : ctx.moveTo(R0.x[c], y); } ctx.strokeStyle = "rgba(217,209,188,.55)"; ctx.lineWidth = 1.6; ctx.lineCap = "round"; ctx.stroke(); }
    // loops waiting on the needle
    ctx.lineWidth = 2.2;
    for (let r = 0; r <= ROWS; r++) {
      const R = rows[r]; if (!R) continue;
      for (let c = 0; c < COLS; c++) {
        if (!(R.pin[c] && R.pin[c + 1])) continue;
        if (rows[r + 1] && r + 1 <= ROWS && born[(r) * COLS + ((r + 1) % 2 ? c : COLS - 1 - c)] >= 0) continue;
        const cx = (R.x[c] + R.x[c + 1]) / 2;
        ctx.strokeStyle = STRIPE_ROWS.has(r) ? "#c6f23c" : "#e2dbc8";
        const ls = ctx.strokeStyle; ctx.beginPath(); ctx.ellipse(cx, ny + 1, sw * 0.34, sh * 0.42, 0, 0, Math.PI * 2); ctx.strokeStyle = "rgba(60,52,36,.4)"; ctx.lineWidth = 3.4; ctx.stroke(); ctx.strokeStyle = ls; ctx.lineWidth = 2.2; ctx.stroke();
      }
    }
    // left needle (holds the work)
    const nx0 = x0 - 34, nx1 = x0 + COLS * sw + 26;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(nx0, ny + 3); ctx.lineTo(nx1, ny + 3); ctx.stroke();
    const ng = ctx.createLinearGradient(0, ny - 3, 0, ny + 3); ng.addColorStop(0, "#c9c3b0"); ng.addColorStop(0.5, "#8d8878"); ng.addColorStop(1, "#4c4a41");
    ctx.strokeStyle = ng; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(nx0, ny); ctx.lineTo(nx1, ny); ctx.stroke();
    ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.arc(nx0 - 4, ny, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(23,23,20,.35)"; ctx.beginPath(); ctx.arc(nx0 - 4, ny, 2.2, 0, Math.PI * 2); ctx.fill();
    // ball of yarn: wound bands rotate with the spin
    const br = ball.r * (1 - 0.06 * (done / TOTAL)), by = floorY - br;
    ctx.save(); ctx.translate(ball.x, by); ctx.rotate(ball.spin);
    const bg = ctx.createRadialGradient(-br * 0.35, -br * 0.4, br * 0.1, 0, 0, br); bg.addColorStop(0, "#f3eee0"); bg.addColorStop(1, "#b7ae96");
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, br, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = "rgba(90,80,60,.28)"; ctx.lineWidth = 1.2;
    for (let i = -6; i <= 6; i++) { ctx.beginPath(); ctx.ellipse(0, 0, br * 1.05, Math.abs(i) * br * 0.17, 0.6, 0, Math.PI * 2); ctx.stroke(); }
    for (let i = -4; i <= 4; i++) { ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(i) * br * 0.22, br * 1.05, 0.6, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
    // paper band label
    ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.roundRect(-br * 0.95, -6, br * 1.9, 12, 3); ctx.fill();
    ctx.fillStyle = "#171714"; ctx.font = `600 7px "Geist Mono", ui-monospace, monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("MERINO", 0, 0.5);
    ctx.restore();
    // right needle (working): enters from lower right, tip at the stitch
    const ex = tip.x + 150, ey = tip.y - 62, ang = Math.atan2(tip.y - ey, tip.x - ex);   // held from upper right, crossing behind the left needle
    ctx.strokeStyle = "rgba(0,0,0,.22)"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(tip.x + 2, tip.y + 3); ctx.lineTo(ex + 2, ey + 3); ctx.stroke();
    const wg = ctx.createLinearGradient(tip.x, tip.y - 3, tip.x, tip.y + 3); wg.addColorStop(0, "#d6d0bd"); wg.addColorStop(1, "#6d695c");
    ctx.strokeStyle = wg; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.arc(ex + Math.cos(ang + Math.PI) * -4, ey + Math.sin(ang + Math.PI) * -4, 7, 0, Math.PI * 2); ctx.fill();
  };

  const syncUI = () => {
    const pct = Math.round((done / TOTAL) * 100), rowsDone = Math.floor(done / COLS);
    pctEl.textContent = String(pct);
    bar.setAttribute("aria-valuenow", String(pct));
    bar.setAttribute("aria-valuetext", `${pct}%, row ${Math.min(ROWS, rowsDone + 1)} of ${ROWS}`);
    readout.textContent = frogging ? `frogging · ${rowsDone} / ${ROWS} rows` : done === TOTAL ? `bound off · ${ROWS} / ${ROWS} rows` : done ? `knitting · row ${rowsDone + 1} / ${ROWS}` : `cast on · 0 / ${ROWS} rows`;
    const m = Math.floor(pct / 25);
    if (!frogging && m > milestone) { milestone = m; say(m >= 4 ? "Export finished. Bound off, 10 rows." : `${m * 25}% exported.`); }
    if (frogging || pct === 0) milestone = Math.min(milestone, m);
  };
  const syncButtons = () => {
    go.textContent = done >= TOTAL ? "Knit another" : running ? "Pause" : progress > 0 ? "Resume" : "Start export";
    frog.disabled = done === 0 && progress === 0;
  };

  /* ---------- loop ---------- */
  const energy = () => {
    let e = Math.abs(tip.vx) + Math.abs(tip.vy) + Math.abs(ball.vx) * 0.5 + (running || frogging || grab ? 100 : 0) + (done !== Math.floor(progress * TOTAL + 1e-6) ? 100 : 0);
    for (const R of rows) if (R) for (let c = 0; c <= COLS; c++) e += Math.abs(R.x[c] - R.ox[c]) + Math.abs(R.y[c] - R.oy[c]);
    for (let i = 0; i <= ROPE; i++) e += Math.abs(rope.x[i] - rope.ox[i]) + Math.abs(rope.y[i] - rope.oy[i]);
    for (let s = Math.max(0, done - 3); s < done; s++) if (clock - born[s] < 0.6) e += 10;
    return e;
  };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt; let n = 0;
    while (acc >= STEP && n < 8) { step(STEP); acc -= STEP; n++; } if (n === 8) acc = 0;
    if (RM) restPose();
    const was = running; draw(); syncUI(); if (was !== running || done >= TOTAL) syncButtons();
    quiet = energy() > 0.4 ? 0 : quiet + 1;
    if (quiet < 10 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };
  // reduced motion: nodes sit at their rest grid, no swing, no bounce
  const restPose = () => {
    for (let r = 0; r <= ROWS; r++) {
      const R = rows[r]; if (!R) continue;
      for (let c = 0; c <= COLS; c++) {
        let u = r; while (!rows[u].pin[c] && rows[u + 1]) u++;
        R.x[c] = R.ox[c] = needleX(c); R.y[c] = R.oy[c] = pinY(u) + (u - r) * sh;
      }
    }
    tip.vx = tip.vy = 0; ball.vx = 0;
  };

  /* ---------- input ---------- */
  on(go, "click", () => {
    if (done >= TOTAL) { frogging = true; running = false; progress = 0; restartAfterFrog = true; }
    else running = !running;
    syncButtons(); kick();
    say(running ? "Exporting." : frogging ? "Frogging the swatch, then knitting another." : "Paused.");
  });
  let restartAfterFrog = false;
  on(frog, "click", () => { frogging = true; running = false; progress = 0; restartAfterFrog = false; syncButtons(); kick(); say("Frogging: ripping the rows back out."); });
  const watch = setInterval(() => { if (restartAfterFrog && !frogging && done === 0) { restartAfterFrog = false; running = true; syncButtons(); kick(); } }, 200);

  const local = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const pick = (p) => {
    const by = floorY - ball.r;
    if (Math.hypot(p.x - ball.x, p.y - by) < ball.r + 12) return { ball: true, x: ball.x };
    let best = null, bd = 30 * 30;
    for (let r = 0; r <= ROWS; r++) { const R = rows[r]; if (!R) continue; for (let c = 0; c <= COLS; c++) { if (R.pin[c]) continue; const d = (R.x[c] - p.x) ** 2 + (R.y[c] - p.y) ** 2; if (d < bd) { bd = d; best = { row: r, c, x: p.x, y: p.y }; } } }
    return best;
  };
  let dragId = null;
  on(stage, "pointerdown", (e) => {
    if (e.button > 0) return;
    const p = local(e), g = pick(p); if (!g) return;
    e.preventDefault(); grab = g; dragId = e.pointerId; grab.off = g.ball ? ball.x - p.x : 0;
    try { stage.setPointerCapture(e.pointerId); } catch {}
    stage.classList.add("is-drag"); kick();
  });
  on(stage, "pointermove", (e) => {
    const p = local(e);
    if (grab && e.pointerId === dragId) { grab.x = p.x + (grab.off || 0); grab.y = p.y; kick(); return; }
    if (e.pointerType === "mouse") stage.classList.toggle("is-grab", !!pick(p));
  });
  const up = (e) => { if (!grab || (e && e.pointerId !== dragId)) return; try { stage.releasePointerCapture(dragId); } catch {} grab = null; dragId = null; stage.classList.remove("is-drag"); kick(); };
  on(stage, "pointerup", up); on(stage, "pointercancel", up); on(stage, "lostpointercapture", up);
  // drive it from real work: root.dispatchEvent(new CustomEvent("kp:progress", { detail: 0.42 }))
  on(root, "kp:progress", (e) => { const v = clamp(+e.detail || 0, 0, 1); running = false; frogging = false; progress = v; syncButtons(); kick(); });

  /* ---------- layout + lifecycle ---------- */
  const layout = () => {
    if (!stage.getBoundingClientRect().width) return;
    W = stage.clientWidth; H = stage.clientHeight; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.ceil(W * dpr); canvas.height = Math.ceil(H * dpr);
    sw = clamp((W - 150) / COLS, 15, 26); sh = sw * 0.8; ny = 52; floorY = H - 16;
    x0 = W < 520 ? (W - COLS * sw) / 2 + 6 : W / 2 - COLS * sw / 2;
    // rebuild the fabric for this size at the current stitch count
    const keep = done; done = 0; rows.length = 0; born.fill(-1);
    rows[0] = mkRow(); pinRow(rows[0]);
    for (let i = 0; i < keep; i++) knitOne();
    for (let i = 0; i < keep; i++) born[i] = -10;
    ball.x = W - (W < 520 ? 40 : 90); ball.vx = 0;
    const s = stitchPos(Math.min(done, TOTAL - 1));
    tip.x = needleX(s.col + 0.5) + 14; tip.y = ny + 10; tip.vx = tip.vy = 0;
    const bx = ball.x, by = floorY - ball.r * 1.7;
    rope.L = Math.hypot(bx - tip.x, by - tip.y) * 1.25;
    for (let i = 0; i <= ROPE; i++) { const t = i / ROPE; rope.x[i] = rope.ox[i] = tip.x + (bx - tip.x) * t; rope.y[i] = rope.oy[i] = tip.y + (by - tip.y) * t + Math.sin(Math.PI * t) * 30; }
    for (let i = 0; i < 120; i++) step(STEP);
    if (RM) restPose();
    draw(); syncUI(); syncButtons(); kick();
  };
  const ro = new ResizeObserver(layout); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  layout(); 

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect(); clearInterval(watch);
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    if (dragId !== null) { try { stage.releasePointerCapture(dragId); } catch {} }
  };
}
