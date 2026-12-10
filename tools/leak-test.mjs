// node tools/leak-test.mjs [ids...] -- mounts each component, runs its cleanup, then reports listeners left on window/document
// and requestAnimationFrame / setInterval loops still alive. Exit 1 on any leak.
import "./pw-env.mjs"; import { chromium } from "playwright"; import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2", ".webp": "image/webp" };
const server = http.createServer((req, res) => { const p = decodeURIComponent(new URL(req.url, "http://x").pathname); const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": types[path.extname(f)] || "text/plain" }); fs.createReadStream(f).pipe(res); }).listen(0);
const ids = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync(path.join(root, "components")).filter((d) => fs.existsSync(path.join(root, "components", d, "meta.json")));
const b = await chromium.launch(); let bad = 0;
const port = server.address().port;
// baseline: the listeners Playwright itself puts on window/document in an empty page
// Playwright's own injected listeners (they appear on window/document once a page is driven); one of each is ignored
const base = ['__playwright_global_listeners_check__','mousemove','pointerdown','pointerup','touchstart','touchend','touchcancel','mousedown','mouseup','click','auxclick','dblclick','contextmenu'];
const sub = (all) => { const b2 = [...base]; return all.filter((e) => { const i = b2.indexOf(e); if (i >= 0) { b2.splice(i, 1); return false; } return true; }); };
function init_() {
  const live = new Map(); const targets = [window, document];
  for (const t of targets) {
    const a = t.addEventListener.bind(t), r = t.removeEventListener.bind(t);
    const key = (ev, fn, o) => ev + "|" + (fn && (fn.__id ??= Math.random())) + "|" + (typeof o === "boolean" ? o : !!(o && o.capture));
    t.addEventListener = (ev, fn, o) => { if (o && o.signal) o.signal.addEventListener("abort", () => live.delete(t.constructor.name + key(ev, fn, o))); live.set(t.constructor.name + key(ev, fn, o), ev); if (o && o.once) {} return a(ev, fn, o); };
    t.removeEventListener = (ev, fn, o) => { live.delete(t.constructor.name + key(ev, fn, o)); return r(ev, fn, o); };
  }
  const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
  const rafs = new Set(); let lastTick = 0;
  window.requestAnimationFrame = (fn) => { const id = raf((t) => { rafs.delete(id); lastTick = performance.now(); fn(t); }); rafs.add(id); return id; };
  window.cancelAnimationFrame = (id) => { rafs.delete(id); return caf(id); };
  const si = window.setInterval.bind(window), ci = window.clearInterval.bind(window); const ints = new Set();
  window.setInterval = (fn, ms, ...a) => { const id = si(fn, ms, ...a); ints.add(id); return id; };
  window.clearInterval = (id) => { ints.delete(id); return ci(id); };
  window.__leaks = () => ({ listeners: [...live.values()], rafs: rafs.size, intervals: ints.size });
}
for (const id of ids) {
  const ctx = await b.newContext({ viewport: { width: 900, height: 700 } }); const page = await ctx.newPage();
  await page.addInitScript(init_);
  try {
    await page.goto(`http://localhost:${server.address().port}/tools/harness.html?c=${id}`); await page.waitForFunction(() => window.__mounted, null, { timeout: 8000 });
    await page.waitForTimeout(500);
    const before = await page.evaluate(() => window.__leaks().listeners.length);
    await page.evaluate(() => window.__cleanup()); await page.waitForTimeout(500);
    const r = await page.evaluate(() => window.__leaks());
    const harnessOwn = 0;
    const left = sub(r.listeners); r.listeners = left;
    if (r.listeners.length > 0 || r.rafs > 0 || r.intervals > 0) { bad++; console.log(`LEAK ${id}: window/document listeners left ${r.listeners.length} [${[...new Set(r.listeners)].join(",")}] raf ${r.rafs} intervals ${r.intervals} (before cleanup ${before})`); }
  } catch (e) { bad++; console.log(`FAIL ${id}: ${String(e).split("\n")[0]}`); }
  await ctx.close();
}
console.log(bad ? `${bad} component(s) leaking` : `${ids.length}/${ids.length} clean`);
await b.close(); server.close(); process.exit(bad ? 1 : 0);
