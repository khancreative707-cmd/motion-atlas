// node tools/peek.mjs "<route,route>" width height [theme] [full]  -> /tmp/peek-*.png
import "./pw-env.mjs"; import { chromium } from "playwright"; import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".webp": "image/webp" };
const server = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": types[path.extname(f)] || "text/plain" }); fs.createReadStream(f).pipe(res); }).listen(0);
const base = `http://localhost:${server.address().port}/index.html`;
const b = await chromium.launch();
const [routes, w, h, theme] = [process.argv[2].split(","), +process.argv[3], +process.argv[4], process.argv[5]];
const ctx = await b.newContext({ viewport: { width: w, height: h } });
const p = await ctx.newPage(); p.on("pageerror", e => console.log("ERR", e.message)); p.on("console", m => m.type()==="error" && console.log("CERR", m.text()));
if (theme) await p.addInitScript(t => localStorage.setItem("ma-theme", t), theme);
for (const r of routes) { await p.goto(base + r); await p.waitForTimeout(2400); await p.screenshot({ path: `/tmp/peek-${r.replace(/\W/g,"_")||"home"}-${w}${theme?"-"+theme:""}.png`, fullPage: process.argv[6]==="full" }); }
await b.close(); server.close();
