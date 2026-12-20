// Usage: node run-project.ts <tsconfig path> [maxCases]
// Runs TypeScript on a real project, then TypeTangle on every error it can explain, next to TypeScript's own message.
import path from "node:path";
import ts from "typescript";
import { explainAll, formatReport } from "../src/explain.ts";

const tsconfig = path.resolve(process.argv[2]!);
const max = Number(process.argv[3] ?? 30);
const read = ts.readConfigFile(tsconfig, ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, path.dirname(tsconfig), { noEmit: true }, tsconfig);
const t0 = performance.now();
const program = ts.createProgram(parsed.fileNames, parsed.options);
const diags = ts.getPreEmitDiagnostics(program).filter((d) => d.file && !d.file.fileName.includes("node_modules"));
const t1 = performance.now();
let explained = 0, shown = 0, totalIssues = 0;
console.log(`TypeScript ${ts.version}: ${diags.length} errors in ${(t1 - t0).toFixed(0)}ms`);
const byCode = new Map<number, number>();
for (const d of diags) byCode.set(d.code, (byCode.get(d.code) ?? 0) + 1);
console.log("codes:", [...byCode].map(([c, n]) => `TS${c}×${n}`).join(" "));
for (const sf of program.getSourceFiles()) {
  if (sf.isDeclarationFile || sf.fileName.includes("node_modules")) continue;
  const list = explainAll(program, sf);
  for (const e of list) {
    explained++; totalIssues += e.result.issues.length;
    if (shown++ >= max) continue;
    const native = e.native.split("\n");
    console.log(`\n--- ${path.relative(process.cwd(), e.fileName)}:${e.line}  TS${e.code}  (TypeScript's message: ${native.length} lines)`);
    console.log(native.slice(0, 4).map((l) => "  TS> " + (l.length > 170 ? l.slice(0, 170) + "…" : l)).join("\n"));
    console.log(formatReport(e).split("\n").slice(0, 14).join("\n").replace(/^/gm, ""));
  }
}
console.log(`\nSUMMARY: ${diags.length} TS errors, ${explained} explained by TypeTangle (${totalIssues} leaf problems), TypeTangle time ${(performance.now() - t1).toFixed(0)}ms`);
