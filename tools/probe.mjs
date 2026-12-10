// node tools/probe.mjs <id> <script.js exporting async (page, shot) => void>  -- generic harness probe with screenshots to /tmp
import "./pw-env.mjs"; import { chromium } from "playwright"; import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2", ".webp": "image/webp", ".jsx": "text/plain" };
const server = http.createServer((req, res) => { const p = decodeURIComponent(new URL(req.url, "http://x").pathname); const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": types[path.extname(f)] || "text/plain" }); fs.createReadStream(f).pipe(res); }).listen(0);
const [id, mod, w = "1100", rm] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: +w, height: +w < 500 ? 780 : 760 }, reducedMotion: rm ? "reduce" : "no-preference", hasTouch: +w < 500 });
const page = await ctx.newPage(); const errs = [];
page.on("pageerror", e => errs.push(e.message)); page.on("console", m => m.type() === "error" && errs.push(m.text()));
await page.goto(`http://localhost:${server.address().port}/tools/harness.html?c=${id}`); await page.waitForTimeout(1500);
const shot = (n) => page.screenshot({ path: `/tmp/probe-${id}-${n}.png` });
await (await import(path.resolve(mod))).default(page, shot);
console.log(errs.length ? "ERRORS " + errs.join(" | ") : "no console errors");
await b.close(); server.close();
