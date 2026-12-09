// Generates registry.json (component index) and tokens/tokens.json (from css/atlas.css).
import fs from "node:fs"; import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const cdir = path.join(root, "components");
const reg = [];
for (const id of fs.readdirSync(cdir).sort()) {
  const d = path.join(cdir, id), mp = path.join(d, "meta.json");
  if (!fs.existsSync(mp)) continue;
  const m = JSON.parse(fs.readFileSync(mp, "utf8"));
  const has = (f) => fs.existsSync(path.join(d, f));
  const js = has("script.js") ? fs.readFileSync(path.join(d, "script.js"), "utf8") : "";
  reg.push({
    id, title: m.title, section: m.section, description: m.description, tags: m.tags || [], heavy: !!m.heavy,
    stageHeight: m.stageHeight || 420, props: m.props || [], a11y: m.a11y || "", usage: m.usage || "", order: m.order,
    script: has("script.js"), react: has("react.jsx"), usesCore: /core\.js/.test(js),
    thumb: fs.existsSync(path.join(root, "thumbs", id + ".jpg")) ? `thumbs/${id}.jpg` : null,
  });
}
fs.writeFileSync(path.join(root, "registry.json"), JSON.stringify(reg, null, 1));

// tokens
const css = fs.readFileSync(path.join(root, "css/atlas.css"), "utf8");
const first = (re) => { const out = []; for (const m of css.matchAll(re)) out.push({ name: m[1], value: m[2].trim() }); return out; };
const rootBlock = css.slice(0, css.indexOf("/* ---------- 2."));
const all = first(/(--ma-[\w-]+):\s*([^;]+);/g);
const pick = (pre) => { const seen = new Set(); return first(/(--ma-[\w-]+):\s*([^;]+);/g).filter((t) => t.name.startsWith(pre) && !seen.has(t.name) && seen.add(t.name)); };
const themeBlock = (sel) => { const i = css.indexOf(sel); const b = css.slice(css.indexOf("{", i) + 1, css.indexOf("}", i)); return Object.fromEntries([...b.matchAll(/(--ma-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()])); };
const tokens = {
  $schema: "Motion Atlas tokens v1 — values are CSS; colours in OKLCH, var(--ma-hue) is the brand hue",
  brandHue: 285,
  color: {
    groups: [
      { name: "Background", tokens: ["--ma-canvas", "--ma-surface", "--ma-elevated"] },
      { name: "Foreground", tokens: ["--ma-fg", "--ma-fg-muted", "--ma-fg-subtle"] },
      { name: "Border", tokens: ["--ma-border", "--ma-border-strong", "--ma-border-focus", "--ma-border-active"] },
      { name: "Brand", tokens: ["--ma-brand", "--ma-brand-hover", "--ma-brand-soft", "--ma-accent", "--ma-accent-soft"] },
      { name: "Status", tokens: ["--ma-success", "--ma-warning", "--ma-danger", "--ma-info"] },
    ],
    themes: { dark: themeBlock(':root,\n[data-theme="dark"]'), light: themeBlock('[data-theme="light"]'), dim: themeBlock('[data-theme="dim"]'), contrast: themeBlock('[data-theme="contrast"]') },
  },
  type: pick("--ma-text-").reverse(),
  space: pick("--ma-space-"),
  radius: pick("--ma-radius-"),
  shadow: pick("--ma-shadow-").filter((t) => t.name !== "--ma-shadow-color"),
  easing: [...pick("--ma-ease-"), ...pick("--ma-spring-")],
  duration: [...pick("--ma-dur-").slice(0, 6), ...pick("--ma-stagger")],
  font: pick("--ma-font-"),
  z: pick("--ma-z-"),
  gradient: pick("--ma-gradient-"),
};
fs.mkdirSync(path.join(root, "tokens"), { recursive: true });
fs.writeFileSync(path.join(root, "tokens/tokens.json"), JSON.stringify(tokens, null, 1));
console.log(`registry: ${reg.length} components; tokens: ${all.length} declarations`);
