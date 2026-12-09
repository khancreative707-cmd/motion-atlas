#!/usr/bin/env node
// Motion Atlas CLI — copies components into your project so you own the code.
//   npx github:khancreative707-cmd/motion-atlas add magnetic-button spotlight-border [--dir src/motion]
//   npx github:khancreative707-cmd/motion-atlas list [section]
//   npx github:khancreative707-cmd/motion-atlas init   (just atlas.css + core.js + fonts.css)
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const reg = JSON.parse(fs.readFileSync(path.join(pkg, "registry.json"), "utf8"));
const args = process.argv.slice(2);
const cmd = args.shift();
const di = args.indexOf("--dir"); let dir = "motion-atlas";
if (di > -1) { dir = args[di + 1]; args.splice(di, 2); }
const out = path.resolve(process.cwd(), dir);
const c = { dim: (s) => `\x1b[2m${s}\x1b[0m`, ok: (s) => `\x1b[32m${s}\x1b[0m`, b: (s) => `\x1b[1m${s}\x1b[0m`, red: (s) => `\x1b[31m${s}\x1b[0m` };

function core() {
  fs.mkdirSync(out, { recursive: true });
  for (const [from, to] of [["css/atlas.css", "atlas.css"], ["js/core.js", "core.js"], ["css/fonts.css", "fonts.css"]]) {
    const dest = path.join(out, to);
    if (fs.existsSync(dest)) continue;
    let src = fs.readFileSync(path.join(pkg, from), "utf8");
    if (to === "fonts.css") src = src.replaceAll("../fonts/", "./fonts/");
    fs.writeFileSync(dest, src); console.log(c.ok("  + ") + path.relative(process.cwd(), dest));
  }
  const fd = path.join(out, "fonts"); if (!fs.existsSync(fd)) { fs.mkdirSync(fd); for (const f of fs.readdirSync(path.join(pkg, "fonts"))) fs.copyFileSync(path.join(pkg, "fonts", f), path.join(fd, f)); }
}
function add(id) {
  const meta = reg.find((x) => x.id === id);
  if (!meta) { console.log(c.red(`  ✗ unknown component "${id}"`) + c.dim("  (run: list)")); return false; }
  const src = path.join(pkg, "components", id), dest = path.join(out, id);
  fs.mkdirSync(dest, { recursive: true });
  for (const f of fs.readdirSync(src)) {
    let t = fs.readFileSync(path.join(src, f), "utf8");
    t = t.replaceAll("../../js/core.js", "../core.js");
    fs.writeFileSync(path.join(dest, f), t);
  }
  console.log(c.ok("  + ") + path.relative(process.cwd(), dest) + "/ " + c.dim(meta.title));
  return true;
}
if (cmd === "list") {
  const sec = args[0];
  const rows = reg.filter((x) => !sec || x.section === sec);
  let last = "";
  for (const r of rows) { if (r.section !== last) { console.log("\n" + c.b(r.section)); last = r.section; } console.log("  " + r.id.padEnd(22) + c.dim(r.title)); }
  console.log(c.dim(`\n${rows.length} components`));
} else if (cmd === "init") { core(); console.log(c.dim("\nLink atlas.css in your <head> and add class=\"ma-root\" to <body>.")); }
else if (cmd === "add" && args.length) {
  console.log(c.b("Motion Atlas") + c.dim(" → " + path.relative(process.cwd(), out) || "."));
  core(); let n = 0; for (const id of args) if (add(id)) n++;
  console.log(c.dim(`\n${n} added. Import a component's script.js and call mount(rootElement); it returns a cleanup function.`));
} else {
  console.log(`${c.b("motion-atlas")} — copy-paste design & motion components\n\n  add <id...> [--dir path]   copy components (+ atlas.css, core.js) into your project\n  list [section]             list components\n  init                       copy only the core stylesheet and motion engine\n\nBrowse: https://motion-atlas-khan.vercel.app`);
}
