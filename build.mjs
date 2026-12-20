import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
await build({
  entryPoints: ["src/extension.ts"], bundle: true, platform: "node", format: "cjs", external: ["vscode"],
  outfile: "dist/extension.cjs", minify: true, logLevel: "warning",
  define: { "import.meta.dirname": '""' },
});

// The bundled TypeScript needs its lib.*.d.ts files next to the extension (Array, Record, Promise, DOM...)
const libSrc = path.resolve("node_modules/typescript/lib");
fs.rmSync("dist/lib", { recursive: true, force: true });
fs.mkdirSync("dist/lib", { recursive: true });
for (const f of fs.readdirSync(libSrc)) if (/^lib\..*\.d\.ts$/.test(f)) fs.copyFileSync(path.join(libSrc, f), path.join("dist/lib", f));
