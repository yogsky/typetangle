import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { virtualProgram, explainAll, formatReport } from "./explain.ts";
const dir = path.resolve(import.meta.dirname, "../scenarios");
const files: Record<string, string> = {};
for (const f of fs.readdirSync(dir).sort()) if (!process.argv[2] || f.includes(process.argv[2])) files[f] = fs.readFileSync(path.join(dir, f), "utf8");
const t0 = performance.now();
const { program } = virtualProgram(files);
const diags = program.getSemanticDiagnostics().filter((d) => d.file && files[path.basename(d.file.fileName)] !== undefined);
const t1 = performance.now();
const explained = explainAll(program);
const t2 = performance.now();
console.log(`TS check ${(t1 - t0).toFixed(0)}ms · ${diags.length} diagnostics · TypeTangle ${(t2 - t1).toFixed(0)}ms · ${explained.length} explained\n`);
const covered = new Set(explained.map((e) => `${e.file}:${e.line}`));
for (const d of diags) {
  const line = d.file!.getLineAndCharacterOfPosition(d.start!).line + 1;
  const name = path.basename(d.file!.fileName);
  const e = explained.find((x) => x.file === name && x.line === line);
  console.log(`=== ${name}:${line}  TS${d.code}  ${e ? "" : "(NOT EXPLAINED)"}`);
  console.log(ts.flattenDiagnosticMessageText(d.messageText, "\n").split("\n").slice(0, 3).map((l) => "  TS> " + l.slice(0, 200)).join("\n"));
  if (e) console.log(formatReport(e).split("\n").slice(0, 16).join("\n"));
  console.log();
}
