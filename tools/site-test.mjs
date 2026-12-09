// End-to-end test of the docs site: every route, every component page (demo mounts, no errors), copy buttons, palette, themes.
import { chromium } from "playwright"; import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".jsx": "text/plain" };
const server = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res); }).listen(0);
const base = `http://localhost:${server.address().port}/`;
const reg = JSON.parse(fs.readFileSync(path.join(root, "registry.json")));
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const out = path.join(root, "tools/site-shots"); fs.mkdirSync(out, { recursive: true });
let errors = [];
for (const vp of [{ n: "desktop", v: { width: 1440, height: 900 } }, { n: "mobile", v: { width: 360, height: 740 }, m: true }]) {
  const ctx = await browser.newContext({ viewport: vp.v, isMobile: !!vp.m, hasTouch: !!vp.m, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  let where = "";
  page.on("console", (m) => { if (m.type() === "error" || (m.type() === "warning" && m.text().includes("[motion-atlas]"))) errors.push(`[${vp.n} ${where}] ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`[${vp.n} ${where}] pageerror ${e.message}`));
  page.on("response", (r) => { if (r.status() >= 400 && !/script\.js|react\.jsx|favicon/.test(r.url())) errors.push(`[${vp.n} ${where}] http ${r.status()} ${r.url()}`); });
  for (const r of ["", "#/docs", "#/tokens", "#/all", "#/s/inputs"]) {
    where = r || "home"; await page.goto(base + "index.html" + r); await page.waitForTimeout(1600);
    await page.screenshot({ path: `${out}/${vp.n}-${(r || "home").replace(/[#/]/g, "_")}.png`, fullPage: false });
  }
  // palette
  if (!vp.m) { where = "palette"; await page.keyboard.press("Control+k"); await page.keyboard.type("spring"); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/desktop-palette.png` }); await page.keyboard.press("Enter"); await page.waitForTimeout(800); if (!(await page.evaluate(() => location.hash)).startsWith("#/c/")) errors.push("palette enter did not navigate"); }
  // every component page
  const ids = vp.m ? reg.map((c) => c.id) : reg.map((c) => c.id);
  for (const id of ids) {
    where = id;
    await page.goto(base + "index.html#/c/" + id); await page.waitForTimeout(vp.m ? 900 : 1100);
    const st = await page.evaluate(() => { const s = document.querySelector("#stage"); return { html: s?.innerHTML.length || 0, err: !!s?.querySelector(".stage-error"), poster: !!s?.querySelector(".stage-poster"), loading: !!s?.querySelector(".stage-loading"), tabs: document.querySelectorAll('[role="tab"]').length }; });
    if (st.poster) { await page.click(".stage-poster button"); await page.waitForTimeout(900); }
    if (st.err) errors.push(`[${vp.n}] ${id}: stage error`);
    if (st.loading && !st.poster) errors.push(`[${vp.n}] ${id}: demo never mounted`);
    if (st.tabs < 2) errors.push(`[${vp.n}] ${id}: code tabs missing`);
    if (!vp.m) {
      const b = await page.locator("#stage").boundingBox();
      if (b) for (let i = 0; i <= 5; i++) await page.mouse.move(b.x + (b.width * i) / 5, b.y + 120, { steps: 2 });
      await page.click(".copy-btn"); await page.waitForTimeout(80);
      const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ""));
      if (clip.length < 10) errors.push(`[${vp.n}] ${id}: copy button produced empty clipboard`);
    }
    if (["holo-card", "spring-lab", "command-palette", "fluid-cursor", "buttons", "bento-grid"].includes(id)) await page.screenshot({ path: `${out}/${vp.n}-c-${id}.png` });
  }
  await ctx.close();
}
await browser.close(); server.close();
errors = [...new Set(errors)];
console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "site OK — no errors");
process.exit(errors.length ? 1 : 0);
