import path from "node:path";
import ts from "typescript";
import { explainAll } from "../src/explain.ts";
const tsconfig = path.resolve(process.argv[2]!);
const file = process.argv[3]!;
const read = ts.readConfigFile(tsconfig, ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, path.dirname(tsconfig), { noEmit: true }, tsconfig);
const program = ts.createProgram(parsed.fileNames, parsed.options);
const sf = program.getSourceFiles().find((s) => s.fileName.endsWith(file))!;
for (const e of explainAll(program, sf)) {
  const segs = new Map<string, number>();
  for (const i of e.result.issues) segs.set(i.path.split(/[.[(<]/)[0]!, (segs.get(i.path.split(/[.[(<]/)[0]!) ?? 0) + 1);
  console.log(e.line, e.result.issues.length, e.result.truncated, [...segs].map(([k, v]) => `${k}:${v}`).join(" "));
}
