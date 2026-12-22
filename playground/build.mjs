/** Builds the static site into playground/dist. No server code: any static host works. */
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const here = import.meta.dirname;
const root = path.resolve(here, "..");
const out = path.join(here, "dist");
const require = createRequire(import.meta.url);
const libDir = path.dirname(require.resolve("typescript"));

/** Exactly the declaration files TypeScript reads for `zod` and `react`, under the paths the worker pretends they live at. */
function collectTypes() {
  const probe = path.join(root, "playground", "__probe.tsx");
  const options = { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, types: [], noEmit: true, lib: ["lib.es2022.d.ts", "lib.dom.d.ts"] };
  const source = 'import { z } from "zod";\nimport * as React from "react";\nexport const a = <div />;\nexport { z, React };\n';
  const host = ts.createCompilerHost(options);
  const readSource = host.getSourceFile.bind(host);
  host.getSourceFile = (f, v, ...rest) => (path.resolve(f) === probe ? ts.createSourceFile(f, source, v, true) : readSource(f, v, ...rest));
  const exists = host.fileExists.bind(host);
  host.fileExists = (f) => path.resolve(f) === probe || exists(f);
  const program = ts.createProgram([probe], options, host);
  const files = {};
  const packages = new Set();
  for (const sf of program.getSourceFiles()) {
    const file = path.resolve(sf.fileName);
    if (file === probe) continue;
    if (path.dirname(file) === libDir) {
      files[`/lib/${path.basename(file)}`] = sf.text;
      continue;
    }
    const rel = path.relative(path.join(root, "node_modules"), file).split(path.sep).join("/");
    if (rel.startsWith("..")) throw new Error(`unexpected type file outside node_modules: ${file}`);
    files[`/w/node_modules/${rel}`] = sf.text;
    const parts = rel.split("/");
    packages.add(parts.slice(0, parts[0].startsWith("@") ? 2 : 1).join("/"));
  }
  for (const name of packages) {
    const dir = path.join(root, "node_modules", name);
    for (const entry of fs.readdirSync(dir, { recursive: true })) {
      if (path.basename(entry) === "package.json") files[`/w/node_modules/${name}/${entry.split(path.sep).join("/")}`] = fs.readFileSync(path.join(dir, entry), "utf8");
    }
  }
  return files;
}

const virtualTypes = {
  name: "virtual-types",
  setup(b) {
    b.onResolve({ filter: /^virtual:types$/ }, () => ({ path: "types", namespace: "virtual" }));
    b.onLoad({ filter: /.*/, namespace: "virtual" }, () => ({ contents: JSON.stringify(collectTypes()), loader: "json" }));
  },
};

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const common = { bundle: true, format: "iife", platform: "browser", target: "es2022", minify: true, logLevel: "warning", define: { "import.meta.dirname": '"/"' }, legalComments: "eof" };
await build({ ...common, entryPoints: [path.join(here, "worker.ts")], outfile: path.join(out, "worker.js"), plugins: [virtualTypes], alias: { "node:path": path.join(here, "path-shim.ts") } });
await build({ ...common, entryPoints: [path.join(here, "main.ts")], outfile: path.join(out, "main.js"), loader: { ".txt": "text" } });
for (const f of ["index.html", "style.css"]) fs.copyFileSync(path.join(here, f), path.join(out, f));
fs.copyFileSync(path.join(root, "media", "icon.png"), path.join(out, "icon.png"));
// The bundle redistributes TypeScript, Zod and React's types: ship their licences with it.
const licences = ["typescript/LICENSE.txt", "zod/LICENSE", "@types/react/LICENSE", "csstype/LICENSE"];
fs.writeFileSync(path.join(out, "THIRD-PARTY-LICENSES.txt"), licences.map((f) => `===== ${f} =====\n${fs.readFileSync(path.join(root, "node_modules", f), "utf8")}`).join("\n\n"));
console.log(`playground built: ${out} (worker ${(fs.statSync(path.join(out, "worker.js")).size / 1e6).toFixed(1)} MB before compression)`);
