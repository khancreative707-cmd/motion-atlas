// node tools/offscreen-test.mjs [ids...] -- mounts each component, scrolls it out of view and counts rAF callbacks over 1.2 s; reports components that keep animating offscreen.
import "./pw-env.mjs"; import { chromium } from "playwright"; import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2", ".webp": "image/webp", ".jsx": "text/plain" };
const server = http.createServer((req, res) => { const p = decodeURIComponent(new URL(req.url, "http://x").pathname); const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": types[path.extname(f)] || "text/plain" }); fs.createReadStream(f).pipe(res); }).listen(0);
const ids = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync(path.join(root, "components")).filter((d) => fs.existsSync(path.join(root, "components", d, "meta.json")));
const b = await chromium.launch(); const port = server.address().port; const bad = [];
for (const id of ids) {
  const page = await (await b.newContext({ viewport: { width: 900, height: 700 } })).newPage();
  await page.addInitScript(() => { window.__raf = 0; const r = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => r((t) => { window.__raf++; f(t); }); });
  await page.goto(`http://localhost:${port}/tools/harness.html?c=${id}`); await page.waitForTimeout(900);
  await page.evaluate(() => { const s = document.createElement("div"); s.style.cssText = "height:6000px"; document.body.appendChild(s); window.scrollTo(0, 5000); });
  await page.waitForTimeout(600);
  const n = await page.evaluate(async () => { const a = window.__raf; await new Promise((r) => setTimeout(r, 1200)); return window.__raf - a; });
  if (n > 12) bad.push(`${id}: ${n} frames/1.2s offscreen`);
  await page.context().close();
}
console.log(bad.length ? bad.join("\n") : `${ids.length}/${ids.length} pause offscreen`);
await b.close(); server.close(); process.exit(bad.length ? 1 : 0);
