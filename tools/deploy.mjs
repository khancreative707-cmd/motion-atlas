// Deploys the static site to Vercel via REST (no CLI). Token is injected on the wire for api.vercel.com.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const skip = new Set(["node_modules", "tools", "docs", "cli", ".git", ".vercel", "package-lock.json", "package.json", ".gitignore", ".vercelignore"]);
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { if (skip.has(f) && d === root) continue; const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : files.push(p); } })(root);
const H = {}; // auth injected by the proxy (or set Authorization yourself outside Hark)
const list = [];
for (const f of files) {
  const buf = fs.readFileSync(f); const sha = crypto.createHash("sha1").update(buf).digest("hex");
  const r = await fetch("https://api.vercel.com/v2/files", { method: "POST", headers: { ...H, "Content-Type": "application/octet-stream", "x-vercel-digest": sha, "Content-Length": String(buf.length) }, body: buf });
  if (!r.ok && r.status !== 409) { console.log("upload fail", f, r.status, await r.text()); process.exit(1); }
  list.push({ file: path.relative(root, f), sha, size: buf.length });
}
console.log("uploaded", list.length, "files");
const r = await fetch("https://api.vercel.com/v13/deployments?skipAutoDetectionConfirmation=1", { method: "POST", headers: { ...H, "Content-Type": "application/json" },
  body: JSON.stringify({ name: "motion-atlas", files: list, target: "production", projectSettings: { framework: null, buildCommand: null, installCommand: null, outputDirectory: null } }) });
const d = await r.json();
console.log(r.status, d.url, d.readyState, d.alias || "", d.error || "");
fs.writeFileSync("/tmp/ma-deploy.json", JSON.stringify(d, null, 1));
