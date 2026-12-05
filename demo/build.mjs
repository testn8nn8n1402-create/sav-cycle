// Construit la démo autonome : un seul fichier HTML (JS + CSS intégrés).
// Usage : npm run demo:build  →  demo/dist/tribu-demo.html
import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const src = (p) => path.join(root, "src", p);

/** Modules de l'app remplacés par leur version "navigateur" pour la démo. */
const replacements = new Map([
  [src("lib/store/index.ts"), path.join(here, "store.ts")],
  [src("lib/calendar/fetch-ics.ts"), path.join(here, "fetch-ics.ts")],
  [src("lib/platform.ts"), path.join(here, "platform.ts")],
]);

const aliases = {
  "next/link": path.join(here, "next-link.tsx"),
  "next/navigation": path.join(here, "next-navigation.ts"),
  "node:crypto": path.join(here, "crypto.ts"),
};

const demoPlugin = {
  name: "tribu-demo",
  setup(b) {
    b.onResolve({ filter: /^(next\/link|next\/navigation|node:crypto)$/ }, (args) => ({ path: aliases[args.path] }));
    b.onResolve({ filter: /(^|\/)(store|fetch-ics|platform)$/ }, (args) => {
      const base = args.path.startsWith("@/")
        ? path.join(root, "src", args.path.slice(2))
        : path.resolve(args.resolveDir, args.path);
      for (const candidate of [base, `${base}.ts`, path.join(base, "index.ts")]) {
        const target = replacements.get(candidate);
        if (target && args.importer !== target) return { path: target };
      }
      return undefined;
    });
    b.onResolve({ filter: /^node:/ }, (args) => ({ errors: [{ text: `Module Node interdit dans la démo : ${args.path} (importé par ${args.importer})` }] }));
  },
};

const result = await build({
  entryPoints: [path.join(here, "main.tsx")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2020", "safari14.1", "chrome90", "firefox90"],
  minify: true,
  write: false,
  jsx: "automatic",
  legalComments: "none",
  tsconfig: path.join(root, "tsconfig.json"),
  define: { "process.env.NODE_ENV": '"production"' },
  banner: {
    js: 'var process=globalThis.process||{env:{}};globalThis.Buffer=globalThis.Buffer||{from:function(s){return new TextEncoder().encode(String(s))}};',
  },
  plugins: [demoPlugin],
  logLevel: "warning",
});

const js = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const css = (await readFile(src("app/globals.css"), "utf8")) + "\n" + (await readFile(path.join(here, "demo.css"), "utf8"));

const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#ffffff">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Familjen+Grotesk:wght@400;500;600;700&display=swap">
<title>Tribu — démo</title>
<style>${css.replace(/<\/style/gi, "<\\/style")}</style>
</head>
<body>
<div id="root"></div>
<script>${js}</script>
</body>
</html>
`;

await mkdir(path.join(here, "dist"), { recursive: true });
const out = path.join(here, "dist", "tribu-demo.html");
await writeFile(out, html);
console.log(`Démo construite : ${path.relative(root, out)} (${(html.length / 1024).toFixed(0)} Ko)`);
