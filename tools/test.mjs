// Usage: node tools/test.mjs [id ...]   (no ids = all components)
// Loads each component in the harness at desktop + mobile, with + without reduced motion,
// moves the pointer, clicks, scrolls, then unmounts. Fails on any console error / page error.
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".jsx": "text/plain", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("nf"); }
  res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
}).listen(0);
const port = server.address().port;
let ids = process.argv.slice(2);
if (!ids.length) ids = fs.readdirSync(path.join(root, "components")).filter((d) => fs.existsSync(path.join(root, "components", d, "meta.json")));
fs.mkdirSync(path.join(root, "tools/shots"), { recursive: true });
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
let failed = 0;
for (const id of ids) {
  const errs = [];
  for (const cfg of [{ name: "desktop", vp: { width: 1280, height: 800 }, rm: "no-preference" }, { name: "mobile", vp: { width: 360, height: 740 }, rm: "no-preference", touch: true }, { name: "reduced", vp: { width: 1280, height: 800 }, rm: "reduce" }]) {
    const ctx = await browser.newContext({ viewport: cfg.vp, reducedMotion: cfg.rm, hasTouch: !!cfg.touch, isMobile: !!cfg.touch, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await ctx.newPage();
    page.on("console", (m) => { if (m.type() === "error") errs.push(`[${cfg.name}] console: ${m.text()}`); });
    page.on("pageerror", (e) => errs.push(`[${cfg.name}] pageerror: ${e.message}`));
    page.on("requestfailed", (r) => errs.push(`[${cfg.name}] requestfailed: ${r.url()}`));
    page.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("script.js") && !r.url().endsWith("style.css")) errs.push(`[${cfg.name}] http ${r.status()} ${r.url()}`); });
    try {
      await page.goto(`http://localhost:${port}/tools/harness.html?c=${id}`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__mounted, null, { timeout: 8000 });
      await page.waitForTimeout(400);
      const box = await page.locator("#stage").boundingBox();
      if (!cfg.touch) {
        for (let i = 0; i <= 8; i++) await page.mouse.move(box.x + (box.width * i) / 8, box.y + box.height / 2, { steps: 2 });
        await page.mouse.click(box.x + box.width / 2, box.y + Math.min(box.height / 2, 200));
      } else {
        await page.touchscreen.tap(box.x + box.width / 2, box.y + Math.min(box.height / 2, 200));
      }
      await page.mouse.wheel(0, 600); await page.waitForTimeout(250); await page.mouse.wheel(0, -600);
      await page.waitForTimeout(700);
      if (cfg.name !== "reduced") await page.screenshot({ path: path.join(root, `tools/shots/${id}-${cfg.name}.png`), fullPage: cfg.name === "mobile" });
      await page.evaluate(() => window.__cleanup());
      await page.waitForTimeout(100);
    } catch (e) { errs.push(`[${cfg.name}] harness: ${e.message.split("\n")[0]}`); }
    await ctx.close();
  }
  if (errs.length) { failed++; console.log(`FAIL ${id}\n  ` + [...new Set(errs)].join("\n  ")); } else console.log(`ok   ${id}`);
}
await browser.close(); server.close();
console.log(`\n${ids.length - failed}/${ids.length} passed`);
process.exit(failed ? 1 : 0);
