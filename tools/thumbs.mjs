// Renders a 16:10 JPEG thumbnail of each component demo into thumbs/<id>.jpg
import "./pw-env.mjs"; import { chromium } from "playwright"; import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, "http://x").pathname); const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res); }).listen(0);
const port = server.address().port;
let ids = process.argv.slice(2);
if (!ids.length) ids = fs.readdirSync(path.join(root, "components")).filter((d) => fs.existsSync(path.join(root, "components", d, "meta.json")));
fs.mkdirSync(path.join(root, "thumbs"), { recursive: true });
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1000, height: 680 }, deviceScaleFactor: 0.64 });
for (const id of ids) {
  const page = await ctx.newPage();
  try {
    await page.goto(`http://localhost:${port}/tools/harness.html?c=${id}`);
    await page.addStyleTag({ content: "body{padding:0!important} #stage{border:0!important;border-radius:0!important;min-height:600px!important;height:600px;background:var(--ma-canvas)!important}" });
    await page.waitForFunction(() => window.__mounted, null, { timeout: 8000 });
    const b = await page.locator("#stage").boundingBox();
    await page.mouse.move(b.x + b.width * 0.55, b.y + b.height * 0.45, { steps: 6 });
    await page.waitForTimeout(1600);
    await page.screenshot({ path: path.join(root, "thumbs", id + ".jpg"), type: "jpeg", quality: 74, clip: { x: 0, y: 0, width: 960, height: 600 } });
    process.stdout.write(".");
  } catch (e) { console.log(`\nthumb fail ${id}: ${e.message.split("\n")[0]}`); }
  await page.close();
}
await browser.close(); server.close(); console.log(" done");
