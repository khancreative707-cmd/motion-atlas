// Renders opt-in sound engines through an OfflineAudioContext in headless Chromium and fails if the output is
// silent, NaN or clipping, so "sound on" is proven to make real samples (nobody can listen in CI).
import { chromium } from "playwright"; import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json" };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(f)] || "text/plain" }); fs.createReadStream(f).pipe(res);
}).listen(0);
const base = `http://localhost:${server.address().port}`;

// each case: module path, and a page function that schedules sounds on `ctx` using the module's exports
const cases = [
  { name: "string-nav pluck", mod: "/components/string-nav/script.js", play: "m.createHarp(ctx).pluck(392, 0.5, 0, 0.6)" },
  { name: "string-nav low pluck", mod: "/components/string-nav/script.js", play: "m.createHarp(ctx).pluck(261.63, 0.05, -0.8, 0.25)" },
  { name: "string-nav clack", mod: "/components/string-nav/script.js", play: "m.createHarp(ctx).clack()" },
];

const b = await chromium.launch();
const page = await b.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base + "/tools/harness.html?c=string-nav");
let bad = 0;
for (const c of cases) {
  const r = await page.evaluate(async ({ mod, play }) => {
    const m = await import(mod);
    const ctx = new OfflineAudioContext(2, 44100, 44100);
    new Function("m", "ctx", play)(m, ctx);
    const buf = await ctx.startRendering();
    let sum = 0, peak = 0, n = 0, nan = false;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) for (const v of buf.getChannelData(ch)) {
      if (!Number.isFinite(v)) nan = true; sum += v * v; n++; peak = Math.max(peak, Math.abs(v));
    }
    return { rms: Math.sqrt(sum / n), peak, nan };
  }, c).catch((e) => ({ error: e.message }));
  const ok = !r.error && !r.nan && r.rms > 0.004 && r.peak > 0.05 && r.peak <= 1;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${c.name}  ${r.error || `rms ${r.rms.toFixed(4)} peak ${r.peak.toFixed(3)}`}`);
}
if (errs.length) { bad++; console.log("page errors:", errs.join(" | ")); }
await b.close(); server.close();
console.log(`${cases.length - bad}/${cases.length} audio cases`);
process.exit(bad ? 1 : 0);
