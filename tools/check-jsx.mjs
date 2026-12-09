// Cheap syntax check for every components/*/react.jsx (and script.js) using the Babel parser that ships
// inside the playwright devDependency — no extra install. Exits 1 and lists files that fail to parse.
import { createRequire } from "node:module";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const { babelParse } = require(join(root, "node_modules/playwright/lib/transform/babelBundle.js"));

const only = process.argv.slice(2);
const ids = only.length ? only : readdirSync(join(root, "components"));
let bad = 0, n = 0;
for (const id of ids) {
  for (const f of ["react.jsx", "script.js"]) {
    const p = join(root, "components", id, f);
    if (!existsSync(p)) continue;
    n++;
    try {
      babelParse(readFileSync(p, "utf8"), p, true);
    } catch (e) {
      bad++;
      console.log(`FAIL ${id}/${f}: ${String(e.message).split("\n")[0]}`);
    }
  }
}
console.log(`${n - bad}/${n} files parse`);
process.exit(bad ? 1 : 0);
