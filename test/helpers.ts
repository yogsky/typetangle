import { virtualProgram, explainAll, type Explained } from "../src/explain.ts";

/** Compiles every case in one program (fast) and returns its explained errors keyed by case name. */
export function runCases(cases: Record<string, string>, file = "cases.ts"): Record<string, Explained[]> {
  const ranges: { name: string; from: number; to: number }[] = [];
  const chunks: string[] = [];
  let line = 1;
  for (const [name, body] of Object.entries(cases)) {
    const text = `namespace ${name} {\n${body}\n}\n`;
    const lines = text.split("\n").length - 1;
    ranges.push({ name, from: line, to: line + lines });
    chunks.push(text);
    line += lines;
  }
  const { program } = virtualProgram({ [file]: chunks.join("") });
  const out: Record<string, Explained[]> = Object.fromEntries(ranges.map((r) => [r.name, []]));
  for (const e of explainAll(program)) {
    const r = ranges.find((x) => e.line >= x.from && e.line <= x.to);
    if (r) out[r.name]!.push(e);
  }
  return out;
}

export const keys = (e: Explained) =>
  e.result.issues.map((i) => `${i.path || "(value)"}|${i.kind}`).sort();
